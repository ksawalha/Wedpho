using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;
using Wedpho.Api.Services;

namespace Wedpho.Api.Endpoints;

public static class AdminEndpoints
{
    public static IEndpointRouteBuilder MapAdminEndpoints(this IEndpointRouteBuilder app)
    {
        var admin = app.MapGroup("/api/admin")
            .RequireAuthorization(policy => policy.RequireRole("Admin"));
        admin.MapGet("/dashboard", GetDashboard);
        admin.MapGet("/photographer-registrations", ListPhotographerRegistrations);
        admin.MapPost("/photographer-registrations/{photographerId:int}/decision", DecidePhotographer);
        admin.MapGet("/users", ListUsers);
        admin.MapPost("/users/{userId:int}/block", BlockUser);
        admin.MapPost("/users/{userId:int}/unblock", UnblockUser);
        admin.MapGet("/reported-reviews", ListReportedReviews);
        admin.MapPost("/reviews/{reviewId:int}/hide", HideReview);
        admin.MapGet("/audit-log", ListAuditLog);
        admin.MapGet("/breach-affected-users", ListBreachAffectedUsers);
        admin.MapPost("/breach-notify", NotifyBreachAffectedUsers);
        return app;
    }

    private static async Task<IResult> GetDashboard(
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var result = new AdminDashboardDto(
            await db.Photographers.CountAsync(item => item.ApprovalStatus == "Approved" && !item.User.IsBlocked, cancellationToken),
            await db.Photographers.CountAsync(item => item.ApprovalStatus == "Pending" && !item.User.IsBlocked, cancellationToken),
            await db.Bookings.CountAsync(cancellationToken),
            await db.Bookings.CountAsync(item => item.Status == "Confirmed", cancellationToken),
            await db.Bookings.CountAsync(item => item.Status == "Completed", cancellationToken),
            await db.Reviews.CountAsync(item => item.IsReported && !item.IsHidden, cancellationToken),
            await db.Users.CountAsync(item => item.Role == "Couple" && !item.IsBlocked, cancellationToken),
            await db.Users.CountAsync(item => item.IsBlocked, cancellationToken));
        return Results.Ok(result);
    }

    private static async Task<IResult> ListPhotographerRegistrations(
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        var profiles = await db.Photographers.AsNoTracking()
            .Include(item => item.User)
            .Include(item => item.PortfolioPhotos.OrderBy(photo => photo.SortOrder))
            .Include(item => item.Packages.Where(package => package.IsActive).OrderBy(package => package.PriceJod))
            .Include(item => item.PrintSizes)
            .Where(item => item.ApprovalStatus == "Pending" || item.ApprovalStatus == "Rejected")
            .OrderBy(item => item.ApprovalStatus == "Pending" ? 0 : 1)
            .ThenBy(item => item.Id)
            .Take(200)
            .ToListAsync(cancellationToken);
        var output = new List<PhotographerProfileDto>(profiles.Count);
        foreach (var profile in profiles)
        {
            output.Add(await DiscoveryEndpoints.BuildProfileDto(profile, db, storage, context, cancellationToken));
        }
        return Results.Ok(output);
    }

    private static async Task<IResult> DecidePhotographer(
        int photographerId,
        PhotographerDecisionInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        if (EndpointAccess.UserId(principal) is not int adminId
            || input.Decision is not ("approve" or "reject")
            || (input.Decision == "reject" && string.IsNullOrWhiteSpace(input.Reason)))
        {
            return Results.BadRequest(new ApiError("Choose approve or reject and include a reason when rejecting.", "invalid_decision"));
        }
        if (input.Reason?.Length > 1000)
        {
            return Results.BadRequest(new ApiError("The decision reason is too long.", "invalid_reason"));
        }

        var profile = await db.Photographers
            .Include(item => item.User)
            .Include(item => item.PortfolioPhotos.OrderBy(photo => photo.SortOrder))
            .Include(item => item.Packages.Where(package => package.IsActive))
            .Include(item => item.PrintSizes)
            .SingleOrDefaultAsync(item => item.Id == photographerId, cancellationToken);
        if (profile is null || profile.ApprovalStatus != "Pending" || profile.User.IsBlocked)
        {
            return Results.Conflict(new ApiError("This photographer is not awaiting a decision.", "not_pending"));
        }

        profile.ApprovalStatus = input.Decision == "approve" ? "Approved" : "Rejected";
        profile.RejectionReason = input.Decision == "reject" ? input.Reason!.Trim() : null;
        db.AuditLogs.Add(new AuditLog
        {
            AdminUserId = adminId,
            Action = input.Decision == "approve" ? "Approve photographer" : "Reject photographer",
            Target = $"Photographer:{profile.Id} ({profile.StudioName})",
            ActionTime = DateTime.UtcNow
        });
        AddNotification(
            db,
            profile.User,
            input.Decision == "approve" ? "Your profile is verified" : "Your application needs changes",
            input.Decision == "approve"
                ? "Your Wedpho photographer profile is approved and can now receive booking requests."
                : $"Your photographer application was not approved. Reason: {profile.RejectionReason}",
            "/photographer/profile");
        await db.SaveChangesAsync(cancellationToken);

        return Results.Ok(await DiscoveryEndpoints.BuildProfileDto(profile, db, storage, context, cancellationToken));
    }

