using System.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;

namespace Wedpho.Api.Endpoints;

public static class BookingEndpoints
{
    public static IEndpointRouteBuilder MapBookingEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/bookings", ListBookings).RequireAuthorization();
        app.MapPost("/api/bookings", CreateBooking).RequireAuthorization(policy => policy.RequireRole("Couple"));
        app.MapGet("/api/bookings/{bookingId:int}", GetBooking).RequireAuthorization();
        app.MapPatch("/api/bookings/{bookingId:int}", ActOnBooking).RequireAuthorization();
        return app;
    }

    private static async Task<IResult> ListBookings(
        string? status,
        System.Security.Claims.ClaimsPrincipal principal,
        Wedpho.Api.Data.WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        var role = principal.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
        if (userId is null || role is null)
        {
            return Results.Unauthorized();
        }

        IQueryable<Booking> query = db.Bookings
            .AsNoTracking()
            .Include(item => item.Photographer)
            .Include(item => item.Couple)
            .Include(item => item.Quote);

        if (role == "Couple")
        {
            query = query.Where(item => item.CoupleUserId == userId);
        }
        else if (role == "Photographer")
        {
            var photographerId = await db.Photographers
                .Where(item => item.UserId == userId)
                .Select(item => (int?)item.Id)
                .SingleOrDefaultAsync(cancellationToken);
            if (photographerId is null)
            {
                return Results.Ok(Array.Empty<BookingDto>());
            }
            query = query.Where(item => item.PhotographerId == photographerId);
        }
        else if (role != "Admin")
        {
            return Results.Forbid();
        }

        if (!string.IsNullOrWhiteSpace(status)
            && status is "Pending" or "Quoted" or "Confirmed" or "Declined" or "Cancelled" or "Completed")
        {
            query = query.Where(item => item.Status == status);
        }

        var bookings = await query.OrderByDescending(item => item.RequestTime)
            .Take(200)
            .ToListAsync(cancellationToken);
        return Results.Ok(bookings.Select(DtoMapper.Booking));
    }

    private static async Task<IResult> CreateBooking(
        BookingInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        Wedpho.Api.Data.WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        if (EndpointAccess.UserId(principal) is not int coupleUserId)
        {
            return Results.Unauthorized();
        }
        if (input.RequestType is not ("Package" or "Custom")
            || (input.RequestType == "Package" && input.PackageId is null)
            || (input.RequestType == "Custom" && input.PackageId is not null)
            || input.Locations.Count is < 1 or > 12
            || input.Services.Count is < 1 or > 12
            || input.EstimatedHours is < 1 or > 24
            || (input.Notes?.Length ?? 0) > 2000)
        {
            return Results.BadRequest(new ApiError("Complete each required booking field with a valid value.", "invalid_booking"));
        }
        if (input.EventDate < DateOnly.FromDateTime(DateTime.UtcNow.Date))
        {
            return Results.BadRequest(new ApiError("The event date must be today or later.", "event_date_in_past"));
        }

        var couple = await db.Users.SingleOrDefaultAsync(item => item.Id == coupleUserId, cancellationToken);
        if (couple is null || couple.IsBlocked)
        {
            return Results.Forbid();
        }
        if (!couple.ConsentGiven)
        {
            return Results.BadRequest(new ApiError("Give consent in account settings before sending a request.", "consent_required"));
        }

        var photographer = await db.Photographers
            .Include(item => item.User)
            .SingleOrDefaultAsync(item => item.Id == input.PhotographerId, cancellationToken);
        if (photographer is null || photographer.ApprovalStatus != "Approved" || photographer.User.IsBlocked)
        {
            return Results.NotFound(new ApiError("Only approved photographers can receive booking requests.", "photographer_unavailable"));
        }
        if (photographer.UserId == coupleUserId)
        {
            return Results.BadRequest(new ApiError("You cannot book your own profile.", "self_booking"));
        }

        Package? package = null;
        if (input.PackageId is not null)
        {
            package = await db.Packages.SingleOrDefaultAsync(item =>
                item.Id == input.PackageId
                && item.PhotographerId == photographer.Id
                && item.IsActive, cancellationToken);
            if (package is null)
            {
                return Results.BadRequest(new ApiError("Select an active package offered by this photographer.", "invalid_package"));
            }
        }

        var eventDate = input.EventDate.ToDateTime(TimeOnly.MinValue);
        var unavailable = await db.UnavailableDates.AnyAsync(item =>
            item.PhotographerId == photographer.Id && item.Date == eventDate, cancellationToken);
        if (unavailable)
        {
            return Results.Conflict(new ApiError("The photographer marked this date unavailable.", "date_unavailable"));
        }

        var booking = new Booking
        {
            CoupleUserId = couple.Id,
            PhotographerId = photographer.Id,
            PackageId = package?.Id,
            RequestType = input.RequestType,
            EventDate = eventDate,
            Locations = input.Locations.Where(value => !string.IsNullOrWhiteSpace(value))
                .Select(value => value.Trim()).ToList(),
            ReceptionIncluded = input.ReceptionIncluded,
            Services = input.Services.Where(value => !string.IsNullOrWhiteSpace(value))
                .Select(value => value.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToList(),
            EstimatedHours = input.EstimatedHours,
            Notes = string.IsNullOrWhiteSpace(input.Notes) ? null : input.Notes.Trim(),
            RequestTime = DateTime.UtcNow,
            Status = "Pending"
        };

        db.Bookings.Add(booking);
        QueueNotification(
            db,
            photographer.User,
            "New booking request",
            $"{couple.CoupleNames ?? couple.FullName} sent a request for {input.EventDate:dd MMM yyyy}.",
            $"/bookings/{booking.Id}");
        await db.SaveChangesAsync(cancellationToken);

        await db.Entry(booking).Reference(item => item.Couple).LoadAsync(cancellationToken);
        await db.Entry(booking).Reference(item => item.Photographer).LoadAsync(cancellationToken);
        await db.Entry(booking).Reference(item => item.Quote).LoadAsync(cancellationToken);
        return Results.Created($"/api/bookings/{booking.Id}", DtoMapper.Booking(booking));
    }

    private static async Task<IResult> GetBooking(
        int bookingId,
        System.Security.Claims.ClaimsPrincipal principal,
        Wedpho.Api.Data.WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var booking = await GetAuthorizedBooking(bookingId, principal, db, cancellationToken);
        return booking is null
            ? Results.NotFound(new ApiError("Booking not found.", "not_found"))
            : Results.Ok(DtoMapper.Booking(booking));
    }

    private static async Task<IResult> ActOnBooking(
        int bookingId,
        BookingActionInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        Wedpho.Api.Data.WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }
        var role = principal.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
        var booking = await db.Bookings
            .Include(item => item.Photographer).ThenInclude(profile => profile.User)
            .Include(item => item.Couple)
            .Include(item => item.Quote)
            .SingleOrDefaultAsync(item => item.Id == bookingId, cancellationToken);
        if (booking is null || !await CanAccess(booking, userId.Value, role, db, cancellationToken))
        {
            return Results.NotFound(new ApiError("Booking not found.", "not_found"));
        }

        var isPhotographer = booking.Photographer.UserId == userId;
        var isCouple = booking.CoupleUserId == userId;
        if (input.Action == "quote")
        {
            if (!isPhotographer || booking.Status != "Pending" || booking.RequestType != "Custom"
                || input.QuotePriceJod is null or <= 0 || (input.QuoteConditions?.Length ?? 0) > 2000)
            {
                return InvalidTransition();
            }
            booking.Quote ??= new Quote { BookingId = booking.Id };
            booking.Quote.QuotePriceJod = input.QuotePriceJod.Value;
            booking.Quote.Conditions = input.QuoteConditions?.Trim() ?? "";
            booking.Quote.QuoteDate = DateTime.UtcNow;
            booking.Status = "Quoted";
            booking.ResponseTime ??= DateTime.UtcNow;
            QueueNotification(
                db,
                booking.Couple,
                "You received a quote",
                $"{booking.Photographer.StudioName} sent a quote for your wedding request.",
                $"/bookings/{booking.Id}");
        }
        else if (input.Action == "accept-package")
        {
            if (!isPhotographer || booking.Status != "Pending" || booking.RequestType != "Package")
            {
                return InvalidTransition();
            }

            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            await LockPhotographerAsync(db, booking.PhotographerId, cancellationToken);
            var conflictCount = await CountOtherConfirmedBookings(db, booking, cancellationToken);
            if (conflictCount > 0 && input.ConfirmSecondBooking != true)
            {
                await transaction.RollbackAsync(cancellationToken);
                return Results.Conflict(new ApiError(
                    "You already have a confirmed booking on this date. Confirm the second booking to continue.",
                    "requires_second_booking_confirmation"));
            }
            booking.SecondBookingConfirmed = conflictCount > 0;
            booking.Status = "Confirmed";
            booking.ResponseTime ??= DateTime.UtcNow;
            QueueNotification(
                db,
                booking.Couple,
                "Your booking is confirmed",
                $"{booking.Photographer.StudioName} confirmed your package booking.",
                $"/bookings/{booking.Id}");
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return Results.Ok(DtoMapper.Booking(booking));
        }
        else if (input.Action == "accept-quote")
        {
            if (!isCouple || booking.Status != "Quoted" || booking.RequestType != "Custom" || booking.Quote is null)
            {
                return InvalidTransition();
            }

            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            await LockPhotographerAsync(db, booking.PhotographerId, cancellationToken);
            var conflictCount = await CountOtherConfirmedBookings(db, booking, cancellationToken);
            booking.QuoteAccepted = true;
            if (conflictCount > 0)
            {
                QueueNotification(
                    db,
                    booking.Photographer.User,
                    "Second booking approval needed",
                    $"{booking.Couple.CoupleNames ?? booking.Couple.FullName} accepted your quote. Confirm the second booking on {booking.EventDate:dd MMM yyyy}.",
                    $"/bookings/{booking.Id}");
            }
            else
            {
                booking.Status = "Confirmed";
                QueueNotification(
                    db,
                    booking.Photographer.User,
                    "Your quote was accepted",
                    $"{booking.Couple.CoupleNames ?? booking.Couple.FullName} accepted your quote.",
                    $"/bookings/{booking.Id}");
            }

            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return Results.Ok(DtoMapper.Booking(booking));
        }
        else if (input.Action == "confirm-second-booking")
        {
            if (!isPhotographer || booking.Status != "Quoted" || !booking.QuoteAccepted)
            {
                return InvalidTransition();
            }

            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            await LockPhotographerAsync(db, booking.PhotographerId, cancellationToken);
            booking.SecondBookingConfirmed = await CountOtherConfirmedBookings(db, booking, cancellationToken) > 0;
            booking.Status = "Confirmed";
            QueueNotification(
                db,
                booking.Couple,
                "Your booking is confirmed",
                $"{booking.Photographer.StudioName} confirmed your accepted quote.",
                $"/bookings/{booking.Id}");
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return Results.Ok(DtoMapper.Booking(booking));
        }
        else if (input.Action == "reject-second-booking")
        {
            if (!isPhotographer || booking.Status != "Quoted" || !booking.QuoteAccepted)
            {
                return InvalidTransition();
            }

            booking.QuoteAccepted = false;
            QueueNotification(
                db,
                booking.Couple,
                "Booking not confirmed",
                $"{booking.Photographer.StudioName} could not accept a second booking on this date. Your quote is still available.",
                $"/bookings/{booking.Id}");
        }
        else if (input.Action == "decline")
        {
            if (!isPhotographer || booking.Status != "Pending")
            {
                return InvalidTransition();
            }
            booking.Status = "Declined";
            booking.ResponseTime ??= DateTime.UtcNow;
            QueueNotification(
                db,
                booking.Couple,
                "Booking request declined",
                $"{booking.Photographer.StudioName} declined your request.",
                $"/bookings/{booking.Id}");
        }
        else if (input.Action == "withdraw")
        {
            if (!isCouple || booking.Status != "Pending")
            {
                return InvalidTransition();
            }
            booking.Status = "Cancelled";
            booking.CancelReason = "Withdrawn";
            QueueNotification(
                db,
                booking.Photographer.User,
                "Booking request withdrawn",
                $"{booking.Couple.CoupleNames ?? booking.Couple.FullName} withdrew the unanswered request.",
                $"/bookings/{booking.Id}");
        }
        else if (input.Action == "cancel")
        {
            if ((!isCouple && !isPhotographer)
                || booking.Status is not ("Quoted" or "Confirmed")
                || !EndpointAccess.IsCancellationReason(input.CancelReason))
            {
                return Results.BadRequest(new ApiError(
                    "Choose a valid cancellation reason. A confirmed booking also requires confirmation.",
                    "invalid_cancellation"));
            }
            if (booking.Status == "Confirmed" && input.ConfirmCancellation != true)
            {
                return Results.Conflict(new ApiError(
                    "Confirm that you want to cancel this confirmed booking.",
                    "cancellation_confirmation_required"));
            }

            booking.Status = "Cancelled";
            booking.CancelReason = input.CancelReason;
            booking.QuoteAccepted = false;
            var recipient = isCouple ? booking.Photographer.User : booking.Couple;
            QueueNotification(
                db,
                recipient,
                "Booking cancelled",
                $"The booking for {booking.EventDate:dd MMM yyyy} was cancelled. Reason: {input.CancelReason}.",
                $"/bookings/{booking.Id}");
        }
        else if (input.Action == "complete")
        {
            if (!isPhotographer || booking.Status != "Confirmed" || !booking.PhotosDelivered)
            {
                return InvalidTransition();
            }
            var ammanToday = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(3));
            if (DateOnly.FromDateTime(booking.EventDate) > ammanToday)
            {
                return Results.Conflict(new ApiError("A booking can be completed on or after its event date.", "event_date_not_reached"));
            }
            booking.Status = "Completed";
            QueueNotification(
                db,
                booking.Couple,
                "Your wedding booking is complete",
                "You can now leave a verified review for your photographer.",
                $"/bookings/{booking.Id}");
        }
        else
        {
            return Results.BadRequest(new ApiError("This booking action is not supported.", "unknown_action"));
        }

        await db.SaveChangesAsync(cancellationToken);
        return Results.Ok(DtoMapper.Booking(booking));
    }

    private static async Task<Booking?> GetAuthorizedBooking(
        int bookingId,
        System.Security.Claims.ClaimsPrincipal principal,
        Wedpho.Api.Data.WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        if (EndpointAccess.UserId(principal) is not int userId)
        {
            return null;
        }
        var role = principal.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
        var booking = await db.Bookings.AsNoTracking()
            .Include(item => item.Photographer)
            .Include(item => item.Couple)
            .Include(item => item.Quote)
            .SingleOrDefaultAsync(item => item.Id == bookingId, cancellationToken);
        if (booking is null || !await CanAccess(booking, userId, role, db, cancellationToken))
        {
            return null;
        }
        return booking;
    }

    private static async Task<bool> CanAccess(
        Booking booking,
        int userId,
        string? role,
        Wedpho.Api.Data.WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        if (role == "Admin")
        {
            return true;
        }
        if (role == "Couple")
        {
            return booking.CoupleUserId == userId;
        }
        if (role == "Photographer")
        {
            return await db.Photographers.AnyAsync(
                item => item.Id == booking.PhotographerId && item.UserId == userId,
                cancellationToken);
        }
        return false;
    }

    private static async Task<int> CountOtherConfirmedBookings(
        WedphoDbContext db,
        Booking booking,
        CancellationToken cancellationToken) =>
        await db.Bookings.CountAsync(item =>
            item.Id != booking.Id
            && item.PhotographerId == booking.PhotographerId
            && item.EventDate == booking.EventDate
            && item.Status == "Confirmed", cancellationToken);

    private static async Task LockPhotographerAsync(
        WedphoDbContext db,
        int photographerId,
        CancellationToken cancellationToken)
    {
        var connection = db.Database.GetDbConnection();
        await using var command = connection.CreateCommand();
        command.Transaction = db.Database.CurrentTransaction?.GetDbTransaction();
        command.CommandType = CommandType.Text;
        command.CommandText = "SELECT `Id` FROM `Photographers` WHERE `Id` = @photographerId FOR UPDATE";
        var parameter = command.CreateParameter();
        parameter.ParameterName = "@photographerId";
        parameter.Value = photographerId;
        command.Parameters.Add(parameter);
        await command.ExecuteScalarAsync(cancellationToken);
    }

    private static void QueueNotification(
        Wedpho.Api.Data.WedphoDbContext db,
        AppUser recipient,
        string title,
        string message,
        string link)
    {
        db.Notifications.Add(new Notification
        {
            UserId = recipient.Id,
            Title = title,
            Message = message,
            Link = link,
            CreatedAt = DateTime.UtcNow
        });
        if (!string.IsNullOrWhiteSpace(recipient.Email))
        {
            db.EmailOutbox.Add(new EmailOutbox
            {
                UserId = recipient.Id,
                Recipient = recipient.Email,
                Subject = title,
                HtmlBody = $"<p>{System.Net.WebUtility.HtmlEncode(message)}</p><p><a href=\"{System.Net.WebUtility.HtmlEncode(link)}\">Open Wedpho</a></p>",
                CreatedAt = DateTime.UtcNow
            });
        }
    }

    private static IResult InvalidTransition() =>
        Results.Conflict(new ApiError("This action is not allowed for the current booking status or account role.", "invalid_booking_transition"));
}
