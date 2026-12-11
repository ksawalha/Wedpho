using System.Data;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.FileProviders;
using Npgsql;
using System.Threading.RateLimiting;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;
using Wedpho.Api.Endpoints;
using Wedpho.Api.Services;

var builder = WebApplication.CreateBuilder(args);
var postgresConnection = builder.Configuration["DATABASE_URL"];
var usePostgres = !string.IsNullOrWhiteSpace(postgresConnection);
var mysqlConnection = builder.Configuration["MYSQL_CONNECTION_STRING"];
var useMySql = !string.IsNullOrWhiteSpace(mysqlConnection);
var sqlitePath = builder.Configuration["SQLITE_DB_PATH"]
    ?? Path.Combine(Environment.CurrentDirectory, "App_Data", "wedpho.db");
if (builder.Environment.IsProduction() && !usePostgres && !useMySql)
{
    throw new InvalidOperationException(
        "Production requires the persistent DATABASE_URL connection or MYSQL_CONNECTION_STRING. SQLite is only supported for local development.");
}

var backendPort = builder.Configuration["API_INTERNAL_PORT"];
var externalPort = builder.Configuration["PORT"];
var aspnetUrls = builder.Configuration["ASPNETCORE_URLS"];
if (!string.IsNullOrWhiteSpace(backendPort))
{
    builder.WebHost.UseUrls($"http://127.0.0.1:{backendPort}");
}
else if (string.IsNullOrWhiteSpace(aspnetUrls))
{
    var standalone = builder.Environment.IsProduction()
        || string.Equals(builder.Configuration["WEDPHO_STANDALONE"], "1", StringComparison.OrdinalIgnoreCase)
        || string.Equals(builder.Configuration["WEDPHO_STANDALONE"], "true", StringComparison.OrdinalIgnoreCase);
    if (standalone && !string.IsNullOrWhiteSpace(externalPort))
    {
        builder.WebHost.UseUrls($"http://0.0.0.0:{externalPort}");
    }
    else
    {
        builder.WebHost.UseUrls("http://127.0.0.1:5081");
    }
}

builder.Services.Configure<JsonOptions>(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase;
});

builder.Services.AddDbContext<WedphoDbContext>(options =>
{
    if (usePostgres)
    {
        options.UseNpgsql(
            NormalizePostgresConnectionString(postgresConnection!),
            postgres => postgres.EnableRetryOnFailure(3));
    }
    else if (useMySql)
    {
        options.UseMySql(
            mysqlConnection,
            new MySqlServerVersion(new Version(8, 0, 36)),
            mysql => mysql.EnableRetryOnFailure(3));
    }
    else
    {
        Directory.CreateDirectory(Path.GetDirectoryName(sqlitePath)!);
        options.UseSqlite($"Data Source={sqlitePath}");
        options.ConfigureWarnings(warnings =>
            warnings.Ignore(CoreEventId.ManyServiceProvidersCreatedWarning));
    }
});

builder.Services
    .AddIdentity<AppUser, IdentityRole<int>>(options =>
    {
        options.User.RequireUniqueEmail = true;
        options.SignIn.RequireConfirmedEmail = true;
        options.Password.RequiredLength = 8;
        options.Password.RequireDigit = false;
        options.Password.RequireLowercase = false;
        options.Password.RequireUppercase = false;
        options.Password.RequireNonAlphanumeric = false;
        options.Lockout.MaxFailedAccessAttempts = 5;
        options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
        options.Lockout.AllowedForNewUsers = true;
    })
    .AddEntityFrameworkStores<WedphoDbContext>()
    .AddDefaultTokenProviders();

builder.Services.Configure<SecurityStampValidatorOptions>(options =>
{
    options.ValidationInterval = TimeSpan.FromSeconds(5);
});

builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.Name = builder.Environment.IsDevelopment() ? "Wedpho.Session" : "__Host-Wedpho";
    options.Cookie.HttpOnly = true;
    options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
        ? CookieSecurePolicy.SameAsRequest
        : CookieSecurePolicy.Always;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.Path = "/";
    options.ExpireTimeSpan = TimeSpan.FromDays(14);
    options.SlidingExpiration = true;
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = context =>
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    };
});

builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("login", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(5),
                QueueLimit = 0,
                AutoReplenishment = true
            }));
});

builder.Services.AddSingleton(new RuntimeConfiguration(
    usePostgres || useMySql || !string.IsNullOrWhiteSpace(sqlitePath),
    usePostgres ? "PostgreSQL" : useMySql ? "MySQL" : "SQLite"));
var keysDir = builder.Configuration["DATA_PROTECTION_KEYS_PATH"]
    ?? Path.Combine(Path.GetDirectoryName(sqlitePath) ?? Environment.CurrentDirectory, "keys");
Directory.CreateDirectory(keysDir);
builder.Services.AddDataProtection()
    .SetApplicationName("Wedpho")
    .PersistKeysToFileSystem(new DirectoryInfo(keysDir));
builder.Services.AddSingleton<ITimeLimitedDataProtector>(serviceProvider =>
    serviceProvider.GetRequiredService<IDataProtectionProvider>()
        .CreateProtector("Wedpho.EmailOtp.v1")
        .ToTimeLimitedDataProtector());
builder.Services.AddScoped<EmailOtpService>();
builder.Services.AddSingleton<IEmailSender, SmtpEmailSender>();
builder.Services.AddSingleton<IPhotoStorage, PhotoStorage>();
builder.Services.AddScoped<AuditWriter>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddHostedService<BackgroundNotificationWorker>();

var app = builder.Build();

app.UseExceptionHandler(errorApp =>
{
    errorApp.Run(async context =>
    {
        var feature = context.Features.Get<Microsoft.AspNetCore.Diagnostics.IExceptionHandlerFeature>();
        app.Logger.LogError(feature?.Error, "Unhandled request error for {Path}", context.Request.Path);
        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        context.Response.ContentType = "application/json";
        await context.Response.WriteAsJsonAsync(new
        {
            error = "The request could not be completed.",
            code = "server_error"
        });
    });
});

app.Use(async (context, next) =>
{
    if (context.Request.Method is not ("GET" or "HEAD" or "OPTIONS"))
    {
        var origin = context.Request.Headers.Origin.ToString();
        if (!string.IsNullOrEmpty(origin)
            && Uri.TryCreate(origin, UriKind.Absolute, out var parsedOrigin)
            && !string.Equals(parsedOrigin.Host, context.Request.Host.Host, StringComparison.OrdinalIgnoreCase))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(new { error = "Cross-origin request rejected.", code = "origin_rejected" });
            return;
        }
    }

    await next();
});

app.UseRateLimiter();
app.UseAuthentication();
app.Use(async (context, next) =>
{
    if (context.User.Identity?.IsAuthenticated == true
        && EndpointAccess.UserId(context.User) is int currentUserId)
    {
        var db = context.RequestServices.GetRequiredService<WedphoDbContext>();
        var isBlocked = await db.Users.AsNoTracking()
            .Where(u => u.Id == currentUserId)
            .Select(u => u.IsBlocked)
            .SingleOrDefaultAsync(context.RequestAborted);
        if (isBlocked)
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(
                new ApiError("This account is blocked. Contact Wedpho support.", "account_blocked"),
                context.RequestAborted);
            return;
        }
    }

    await next();
});
app.UseAuthorization();

app.MapGet("/api/healthz", (RuntimeConfiguration config) => Results.Ok(new
{
    status = "ok",
    databaseConfigured = config.DatabaseConfigured,
    provider = config.DatabaseProvider
})).AllowAnonymous();

app.MapAuthEndpoints();
app.MapAccountEndpoints();
app.MapDiscoveryEndpoints();
app.MapPhotographerEndpoints();
app.MapBookingEndpoints();
app.MapPhotoEndpoints();
app.MapReviewAndPrintEndpoints();
app.MapAdminEndpoints();

