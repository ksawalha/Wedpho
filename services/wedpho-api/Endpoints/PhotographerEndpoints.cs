using Microsoft.EntityFrameworkCore;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;
using Wedpho.Api.Services;

namespace Wedpho.Api.Endpoints;

public static class PhotographerEndpoints
{
    public static IEndpointRouteBuilder MapPhotographerEndpoints(this IEndpointRouteBuilder app)
    {
        var photographer = app.MapGroup("/api/photographer")
            .RequireAuthorization(policy => policy.RequireRole("Photographer"));

        photographer.MapGet("/profile", GetProfile);
        photographer.MapPut("/profile", UpdateProfile);
        photographer.MapPost("/portfolio/upload-url", RequestPortfolioUpload);
        photographer.MapPost("/portfolio", CreatePortfolioPhoto);
        photographer.MapPatch("/portfolio/{photoId:int}", UpdatePortfolioPhoto);
        photographer.MapPost("/portfolio/reorder", ReorderPortfolioPhotos);
        photographer.MapDelete("/portfolio/{photoId:int}", DeletePortfolioPhoto);
        photographer.MapGet("/packages", ListPackages);
        photographer.MapPost("/packages", CreatePackage);
        photographer.MapPatch("/packages/{packageId:int}", UpdatePackage);
        photographer.MapDelete("/packages/{packageId:int}", DeletePackage);
        photographer.MapGet("/print-sizes", ListPrintSizes);
        photographer.MapPost("/print-sizes", CreatePrintSize);
        photographer.MapDelete("/print-sizes/{printSizeId:int}", DeletePrintSize);
        photographer.MapGet("/unavailable-dates", ListUnavailableDates);
        photographer.MapPost("/unavailable-dates", AddUnavailableDate);
        photographer.MapDelete("/unavailable-dates/{dateId:int}", RemoveUnavailableDate);

        return app;
    }

    private static async Task<IResult> GetProfile(
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }

        var profile = await OwnProfileQuery(db)
            .SingleOrDefaultAsync(item => item.UserId == userId, cancellationToken);
        if (profile is null)
        {
            return Results.NotFound(new ApiError("Complete photographer registration to create a profile.", "profile_missing"));
        }

