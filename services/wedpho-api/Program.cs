using Microsoft.AspNetCore.Http.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using Microsoft.AspNetCore.RateLimiting;
using Pomelo.EntityFrameworkCore.MySql.Infrastructure;
using System.Threading.RateLimiting;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;
using Wedpho.Api.Endpoints;
using Wedpho.Api.Services;

var builder = WebApplication.CreateBuilder(args);
var mysqlConnection = builder.Configuration["MYSQL_CONNECTION_STRING"];
var databaseConfigured = !string.IsNullOrWhiteSpace(mysqlConnection);
var backendPort = builder.Configuration["API_INTERNAL_PORT"] ?? "5081";
builder.WebHost.UseUrls($"http://127.0.0.1:{backendPort}");

builder.Services.Configure<JsonOptions>(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase;
});

builder.Services.AddDbContext<WedphoDbContext>(options =>
{
    if (databaseConfigured)
    {
        options.UseMySql(
            mysqlConnection,
            new MySqlServerVersion(new Version(8, 0, 36)),
            mysql => mysql.EnableRetryOnFailure(3));
    }
    else
    {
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

builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.Name = "__Host-Wedpho";
    options.Cookie.HttpOnly = true;
    options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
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
builder.Services.AddSingleton(new RuntimeConfiguration(databaseConfigured));
builder.Services.AddSingleton<IEmailSender, SmtpEmailSender>();
builder.Services.AddSingleton<IPhotoStorage, PhotoStorage>();
builder.Services.AddScoped<AuditWriter>();
builder.Services.AddHttpContextAccessor();
if (databaseConfigured)
{
    builder.Services.AddHostedService<BackgroundNotificationWorker>();
}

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
    if (databaseConfigured && context.Request.Method is not ("GET" or "HEAD" or "OPTIONS"))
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

    if (!databaseConfigured
        && context.Request.Path.StartsWithSegments("/api")
        && !context.Request.Path.Equals("/api/healthz", StringComparison.OrdinalIgnoreCase))
    {
        context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
        await context.Response.WriteAsJsonAsync(new
        {
            error = "MySQL is not configured. Add MYSQL_CONNECTION_STRING to enable account and marketplace data.",
            code = "database_not_configured"
        });
        return;
    }

    await next();
});

app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/api/healthz", (RuntimeConfiguration config) => Results.Ok(new
{
    status = "ok",
    databaseConfigured = config.DatabaseConfigured
})).AllowAnonymous();

app.MapAuthEndpoints();
app.MapAccountEndpoints();
app.MapDiscoveryEndpoints();
app.MapPhotographerEndpoints();
app.MapBookingEndpoints();
app.MapPhotoEndpoints();
app.MapReviewAndPrintEndpoints();
app.MapAdminEndpoints();

if (databaseConfigured)
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<WedphoDbContext>();
    await db.Database.MigrateAsync();

    var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<int>>>();
    foreach (var role in new[] { "Couple", "Photographer", "Admin" })
    {
        if (!await roles.RoleExistsAsync(role))
        {
            await roles.CreateAsync(new IdentityRole<int>(role));
        }
    }
}

app.Run();

public sealed record RuntimeConfiguration(bool DatabaseConfigured);