// Serve built frontend SPA when available so the prototype runs as a single process.
var spaDistCandidates = new[]
{
    Path.Combine(app.Environment.ContentRootPath, "wwwroot"),
    Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "artifacts", "wedpho", "dist", "public")),
    Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "..", "..", "artifacts", "wedpho", "dist", "public")),
};
var spaRoot = spaDistCandidates.FirstOrDefault(dir => File.Exists(Path.Combine(dir, "index.html")));
if (spaRoot is not null)
{
    var spaProvider = new PhysicalFileProvider(spaRoot);
    app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = spaProvider });
    app.UseStaticFiles(new StaticFileOptions { FileProvider = spaProvider });
    app.MapFallback(async context =>
    {
        if (context.Request.Path.StartsWithSegments("/api"))
        {
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }
        context.Response.ContentType = "text/html; charset=utf-8";
        await context.Response.SendFileAsync(Path.Combine(spaRoot, "index.html"), context.RequestAborted);
    }).AllowAnonymous();
}

{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<WedphoDbContext>();
    if (app.Environment.IsProduction())
    {
        // Replit's Publish flow applies managed PostgreSQL schema changes.
        // Production startup must not create or alter the database schema.
        await DataSeeder.EnsureRolesAsync(scope.ServiceProvider);
    }
    else
    {
        await db.Database.EnsureCreatedAsync();
        if (db.Database.IsSqlite() || db.Database.IsMySql())
        {
            await EnsureBookingEventTimeColumnAsync(db);
        }
        await DataSeeder.SeedAsync(scope.ServiceProvider, app.Logger);
    }
}

app.Run();

static string NormalizePostgresConnectionString(string connectionString)
{
    if (!Uri.TryCreate(connectionString, UriKind.Absolute, out var uri)
        || (uri.Scheme != "postgres" && uri.Scheme != "postgresql"))
    {
        return connectionString;
    }

    var userInfo = uri.UserInfo.Split(':', 2);
    if (userInfo.Length != 2)
    {
        throw new InvalidOperationException(
            "DATABASE_URL must include a PostgreSQL username and password.");
    }

    var database = Uri.UnescapeDataString(uri.AbsolutePath.Trim('/'));
    if (string.IsNullOrWhiteSpace(database))
    {
        throw new InvalidOperationException("DATABASE_URL must include a PostgreSQL database name.");
    }

    var builder = new NpgsqlConnectionStringBuilder
    {
        Host = uri.Host,
        Port = uri.Port > 0 ? uri.Port : 5432,
        Username = Uri.UnescapeDataString(userInfo[0]),
        Password = Uri.UnescapeDataString(userInfo[1]),
        Database = database,
        SslMode = SslMode.Require
    };

    foreach (var part in uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
    {
        var pair = part.Split('=', 2);
        var name = Uri.UnescapeDataString(pair[0].Replace('+', ' '));
        var value = pair.Length > 1
            ? Uri.UnescapeDataString(pair[1].Replace('+', ' '))
            : "";
        if (name.Equals("sslmode", StringComparison.OrdinalIgnoreCase))
        {
            builder.SslMode = Enum.Parse<SslMode>(value, ignoreCase: true);
        }
        else if (name.Equals("application_name", StringComparison.OrdinalIgnoreCase))
        {
            builder.ApplicationName = value;
        }
    }

    return builder.ConnectionString;
}

static async Task EnsureBookingEventTimeColumnAsync(WedphoDbContext db)
{
    var connection = db.Database.GetDbConnection();
    var openedHere = connection.State != ConnectionState.Open;
    if (openedHere)
    {
        await connection.OpenAsync();
    }

    try
    {
        await using var check = connection.CreateCommand();
        check.CommandText = db.Database.IsSqlite()
            ? "SELECT COUNT(*) FROM pragma_table_info('Bookings') WHERE name = 'EventTime';"
            : "SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'EventTime';";
        var columnExists = Convert.ToInt32(await check.ExecuteScalarAsync()) > 0;
        if (!columnExists)
        {
            await using var alter = connection.CreateCommand();
            alter.CommandText = db.Database.IsSqlite()
                ? "ALTER TABLE Bookings ADD COLUMN EventTime TEXT NULL;"
                : "ALTER TABLE `Bookings` ADD COLUMN `EventTime` varchar(5) NULL;";
            await alter.ExecuteNonQueryAsync();
        }
    }
    finally
    {
        if (openedHere)
        {
            await connection.CloseAsync();
        }
    }
}

public sealed record RuntimeConfiguration(bool DatabaseConfigured, string DatabaseProvider);