        return Results.Ok(await DiscoveryEndpoints.BuildProfileDto(profile, db, storage, context, cancellationToken));
    }

    private static async Task<IResult> UpdateProfile(
        PhotographerProfileInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(input.StudioName) || input.StudioName.Trim().Length > 120
            || input.Bio is null || input.Bio.Length > 3000
            || input.YearsExperience is < 0 or > 80
            || input.AreasCovered.Count > 30
            || input.Services.Count > 20
            || input.ShootingStyles.Count > 20
            || (input.ExistingWorkLinks?.Count ?? 0) > 30)
        {
            return Results.BadRequest(new ApiError("Review the profile fields and keep their values within the stated limits.", "invalid_profile"));
        }
        if ((input.ExistingWorkLinks ?? []).Any(value =>
                !Uri.TryCreate(value, UriKind.Absolute, out var uri)
                || uri.Scheme is not ("http" or "https")))
        {
            return Results.BadRequest(new ApiError("Portfolio links must use HTTPS or HTTP URLs.", "invalid_portfolio_link"));
        }

        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }

        var profile = await OwnProfileQuery(db)
            .SingleOrDefaultAsync(item => item.UserId == userId, cancellationToken);
        if (profile is null)
        {
            return Results.NotFound(new ApiError("Photographer registration is missing.", "profile_missing"));
        }

        profile.StudioName = input.StudioName.Trim();
        profile.Bio = input.Bio.Trim();
        profile.YearsExperience = input.YearsExperience;
        profile.AreasCovered = CleanList(input.AreasCovered);
        profile.Services = CleanList(input.Services);
        profile.ShootingStyles = CleanList(input.ShootingStyles);
        profile.ContactDetails = string.IsNullOrWhiteSpace(input.ContactDetails) ? null : input.ContactDetails.Trim();
        profile.ExistingWorkLinks = CleanList(input.ExistingWorkLinks ?? []);
        if (profile.ApprovalStatus == "Rejected")
        {
            profile.ApprovalStatus = "Pending";
            profile.RejectionReason = null;
        }

        await db.SaveChangesAsync(cancellationToken);
        return Results.Ok(await DiscoveryEndpoints.BuildProfileDto(profile, db, storage, context, cancellationToken));
    }

    private static async Task<IResult> RequestPortfolioUpload(
        PhotoUploadInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var profileId = userId is null
            ? null
            : await db.Photographers.Where(item => item.UserId == userId)
                .Select(item => (int?)item.Id).SingleOrDefaultAsync(cancellationToken);
        if (profileId is null)
        {
            return Results.NotFound(new ApiError("Photographer profile not found.", "profile_missing"));
        }

        try
        {
            var ticket = await storage.CreateUploadTicketAsync(
                $"portfolio/{profileId.Value}",
                input.FileName,
                input.ContentType,
                input.SizeBytes,
                context,
                cancellationToken);
            return Results.Ok(ticket);
        }
        catch (StorageConfigurationException exception)
        {
            return Results.Json(new ApiError(exception.Message, "storage_not_configured"), statusCode: 503);
        }
        catch (ArgumentException exception)
        {
            return Results.BadRequest(new ApiError(exception.Message, "invalid_photo"));
        }
    }

    private static async Task<IResult> CreatePortfolioPhoto(
        PortfolioPhotoCreateInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var profile = userId is null
            ? null
            : await db.Photographers.Include(item => item.PortfolioPhotos)
                .SingleOrDefaultAsync(item => item.UserId == userId, cancellationToken);
        if (profile is null)
        {
            return Results.NotFound(new ApiError("Photographer profile not found.", "profile_missing"));
        }

        var expectedPrefix = $"portfolio/{profile.Id}/";
        if (string.IsNullOrWhiteSpace(input.ObjectKey)
            || !input.ObjectKey.StartsWith(expectedPrefix, StringComparison.Ordinal)
            || string.IsNullOrWhiteSpace(input.FileName)
            || input.FileName.Length > 255)
        {
            return Results.BadRequest(new ApiError("Invalid portfolio photo metadata.", "invalid_photo"));
        }

        if (!await storage.ExistsAsync(input.ObjectKey, cancellationToken))
        {
            return Results.BadRequest(new ApiError("Uploaded portfolio image was not found in storage.", "upload_missing"));
        }

        var album = string.IsNullOrWhiteSpace(input.Album) ? "Weddings" : input.Album.Trim();
        if (album.Length > 100)
        {
            album = album[..100];
        }

        var nextOrder = input.SortOrder > 0
            ? input.SortOrder
            : (profile.PortfolioPhotos.Count == 0 ? 1 : profile.PortfolioPhotos.Max(item => item.SortOrder) + 1);

        var photo = new PortfolioPhoto
        {
            PhotographerId = profile.Id,
            ObjectKey = input.ObjectKey,
            FileName = Path.GetFileName(input.FileName.Trim()),
            Album = album,
            SortOrder = nextOrder,
            UploadDate = DateTime.UtcNow
        };
        db.PortfolioPhotos.Add(photo);
        await db.SaveChangesAsync(cancellationToken);

        var previewUrl = await storage.CreateDownloadUrlAsync(photo.ObjectKey, context, cancellationToken, inlinePreview: true);
        return Results.Created($"/api/photographer/portfolio/{photo.Id}",
            new PortfolioPhotoDto(photo.Id, photo.ObjectKey, previewUrl, photo.Album, photo.SortOrder, photo.FileName));
    }

    private static async Task<IResult> UpdatePortfolioPhoto(
        int photoId,
        PortfolioPhotoUpdateInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var photo = await db.PortfolioPhotos
            .Include(item => item.Photographer)
            .SingleOrDefaultAsync(item => item.Id == photoId && item.Photographer.UserId == userId, cancellationToken);
        if (photo is null)
        {
            return Results.NotFound();
        }

        if (!string.IsNullOrWhiteSpace(input.Album))
        {
            photo.Album = input.Album.Trim().Length > 100 ? input.Album.Trim()[..100] : input.Album.Trim();
        }
        if (input.SortOrder is not null)
        {
            photo.SortOrder = input.SortOrder.Value;
        }

        await db.SaveChangesAsync(cancellationToken);
        var previewUrl = await storage.CreateDownloadUrlAsync(photo.ObjectKey, context, cancellationToken, inlinePreview: true);
        return Results.Ok(new PortfolioPhotoDto(photo.Id, photo.ObjectKey, previewUrl, photo.Album, photo.SortOrder, photo.FileName));
    }

    private static async Task<IResult> ReorderPortfolioPhotos(
        PortfolioReorderInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var profile = userId is null
            ? null
            : await db.Photographers.Include(item => item.PortfolioPhotos)
                .SingleOrDefaultAsync(item => item.UserId == userId, cancellationToken);
        if (profile is null)
        {
            return Results.NotFound();
        }

        var map = profile.PortfolioPhotos.ToDictionary(item => item.Id);
        for (var i = 0; i < input.PhotoIds.Count; i++)
        {
            if (map.TryGetValue(input.PhotoIds[i], out var photo))
            {
                photo.SortOrder = i + 1;
            }
        }
        await db.SaveChangesAsync(cancellationToken);
        return Results.NoContent();
    }

    private static async Task<IResult> DeletePortfolioPhoto(
        int photoId,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var photo = await db.PortfolioPhotos
            .Include(item => item.Photographer)
            .SingleOrDefaultAsync(item => item.Id == photoId && item.Photographer.UserId == userId, cancellationToken);
        if (photo is null)
        {
            return Results.NotFound();
        }

        db.PortfolioPhotos.Remove(photo);
        await db.SaveChangesAsync(cancellationToken);
        await storage.DeleteAsync(photo.ObjectKey, cancellationToken);
        return Results.NoContent();
    }

    private static async Task<IResult> ListPackages(
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var profileId = userId is null
            ? null
            : await db.Photographers.Where(item => item.UserId == userId)
                .Select(item => (int?)item.Id).SingleOrDefaultAsync(cancellationToken);
        if (profileId is null)
        {
            return Results.NotFound();
        }

        var packages = await db.Packages.AsNoTracking()
            .Where(item => item.PhotographerId == profileId && item.IsActive)
            .ToListAsync(cancellationToken);
        return Results.Ok(packages.OrderBy(item => item.PriceJod).Select(DtoMapper.Package));
    }

    private static async Task<IResult> CreatePackage(
        PackageInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var validation = ValidatePackage(input);
        if (validation is not null)
        {
            return Results.BadRequest(new ApiError(validation, "invalid_package"));
        }

        var userId = EndpointAccess.UserId(principal);
        var profileId = userId is null
            ? null
            : await db.Photographers.Where(item => item.UserId == userId)
                .Select(item => (int?)item.Id).SingleOrDefaultAsync(cancellationToken);
        if (profileId is null)
        {
            return Results.NotFound();
        }

        var package = new Package
        {
            PhotographerId = profileId.Value,
            Name = input.Name.Trim(),
            Description = input.Description.Trim(),
            Inclusions = CleanList(input.Inclusions),
            PriceJod = input.PriceJod,
            PriceType = input.PriceType
        };
        db.Packages.Add(package);
        await db.SaveChangesAsync(cancellationToken);
        return Results.Created($"/api/photographer/packages/{package.Id}", DtoMapper.Package(package));
    }

    private static async Task<IResult> UpdatePackage(
        int packageId,
        PackageInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var validation = ValidatePackage(input);
        if (validation is not null)
        {
            return Results.BadRequest(new ApiError(validation, "invalid_package"));
        }

        var userId = EndpointAccess.UserId(principal);
        var package = await db.Packages
            .Include(item => item.Photographer)
            .SingleOrDefaultAsync(item => item.Id == packageId && item.Photographer.UserId == userId, cancellationToken);
        if (package is null || !package.IsActive)
        {
            return Results.NotFound();
        }

        package.Name = input.Name.Trim();
        package.Description = input.Description.Trim();
        package.Inclusions = CleanList(input.Inclusions);
        package.PriceJod = input.PriceJod;
        package.PriceType = input.PriceType;
        await db.SaveChangesAsync(cancellationToken);
        return Results.Ok(DtoMapper.Package(package));
    }

    private static async Task<IResult> DeletePackage(
        int packageId,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var package = await db.Packages
            .Include(item => item.Photographer)
            .SingleOrDefaultAsync(item => item.Id == packageId && item.Photographer.UserId == userId, cancellationToken);
        if (package is null)
        {
            return Results.NotFound();
        }

        package.IsActive = false;
        await db.SaveChangesAsync(cancellationToken);
        return Results.NoContent();
    }

    private static async Task<IResult> ListPrintSizes(
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var profileId = userId is null
            ? null
            : await db.Photographers.Where(item => item.UserId == userId)
                .Select(item => (int?)item.Id).SingleOrDefaultAsync(cancellationToken);
        if (profileId is null)
        {
            return Results.NotFound();
        }

        var sizes = await db.PrintSizes.AsNoTracking()
            .Where(item => item.PhotographerId == profileId.Value)
            .OrderBy(item => item.Label)
            .Select(item => new PrintSizeDto(item.Id, item.Label))
            .ToListAsync(cancellationToken);
        return Results.Ok(sizes);
    }

    private static async Task<IResult> CreatePrintSize(
        PrintSizeInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(input.Label) || input.Label.Trim().Length > 64)
        {
            return Results.BadRequest(new ApiError("Print size label must be between 1 and 64 characters.", "invalid_print_size"));
        }

        var userId = EndpointAccess.UserId(principal);
        var profileId = userId is null
            ? null
            : await db.Photographers.Where(item => item.UserId == userId)
                .Select(item => (int?)item.Id).SingleOrDefaultAsync(cancellationToken);
        if (profileId is null)
        {
            return Results.NotFound();
        }

        var cleanLabel = input.Label.Trim();
        var exists = await db.PrintSizes.AnyAsync(
            item => item.PhotographerId == profileId.Value && item.Label == cleanLabel,
            cancellationToken);
        if (exists)
        {
            return Results.Conflict(new ApiError("This print size already exists.", "duplicate_print_size"));
        }

        var size = new PrintSize
        {
            PhotographerId = profileId.Value,
            Label = cleanLabel
        };
        db.PrintSizes.Add(size);
        await db.SaveChangesAsync(cancellationToken);
        return Results.Created($"/api/photographer/print-sizes/{size.Id}", new PrintSizeDto(size.Id, size.Label));
    }

    private static async Task<IResult> DeletePrintSize(
        int printSizeId,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var size = await db.PrintSizes
            .Include(item => item.Photographer)
            .SingleOrDefaultAsync(item => item.Id == printSizeId && item.Photographer.UserId == userId, cancellationToken);
        if (size is null)
        {
            return Results.NotFound();
        }

        var inUse = await db.PrintOrderItems.AnyAsync(item => item.PrintSizeId == printSizeId, cancellationToken);
        if (inUse)
        {
            return Results.Conflict(new ApiError("This print size is referenced by existing print orders and cannot be removed.", "print_size_in_use"));
        }

        db.PrintSizes.Remove(size);
        await db.SaveChangesAsync(cancellationToken);
        return Results.NoContent();
    }

    private static async Task<IResult> ListUnavailableDates(
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var profileId = userId is null
            ? null
            : await db.Photographers.Where(item => item.UserId == userId)
                .Select(item => (int?)item.Id).SingleOrDefaultAsync(cancellationToken);
        if (profileId is null)
        {
            return Results.NotFound();
        }

        var unavailable = await db.UnavailableDates.AsNoTracking()
            .Where(item => item.PhotographerId == profileId)
            .OrderBy(item => item.Date)
            .ToListAsync(cancellationToken);
        return Results.Ok(unavailable.Select(item => new AvailabilityDayDto(
            item.Id,
            DateOnly.FromDateTime(item.Date),
            false,
            item.Reason)));
    }

    private static async Task<IResult> AddUnavailableDate(
        UnavailableDateInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var profileId = userId is null
            ? null
            : await db.Photographers.Where(item => item.UserId == userId)
                .Select(item => (int?)item.Id).SingleOrDefaultAsync(cancellationToken);
        if (profileId is null)
        {
            return Results.NotFound();
        }
        var date = input.Date.ToDateTime(TimeOnly.MinValue);
        if (date.Date < DateTime.UtcNow.Date)
        {
            return Results.BadRequest(new ApiError("Unavailable dates must be today or later.", "date_in_past"));
        }
        var alreadyBooked = await db.Bookings.AnyAsync(item =>
            item.PhotographerId == profileId
            && item.EventDate == date
            && item.Status == "Confirmed", cancellationToken);
        if (alreadyBooked)
        {
            return Results.Conflict(new ApiError("This date has a confirmed booking.", "date_has_booking"));
        }

        var unavailable = new UnavailableDate
        {
            PhotographerId = profileId.Value,
            Date = date,
            Reason = input.Reason?.Trim()
        };
        db.UnavailableDates.Add(unavailable);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Results.Conflict(new ApiError("This date is already marked unavailable.", "duplicate_date"));
        }
        return Results.Created(
            $"/api/photographer/unavailable-dates/{unavailable.Id}",
            new AvailabilityDayDto(unavailable.Id, input.Date, false, unavailable.Reason));
    }

    private static async Task<IResult> RemoveUnavailableDate(
        int dateId,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var unavailable = await db.UnavailableDates
            .Include(item => item.Photographer)
            .SingleOrDefaultAsync(item => item.Id == dateId && item.Photographer.UserId == userId, cancellationToken);
        if (unavailable is null)
        {
            return Results.NotFound();
        }
        db.UnavailableDates.Remove(unavailable);
        await db.SaveChangesAsync(cancellationToken);
        return Results.NoContent();
    }

    private static IQueryable<Photographer> OwnProfileQuery(WedphoDbContext db) =>
        db.Photographers
            .Include(item => item.User)
            .Include(item => item.PortfolioPhotos.OrderBy(photo => photo.SortOrder))
            .Include(item => item.Packages.Where(package => package.IsActive))
            .Include(item => item.PrintSizes.OrderBy(size => size.Label));

    private static string? ValidatePackage(PackageInput input)
    {
        if (string.IsNullOrWhiteSpace(input.Name) || input.Name.Trim().Length > 100)
        {
            return "Package name is required and must be no longer than 100 characters.";
        }
        if (string.IsNullOrWhiteSpace(input.Description)
            || input.Description.Length > 1000
            || input.Inclusions is null
            || input.Inclusions.Count > 40)
        {
            return "Package description is required and must be no longer than 1000 characters; inclusions may contain up to 40 items.";
        }
        if (input.PriceJod <= 0 || input.PriceJod > 1_000_000)
        {
            return "Enter a price greater than 0 and no more than 1,000,000 JOD.";
        }
        if (input.PriceType is not ("Fixed" or "Hourly"))
        {
            return "Price type must be Fixed or Hourly.";
        }
        return null;
    }

    private static List<string> CleanList(IEnumerable<string> values) =>
        values.Where(value => !string.IsNullOrWhiteSpace(value))
            .Select(value => value.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Take(40)
            .ToList();
}