    private static async Task<IResult> ListUsers(
        string? search,
        string? role,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var query = db.Users.AsNoTracking()
            .Include(item => item.Photographer)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(role) && role is "Couple" or "Photographer" or "Admin")
        {
            query = query.Where(item => item.Role == role);
        }

        var users = await query
            .OrderByDescending(item => item.Id)
            .Take(200)
            .ToListAsync(cancellationToken);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            users = users.Where(u =>
                u.FullName.Contains(term, StringComparison.OrdinalIgnoreCase)
                || (u.Email?.Contains(term, StringComparison.OrdinalIgnoreCase) ?? false)
                || (u.Photographer?.StudioName.Contains(term, StringComparison.OrdinalIgnoreCase) ?? false))
                .ToList();
        }

        return Results.Ok(users.Select(u => new AdminUserDto(
            u.Id,
            u.FullName,
            u.Email ?? "",
            u.PhoneNumber,
            u.Role,
            u.EmailConfirmed,
            u.IsBlocked,
            u.BlockReason,
            u.ConsentGiven,
            u.Photographer?.ApprovalStatus)));
    }

    private static async Task<IResult> BlockUser(
        int userId,
        UserBlockInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        UserManager<AppUser> users,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        if (EndpointAccess.UserId(principal) is not int adminId)
        {
            return Results.Unauthorized();
        }
        if (!input.Confirm || string.IsNullOrWhiteSpace(input.Reason) || input.Reason.Length > 1000)
        {
            return Results.BadRequest(new ApiError("Confirm the block and provide a reason of up to 1,000 characters.", "block_confirmation_required"));
        }
        if (userId == adminId)
        {
            return Results.BadRequest(new ApiError("You cannot block your own administrator account.", "cannot_block_self"));
        }

        var user = await users.FindByIdAsync(userId.ToString(System.Globalization.CultureInfo.InvariantCulture));
        if (user is null)
        {
            return Results.NotFound(new ApiError("User not found.", "not_found"));
        }
        user.IsBlocked = true;
        user.BlockReason = input.Reason.Trim();
        user.SecurityStamp = Guid.NewGuid().ToString("N");
        var updated = await users.UpdateAsync(user);
        if (!updated.Succeeded)
        {
            return Results.Problem("The account restriction could not be saved.", statusCode: 500);
        }
        db.AuditLogs.Add(new AuditLog
        {
            AdminUserId = adminId,
            Action = "Block user",
            Target = $"User:{user.Id} ({user.Email}) - {user.BlockReason}",
            ActionTime = DateTime.UtcNow
        });
        await db.SaveChangesAsync(cancellationToken);
        return Results.NoContent();
    }

    private static async Task<IResult> UnblockUser(
        int userId,
        System.Security.Claims.ClaimsPrincipal principal,
        UserManager<AppUser> users,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        if (EndpointAccess.UserId(principal) is not int adminId)
        {
            return Results.Unauthorized();
        }
        var user = await users.FindByIdAsync(userId.ToString(System.Globalization.CultureInfo.InvariantCulture));
        if (user is null)
        {
            return Results.NotFound(new ApiError("User not found.", "not_found"));
        }
        user.IsBlocked = false;
        user.BlockReason = null;
        user.SecurityStamp = Guid.NewGuid().ToString("N");
        var updated = await users.UpdateAsync(user);
        if (!updated.Succeeded)
        {
            return Results.Problem("The account restriction could not be removed.", statusCode: 500);
        }
        db.AuditLogs.Add(new AuditLog
        {
            AdminUserId = adminId,
            Action = "Unblock user",
            Target = $"User:{user.Id} ({user.Email})",
            ActionTime = DateTime.UtcNow
        });
        await db.SaveChangesAsync(cancellationToken);
        return Results.NoContent();
    }

    private static async Task<IResult> ListReportedReviews(
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var reviews = await db.Reviews.AsNoTracking()
            .Include(item => item.Booking).ThenInclude(booking => booking.Photographer)
            .Include(item => item.Booking).ThenInclude(booking => booking.Couple)
            .Where(item => item.IsReported && !item.IsHidden)
            .OrderBy(item => item.ReviewDate)
            .Take(200)
            .ToListAsync(cancellationToken);
        return Results.Ok(reviews.Select(DtoMapper.Review));
    }

    private static async Task<IResult> HideReview(
        int reviewId,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        if (EndpointAccess.UserId(principal) is not int adminId)
        {
            return Results.Unauthorized();
        }
        var review = await db.Reviews.SingleOrDefaultAsync(item =>
            item.Id == reviewId && item.IsReported && !item.IsHidden, cancellationToken);
        if (review is null)
        {
            return Results.NotFound(new ApiError("Reported review not found.", "not_found"));
        }
        review.IsHidden = true;
        db.AuditLogs.Add(new AuditLog
        {
            AdminUserId = adminId,
            Action = "Hide reported review",
            Target = $"Review:{review.Id}",
            ActionTime = DateTime.UtcNow
        });
        await db.SaveChangesAsync(cancellationToken);
        return Results.NoContent();
    }

    private static async Task<IResult> ListAuditLog(
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var log = await db.AuditLogs.AsNoTracking()
            .Include(item => item.AdminUser)
            .OrderByDescending(item => item.ActionTime)
            .Take(500)
            .Select(item => new AuditEntryDto(
                item.Id,
                item.AdminUser.FullName,
                item.Action,
                item.Target,
                item.ActionTime))
            .ToListAsync(cancellationToken);
        return Results.Ok(log);
    }

    private static async Task<IResult> ListBreachAffectedUsers(
        string? role,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var query = db.Users.AsNoTracking()
            .Where(item => item.Email != null && !item.Email.EndsWith("@wedpho.invalid"));
        if (!string.IsNullOrWhiteSpace(role) && role is "Couple" or "Photographer" or "Admin")
        {
            query = query.Where(item => item.Role == role);
        }

        var affected = await query
            .OrderBy(item => item.Id)
            .Select(item => new BreachAffectedUserDto(
                item.Id,
                item.FullName,
                item.Email!,
                item.PhoneNumber,
                item.Role,
                item.ConsentGiven))
            .ToListAsync(cancellationToken);
        return Results.Ok(affected);
    }

    private static async Task<IResult> NotifyBreachAffectedUsers(
        BreachNotifyInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        if (EndpointAccess.UserId(principal) is not int adminId)
        {
            return Results.Unauthorized();
        }
        if (!input.Confirm || string.IsNullOrWhiteSpace(input.IncidentSummary) || string.IsNullOrWhiteSpace(input.RecommendedAction))
        {
            return Results.BadRequest(new ApiError("Confirm and provide an incident summary and recommended action.", "invalid_breach_notice"));
        }

        var query = db.Users
            .Where(item => item.Email != null && !item.Email.EndsWith("@wedpho.invalid"));
        if (input.UserIds is { Count: > 0 })
        {
            query = query.Where(item => input.UserIds.Contains(item.Id));
        }

        var recipients = await query.ToListAsync(cancellationToken);
        var now = DateTime.UtcNow;
        foreach (var user in recipients)
        {
            AddNotification(
                db,
                user,
                "Important Security Notice (PDPL Article 17)",
                $"{input.IncidentSummary.Trim()} Recommended action: {input.RecommendedAction.Trim()}",
                "/account/settings");
        }

        db.AuditLogs.Add(new AuditLog
        {
            AdminUserId = adminId,
            Action = "Send data breach notice",
            Target = $"Users notified: {recipients.Count}",
            ActionTime = now
        });
        await db.SaveChangesAsync(cancellationToken);

        return Results.Ok(new BreachNotifyResultDto(
            recipients.Count,
            now,
            $"Queued 24-hour PDPL security incident notification for {recipients.Count} affected user(s)."));
    }

    private static void AddNotification(
        WedphoDbContext db,
        AppUser user,
        string title,
        string message,
        string link)
    {
        db.Notifications.Add(new Notification
        {
            UserId = user.Id,
            Title = title,
            Message = message,
            Link = link,
            CreatedAt = DateTime.UtcNow
        });
        if (!string.IsNullOrWhiteSpace(user.Email))
        {
            db.EmailOutbox.Add(new EmailOutbox
            {
                UserId = user.Id,
                Recipient = user.Email,
                Subject = title,
                HtmlBody = $"<p>{System.Net.WebUtility.HtmlEncode(message)}</p><p><a href=\"{System.Net.WebUtility.HtmlEncode(link)}\">Open Wedpho</a></p>",
                CreatedAt = DateTime.UtcNow
            });
        }
    }
}
