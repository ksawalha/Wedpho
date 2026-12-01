using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;

namespace Wedpho.Api.Endpoints;

public static class AccountEndpoints
{
    public static IEndpointRouteBuilder MapAccountEndpoints(this IEndpointRouteBuilder app)
    {
        var account = app.MapGroup("/api/account").RequireAuthorization();
        account.MapGet("/me", GetMe);
        account.MapPatch("/me", UpdateMe);
        account.MapDelete("/me", DeleteMe);
        account.MapGet("/me/export", ExportMyData);

        app.MapGet("/api/dashboard", GetDashboard).RequireAuthorization();
        app.MapPatch("/api/notifications/{notificationId:int}/read", MarkNotificationRead).RequireAuthorization();
        app.MapPost("/api/notifications/read-all", MarkAllNotificationsRead).RequireAuthorization();
        return app;
    }

    private static async Task<IResult> GetMe(
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }

        var user = await db.Users.AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == userId, cancellationToken);
        return user is null ? Results.NotFound() : Results.Ok(DtoMapper.Account(user));
    }

    private static async Task<IResult> UpdateMe(
        AccountUpdateInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }

        var user = await db.Users.SingleOrDefaultAsync(item => item.Id == userId, cancellationToken);
        if (user is null)
        {
            return Results.NotFound();
        }

        if (input.FullName is not null)
        {
            if (string.IsNullOrWhiteSpace(input.FullName) || input.FullName.Trim().Length > 120)
            {
                return Results.BadRequest(new ApiError("Name must be between 1 and 120 characters.", "invalid_name"));
            }
            user.FullName = input.FullName.Trim();
        }
        if (input.Phone is not null)
        {
            user.PhoneNumber = string.IsNullOrWhiteSpace(input.Phone) ? null : input.Phone.Trim();
        }
        if (input.CoupleNames is not null)
        {
            user.CoupleNames = string.IsNullOrWhiteSpace(input.CoupleNames) ? null : input.CoupleNames.Trim();
        }
        if (input.ConsentGiven is not null)
        {
            user.ConsentGiven = input.ConsentGiven.Value;
            user.ConsentUpdatedAt = DateTime.UtcNow;
        }
        if (input.ShareWithThirdParties is not null)
        {
            user.ShareWithThirdParties = input.ShareWithThirdParties.Value;
            user.ConsentUpdatedAt = DateTime.UtcNow;
        }

        await db.SaveChangesAsync(cancellationToken);
        return Results.Ok(DtoMapper.Account(user));
    }

    private static async Task<IResult> ExportMyData(
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }

        var user = await db.Users.AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == userId, cancellationToken);
        if (user is null)
        {
            return Results.NotFound();
        }

        var photographer = await db.Photographers.AsNoTracking()
            .Include(item => item.Packages)
            .Include(item => item.PrintSizes)
            .SingleOrDefaultAsync(item => item.UserId == user.Id, cancellationToken);

        var bookings = await db.Bookings.AsNoTracking()
            .Include(item => item.Photographer)
            .Include(item => item.Quote)
            .Where(item => item.CoupleUserId == user.Id || (photographer != null && item.PhotographerId == photographer.Id))
            .OrderByDescending(item => item.RequestTime)
            .Select(item => new
            {
                item.Id,
                item.RequestType,
                EventDate = item.EventDate.ToString("yyyy-MM-dd"),
                item.Locations,
                item.Services,
                item.EstimatedHours,
                item.Status,
                QuotePriceJod = item.Quote != null ? (decimal?)item.Quote.QuotePriceJod : null
            })
            .ToListAsync(cancellationToken);

        return Results.Ok(new
        {
            ExportedAtUtc = DateTime.UtcNow,
            Account = DtoMapper.Account(user),
            ConsentUpdatedAt = user.ConsentUpdatedAt,
            PhotographerProfile = photographer is null ? null : new
            {
                photographer.Id,
                photographer.StudioName,
                photographer.Bio,
                photographer.YearsExperience,
                photographer.AreasCovered,
                photographer.Services,
                photographer.ShootingStyles,
                photographer.ApprovalStatus
            },
            Bookings = bookings
        });
    }

    private static async Task<IResult> DeleteMe(
        System.Security.Claims.ClaimsPrincipal principal,
        SignInManager<AppUser> signInManager,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }

        var user = await db.Users.SingleOrDefaultAsync(item => item.Id == userId, cancellationToken);
        if (user is null)
        {
            return Results.NoContent();
        }

        user.UserName = $"deleted-{Guid.NewGuid():N}@wedpho.invalid";
        user.NormalizedUserName = user.UserName.ToUpperInvariant();
        user.Email = user.UserName;
        user.NormalizedEmail = user.NormalizedUserName;
        user.EmailConfirmed = false;
        user.FullName = "Deleted user";
        user.CoupleNames = null;
        user.PhoneNumber = null;
        user.ConsentGiven = false;
        user.ShareWithThirdParties = false;
        user.ConsentUpdatedAt = DateTime.UtcNow;
        user.IsBlocked = true;
        user.BlockReason = "Account deleted by the user";
        user.SecurityStamp = Guid.NewGuid().ToString("N");
        user.PasswordHash = null;

        var photographer = await db.Photographers
            .Include(item => item.PortfolioPhotos)
            .Include(item => item.Packages)
            .SingleOrDefaultAsync(item => item.UserId == user.Id, cancellationToken);
        if (photographer is not null)
        {
            photographer.ApprovalStatus = "Rejected";
            photographer.RejectionReason = "Account deleted";
            db.PortfolioPhotos.RemoveRange(photographer.PortfolioPhotos);
            db.Packages.RemoveRange(photographer.Packages);
        }

        db.Notifications.RemoveRange(db.Notifications.Where(item => item.UserId == user.Id));
        await db.SaveChangesAsync(cancellationToken);
        await signInManager.SignOutAsync();
        return Results.NoContent();
    }

    private static async Task<IResult> GetDashboard(
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }

        var user = await db.Users.AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == userId, cancellationToken);
        if (user is null || user.IsBlocked)
        {
            return Results.Forbid();
        }

        var bookings = db.Bookings
            .AsNoTracking()
            .Include(item => item.Photographer)
            .Include(item => item.Couple)
            .Include(item => item.Package)
            .Include(item => item.Quote)
            .Include(item => item.Review)
            .Where(item => item.CoupleUserId == user.Id);

        if (user.Role == "Photographer")
        {
            var profileId = await db.Photographers
                .Where(item => item.UserId == user.Id)
                .Select(item => (int?)item.Id)
                .SingleOrDefaultAsync(cancellationToken);
            bookings = profileId.HasValue
                ? db.Bookings.AsNoTracking()
                    .Include(item => item.Photographer)
                    .Include(item => item.Couple)
                    .Include(item => item.Package)
                    .Include(item => item.Quote)
                    .Include(item => item.Review)
                    .Where(item => item.PhotographerId == profileId.Value)
                : bookings.Where(_ => false);
        }
        else if (user.Role == "Admin")
        {
            bookings = db.Bookings.AsNoTracking()
                .Include(item => item.Photographer)
                .Include(item => item.Couple)
                .Include(item => item.Package)
                .Include(item => item.Quote)
                .Include(item => item.Review);
        }

        var allBookings = await bookings
            .OrderByDescending(item => item.RequestTime)
            .Take(25)
            .ToListAsync(cancellationToken);
        var notifications = await db.Notifications.AsNoTracking()
            .Where(item => item.UserId == user.Id)
            .OrderByDescending(item => item.CreatedAt)
            .Take(15)
            .Select(item => new NotificationDto(
                item.Id,
                item.Title,
                item.Message,
                item.CreatedAt,
                item.IsRead,
                item.Link))
            .ToListAsync(cancellationToken);

        return Results.Ok(new DashboardDto(
            user.Role,
            allBookings.Count(item => item.Status == "Pending"),
            allBookings.Count(item => item.Status == "Confirmed"),
            allBookings.Count(item => item.Status == "Completed"),
            notifications,
            allBookings.Select(DtoMapper.Booking).ToArray()));
    }

    private static async Task<IResult> MarkNotificationRead(
        int notificationId,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }

        var notification = await db.Notifications
            .SingleOrDefaultAsync(item => item.Id == notificationId && item.UserId == userId, cancellationToken);
        if (notification is null)
        {
            return Results.NotFound();
        }
        notification.IsRead = true;
        await db.SaveChangesAsync(cancellationToken);
        return Results.NoContent();
    }

    private static async Task<IResult> MarkAllNotificationsRead(
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }

        var unread = await db.Notifications
            .Where(item => item.UserId == userId && !item.IsRead)
            .ToListAsync(cancellationToken);
        foreach (var item in unread)
        {
            item.IsRead = true;
        }
        await db.SaveChangesAsync(cancellationToken);
        return Results.NoContent();
    }
}
