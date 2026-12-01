using Microsoft.EntityFrameworkCore;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;
using Wedpho.Api.Services;

namespace Wedpho.Api.Endpoints;

public static class DiscoveryEndpoints
{
    public static IEndpointRouteBuilder MapDiscoveryEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/photographers", ListPhotographers).AllowAnonymous();
        app.MapGet("/api/photographers/{photographerId:int}", GetPhotographer).AllowAnonymous();
        app.MapGet("/api/photographers/{photographerId:int}/availability", GetAvailability).AllowAnonymous();
        app.MapGet("/api/photographers/{photographerId:int}/reviews", GetReviews).AllowAnonymous();
        return app;
    }

    private static async Task<IResult> ListPhotographers(
        string? search,
        string? style,
        string? service,
        string? area,
        DateOnly? eventDate,
        decimal? minPrice,
        decimal? maxPrice,
        double? minRating,
        string? sort,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        var candidates = await db.Photographers.AsNoTracking()
            .Include(item => item.User)
            .Include(item => item.Packages.Where(pkg => pkg.IsActive))
            .Include(item => item.PortfolioPhotos.OrderBy(photo => photo.SortOrder))
            .Where(item => item.ApprovalStatus == "Approved" && !item.User.IsBlocked)
            .Take(100)
            .ToListAsync(cancellationToken);

        var ids = candidates.Select(item => item.Id).ToArray();
        var ratings = await db.Reviews.AsNoTracking()
            .Where(review => !review.IsHidden && ids.Contains(review.Booking.PhotographerId))
            .GroupBy(review => review.Booking.PhotographerId)
            .Select(group => new
            {
                PhotographerId = group.Key,
                Average = group.Average(review => (double)review.Rating),
                Count = group.Count()
            })
            .ToDictionaryAsync(item => item.PhotographerId, cancellationToken);

        var responseSamples = await db.Bookings.AsNoTracking()
            .Where(booking => booking.ResponseTime != null && ids.Contains(booking.PhotographerId))
            .Select(booking => new
            {
                booking.PhotographerId,
                booking.RequestTime,
                ResponseTime = booking.ResponseTime!.Value
            })
            .ToListAsync(cancellationToken);
        var responseHours = responseSamples
            .GroupBy(sample => sample.PhotographerId)
            .ToDictionary(
                group => group.Key,
                group => (double?)group.Average(sample => (sample.ResponseTime - sample.RequestTime).TotalHours));

        var items = new List<(Photographer Profile, double Rating, int Count, double? Response, decimal? Price)>();
        foreach (var profile in candidates)
        {
            var rating = ratings.GetValueOrDefault(profile.Id);
            var activePackages = profile.Packages.Where(item => item.IsActive).ToList();
            var price = activePackages.Count == 0
                ? (decimal?)null
                : activePackages.Min(item => item.PriceJod);

            if (!MatchesText(profile.StudioName, search)
                && !MatchesText(profile.Bio, search)
                && !profile.AreasCovered.Any(value => MatchesText(value, search))
                && !profile.Services.Any(value => MatchesText(value, search))
                && !profile.ShootingStyles.Any(value => MatchesText(value, search)))
            {
                continue;
            }
            if (!string.IsNullOrWhiteSpace(style)
                && !profile.ShootingStyles.Any(value => value.Contains(style, StringComparison.OrdinalIgnoreCase)))
            {
                continue;
            }
            if (!string.IsNullOrWhiteSpace(service)
                && !profile.Services.Any(value => value.Contains(service, StringComparison.OrdinalIgnoreCase)))
            {
                continue;
            }
            if (!string.IsNullOrWhiteSpace(area)
                && !profile.AreasCovered.Any(value => value.Contains(area, StringComparison.OrdinalIgnoreCase)))
            {
                continue;
            }
            if (minPrice is not null && (price is null || price < minPrice))
            {
                continue;
            }
            if (maxPrice is not null && (price is null || price > maxPrice))
            {
                continue;
            }
            if (minRating is not null && (rating?.Average ?? 0) < minRating)
            {
                continue;
            }
            items.Add((profile, rating?.Average ?? 0, rating?.Count ?? 0, responseHours.GetValueOrDefault(profile.Id), price));
        }

        if (eventDate is not null)
        {
            var target = eventDate.Value.ToDateTime(TimeOnly.MinValue);
            var dateMatches = await db.UnavailableDates.AsNoTracking()
                .Where(item => ids.Contains(item.PhotographerId) && item.Date == target)
                .Select(item => item.PhotographerId)
                .ToListAsync(cancellationToken);
            var confirmedMatches = await db.Bookings.AsNoTracking()
                .Where(item => ids.Contains(item.PhotographerId)
                    && item.EventDate == target
                    && item.Status == "Confirmed")
                .Select(item => item.PhotographerId)
                .ToListAsync(cancellationToken);
            var unavailable = dateMatches.Concat(confirmedMatches).ToHashSet();
            items = items.Where(item => !unavailable.Contains(item.Profile.Id)).ToList();
        }

        items = sort switch
        {
            "rating" => items.OrderByDescending(item => item.Rating).ToList(),
            "price-low" => items.OrderBy(item => item.Price ?? decimal.MaxValue).ToList(),
            "price-high" => items.OrderByDescending(item => item.Price ?? decimal.MinValue).ToList(),
            _ => items.OrderByDescending(item => item.Rating).ThenBy(item => item.Price ?? decimal.MaxValue).ToList()
        };

        var response = new List<PhotographerCardDto>(items.Count);
        foreach (var item in items)
        {
            var cover = item.Profile.PortfolioPhotos.FirstOrDefault();
            var url = cover is null
                ? null
                : await storage.CreateDownloadUrlAsync(cover.ObjectKey, context, cancellationToken, inlinePreview: true);
            response.Add(new PhotographerCardDto(
                item.Profile.Id,
                item.Profile.StudioName,
                item.Profile.Bio,
                item.Profile.YearsExperience,
                item.Profile.AreasCovered,
                item.Profile.Services,
                item.Profile.ShootingStyles,
                item.Rating,
                item.Count,
                item.Response,
                item.Price,
                url,
                true));
        }

        return Results.Ok(response);
    }

    private static async Task<IResult> GetPhotographer(
        int photographerId,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        var profile = await db.Photographers.AsNoTracking()
            .Include(item => item.User)
            .Include(item => item.PortfolioPhotos.OrderBy(photo => photo.SortOrder))
            .Include(item => item.Packages.Where(package => package.IsActive).OrderBy(package => package.PriceJod))
            .Include(item => item.PrintSizes.OrderBy(size => size.Label))
            .SingleOrDefaultAsync(item => item.Id == photographerId
                && item.ApprovalStatus == "Approved"
                && !item.User.IsBlocked, cancellationToken);
        if (profile is null)
        {
            return Results.NotFound(new ApiError("This photographer profile is not available.", "not_found"));
        }

        return Results.Ok(await BuildProfileDto(profile, db, storage, context, cancellationToken));
    }

    private static async Task<IResult> GetAvailability(
        int photographerId,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var exists = await db.Photographers.AsNoTracking()
            .AnyAsync(profile => profile.Id == photographerId
                && profile.ApprovalStatus == "Approved"
                && !profile.User.IsBlocked, cancellationToken);
        if (!exists)
        {
            return Results.NotFound(new ApiError("This photographer profile is not available.", "not_found"));
        }

        var start = DateTime.UtcNow.Date;
        var end = start.AddDays(366);
        var unavailable = await db.UnavailableDates.AsNoTracking()
            .Where(item => item.PhotographerId == photographerId && item.Date >= start && item.Date < end)
            .Select(item => new AvailabilityDayDto(item.Id, DateOnly.FromDateTime(item.Date), false, item.Reason))
            .ToListAsync(cancellationToken);
        var confirmed = await db.Bookings.AsNoTracking()
            .Where(item => item.PhotographerId == photographerId
                && item.Status == "Confirmed"
                && item.EventDate >= start
                && item.EventDate < end)
            .Select(item => item.EventDate)
            .ToListAsync(cancellationToken);

        var dates = unavailable.ToDictionary(item => item.Date, item => item);
        foreach (var date in confirmed)
        {
            var day = DateOnly.FromDateTime(date);
            dates.TryAdd(day, new AvailabilityDayDto(null, day, false, "Confirmed booking"));
        }

        return Results.Ok(dates.Values.OrderBy(item => item.Date));
    }

    private static async Task<IResult> GetReviews(
        int photographerId,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var reviews = await db.Reviews.AsNoTracking()
            .Include(item => item.Booking)
            .ThenInclude(booking => booking.Couple)
            .Where(item => item.Booking.PhotographerId == photographerId
                && item.Booking.Photographer.ApprovalStatus == "Approved"
                && !item.IsHidden)
            .OrderByDescending(item => item.ReviewDate)
            .ToListAsync(cancellationToken);

        return Results.Ok(reviews.Select(DtoMapper.Review));
    }

    public static async Task<PhotographerProfileDto> BuildProfileDto(
        Photographer profile,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        var rating = await db.Reviews.AsNoTracking()
            .Where(review => review.Booking.PhotographerId == profile.Id && !review.IsHidden)
            .GroupBy(review => review.Booking.PhotographerId)
            .Select(group => new { Average = group.Average(review => (double)review.Rating), Count = group.Count() })
            .SingleOrDefaultAsync(cancellationToken);
        var responseSamples = await db.Bookings.AsNoTracking()
            .Where(booking => booking.PhotographerId == profile.Id && booking.ResponseTime != null)
            .Select(booking => new { booking.RequestTime, ResponseTime = booking.ResponseTime!.Value })
            .ToListAsync(cancellationToken);
        double? responseTime = responseSamples.Count == 0
            ? null
            : responseSamples.Average(sample => (sample.ResponseTime - sample.RequestTime).TotalHours);
        var portfolio = new List<PortfolioPhotoDto>();
        foreach (var photo in profile.PortfolioPhotos.OrderBy(item => item.SortOrder))
        {
            portfolio.Add(new PortfolioPhotoDto(
                photo.Id,
                photo.ObjectKey,
                await storage.CreateDownloadUrlAsync(photo.ObjectKey, context, cancellationToken, inlinePreview: true),
                photo.Album,
                photo.SortOrder,
                photo.FileName));
        }
        var cover = profile.PortfolioPhotos.OrderBy(item => item.SortOrder).FirstOrDefault();
        var coverUrl = cover is null
            ? null
            : await storage.CreateDownloadUrlAsync(cover.ObjectKey, context, cancellationToken, inlinePreview: true);
        var activePackages = profile.Packages.Where(item => item.IsActive).OrderBy(item => item.PriceJod).ToList();
        var startingPrice = activePackages.Count == 0
            ? (decimal?)null
            : activePackages.Min(item => item.PriceJod);

        return new PhotographerProfileDto(
            profile.Id,
            profile.StudioName,
            profile.Bio,
            profile.YearsExperience,
            profile.AreasCovered,
            profile.Services,
            profile.ShootingStyles,
            rating?.Average ?? 0,
            rating?.Count ?? 0,
            responseTime,
            startingPrice,
            coverUrl,
            profile.ApprovalStatus == "Approved",
            profile.UserId,
            profile.ContactDetails,
            profile.ApprovalStatus,
            profile.RejectionReason,
            profile.ExistingWorkLinks,
            portfolio,
            activePackages.Select(DtoMapper.Package).ToArray(),
            profile.PrintSizes.OrderBy(item => item.Label).Select(item => new PrintSizeDto(item.Id, item.Label)).ToArray());
    }

    private static bool MatchesText(string value, string? term) =>
        string.IsNullOrWhiteSpace(term) || value.Contains(term, StringComparison.OrdinalIgnoreCase);
}
