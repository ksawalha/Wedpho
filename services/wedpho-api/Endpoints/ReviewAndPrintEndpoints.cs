using System.IO.Compression;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;
using Wedpho.Api.Services;

namespace Wedpho.Api.Endpoints;

public static class ReviewAndPrintEndpoints
{
    public static IEndpointRouteBuilder MapReviewAndPrintEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/reviews", CreateReview).RequireAuthorization(policy => policy.RequireRole("Couple"));
        app.MapPost("/api/reviews/{reviewId:int}/actions", ActOnReview).RequireAuthorization();
        app.MapGet("/api/print-orders", ListPrintOrders).RequireAuthorization();
        app.MapPost("/api/print-orders", CreatePrintOrder).RequireAuthorization(policy => policy.RequireRole("Couple"));
        app.MapGet("/api/print-orders/{printOrderId:int}", GetPrintOrder).RequireAuthorization();
        app.MapPatch("/api/print-orders/{printOrderId:int}", UpdatePrintOrder)
            .RequireAuthorization(policy => policy.RequireRole("Photographer"));
        app.MapGet("/api/print-orders/{printOrderId:int}/export", ExportPrintOrder)
            .RequireAuthorization(policy => policy.RequireRole("Photographer"));
        return app;
    }

    private static async Task<IResult> CreateReview(
        ReviewInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }
        if (input.Rating is < 1 or > 5 || string.IsNullOrWhiteSpace(input.Comment) || input.Comment.Length > 3000)
        {
            return Results.BadRequest(new ApiError("Choose a rating from 1 to 5 and write up to 3,000 characters.", "invalid_review"));
        }

        var booking = await db.Bookings
            .Include(item => item.Photographer).ThenInclude(profile => profile.User)
            .Include(item => item.Couple)
            .SingleOrDefaultAsync(item => item.Id == input.BookingId, cancellationToken);
        if (booking is null
            || booking.CoupleUserId != userId
            || booking.Status != "Completed")
        {
            return Results.Conflict(new ApiError("Only the couple on a completed booking can leave a review.", "booking_not_reviewable"));
        }
        if (await db.Reviews.AnyAsync(item => item.BookingId == booking.Id, cancellationToken))
        {
            return Results.Conflict(new ApiError("A booking can have one review.", "review_already_exists"));
        }

        var review = new Review
        {
            BookingId = booking.Id,
            Rating = input.Rating,
            Comment = input.Comment.Trim(),
            ReviewDate = DateTime.UtcNow
        };
        db.Reviews.Add(review);
        AddNotification(
            db,
            booking.Photographer.UserId,
            booking.Photographer.User.Email,
            "New verified review",
            $"{booking.Couple.CoupleNames ?? booking.Couple.FullName} left a {input.Rating}-star review.",
            "/photographer/profile");
        await db.SaveChangesAsync(cancellationToken);
        review.Booking = booking;
        return Results.Created($"/api/photographers/{booking.PhotographerId}/reviews", DtoMapper.Review(review));
    }

    private static async Task<IResult> ActOnReview(
        int reviewId,
        ReviewActionInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }
        var role = principal.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
        var review = await db.Reviews
            .Include(item => item.Booking).ThenInclude(booking => booking.Photographer)
            .Include(item => item.Booking).ThenInclude(booking => booking.Couple)
            .SingleOrDefaultAsync(item => item.Id == reviewId && !item.IsHidden, cancellationToken);
        if (review is null)
        {
            return Results.NotFound(new ApiError("Review not found.", "not_found"));
        }

        if (input.Action == "reply")
        {
            if (role != "Photographer"
                || review.Booking.Photographer.UserId != userId
                || review.Reply is not null
                || string.IsNullOrWhiteSpace(input.Text)
                || input.Text.Length > 2000)
            {
                return Results.Conflict(new ApiError("The photographer may post one public reply of up to 2,000 characters.", "reply_not_allowed"));
            }
            review.Reply = input.Text.Trim();
            review.RepliedAt = DateTime.UtcNow;
        }
        else if (input.Action == "report")
        {
            if (role is not ("Couple" or "Photographer" or "Admin"))
            {
                return Results.Forbid();
            }
            if (review.IsReported)
            {
                return Results.Conflict(new ApiError("This review has already been reported.", "already_reported"));
            }
            review.IsReported = true;
        }
        else
        {
            return Results.BadRequest(new ApiError("Choose reply or report.", "unknown_action"));
        }

        await db.SaveChangesAsync(cancellationToken);
        return Results.Ok(DtoMapper.Review(review));
    }

    private static async Task<IResult> ListPrintOrders(
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }
        var role = principal.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
        var orders = await PrintOrderQuery(db).OrderByDescending(item => item.OrderDate)
            .Take(100)
            .ToListAsync(cancellationToken);
        orders = await FilterAuthorizedOrders(orders, userId.Value, role, db, cancellationToken);
        return Results.Ok(orders.Select(DtoMapper.PrintOrder));
    }

    private static async Task<IResult> CreatePrintOrder(
        PrintOrderInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }
        if (input.Items.Count is < 1 or > 100
            || input.Items.Any(item => item.Quantity is < 1 or > 500)
            || input.Items.GroupBy(item => new { item.PhotoId, item.PrintSizeId }).Any(group => group.Count() > 1))
        {
            return Results.BadRequest(new ApiError("Choose 1 to 100 unique photo and size combinations.", "invalid_print_order"));
        }

        var booking = await db.Bookings
            .Include(item => item.Photographer).ThenInclude(profile => profile.User)
            .Include(item => item.Couple)
            .SingleOrDefaultAsync(item => item.Id == input.BookingId
                && item.CoupleUserId == userId
                && item.PhotosDelivered
                && (item.Status == "Confirmed" || item.Status == "Completed"), cancellationToken);
        if (booking is null)
        {
            return Results.NotFound(new ApiError("A print order requires delivered photos from your booking.", "photos_not_delivered"));
        }

        var photoIds = input.Items.Select(item => item.PhotoId).Distinct().ToArray();
        var sizeIds = input.Items.Select(item => item.PrintSizeId).Distinct().ToArray();
        var photos = await db.Photos.AsNoTracking()
            .Where(item => item.BookingId == booking.Id && photoIds.Contains(item.Id))
            .ToDictionaryAsync(item => item.Id, cancellationToken);
        var sizes = await db.PrintSizes.AsNoTracking()
            .Where(item => item.PhotographerId == booking.PhotographerId && sizeIds.Contains(item.Id))
            .ToDictionaryAsync(item => item.Id, cancellationToken);
        if (photos.Count != photoIds.Length || sizes.Count != sizeIds.Length)
        {
            return Results.BadRequest(new ApiError("Each photo and print size must belong to this booking and photographer.", "invalid_print_order_item"));
        }

        var order = new PrintOrder
        {
            BookingId = booking.Id,
            Status = "Requested",
            OrderDate = DateTime.UtcNow,
            Items = input.Items.Select(item => new PrintOrderItem
            {
                PhotoId = item.PhotoId,
                PrintSizeId = item.PrintSizeId,
                Quantity = item.Quantity
            }).ToList()
        };
        db.PrintOrders.Add(order);
        await db.SaveChangesAsync(cancellationToken);

        AddNotification(
            db,
            booking.Photographer.UserId,
            booking.Photographer.User.Email,
            "New print order",
            $"{booking.Couple.CoupleNames ?? booking.Couple.FullName} submitted an organized print order (#{order.Id}).",
            $"/print-orders/{order.Id}");
        await db.SaveChangesAsync(cancellationToken);

        await db.Entry(order).Collection(item => item.Items).Query()
            .Include(item => item.Photo).Include(item => item.PrintSize)
            .LoadAsync(cancellationToken);
        return Results.Created($"/api/print-orders/{order.Id}", DtoMapper.PrintOrder(order));
    }

    private static async Task<IResult> GetPrintOrder(
        int printOrderId,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        if (EndpointAccess.UserId(principal) is not int userId)
        {
            return Results.Unauthorized();
        }
        var role = principal.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
        var order = await PrintOrderQuery(db).SingleOrDefaultAsync(item => item.Id == printOrderId, cancellationToken);
        if (order is null || !await CanAccessOrder(order, userId, role, db, cancellationToken))
        {
            return Results.NotFound(new ApiError("Print order not found.", "not_found"));
        }
        return Results.Ok(DtoMapper.PrintOrder(order));
    }

    private static async Task<IResult> UpdatePrintOrder(
        int printOrderId,
        PrintOrderUpdateInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        if (input.Status is not ("Accepted" or "Sent to print" or "Ready" or "Delivered"))
        {
            return Results.BadRequest(new ApiError("Choose a valid print order status.", "invalid_print_status"));
        }
        if (EndpointAccess.UserId(principal) is not int userId)
        {
            return Results.Unauthorized();
        }
        var order = await db.PrintOrders
            .Include(item => item.Booking).ThenInclude(booking => booking.Photographer)
            .Include(item => item.Booking).ThenInclude(booking => booking.Couple)
            .Include(item => item.Items).ThenInclude(item => item.Photo)
            .Include(item => item.Items).ThenInclude(item => item.PrintSize)
            .SingleOrDefaultAsync(item => item.Id == printOrderId, cancellationToken);
        if (order is null || !await CanAccessOrder(order, userId, "Photographer", db, cancellationToken))
        {
            return Results.NotFound(new ApiError("Print order not found.", "not_found"));
        }

        var nextStateAllowed = (order.Status, input.Status) switch
        {
            ("Requested", "Accepted") => true,
            ("Accepted", "Sent to print") => true,
            ("Sent to print", "Ready") => true,
            ("Ready", "Delivered") => true,
            _ => false
        };
        if (!nextStateAllowed)
        {
            return Results.Conflict(new ApiError("Print order statuses must advance in order. Contents are locked once sent to print.", "invalid_print_transition"));
        }

        order.Status = input.Status;
        var couple = order.Booking.Couple;
        if (couple is not null)
        {
            AddNotification(
                db,
                couple.Id,
                couple.Email,
                "Print order updated",
                $"Your print order #{order.Id} is now {order.Status}.",
                $"/print-orders/{order.Id}");
        }
        await db.SaveChangesAsync(cancellationToken);
        return Results.Ok(DtoMapper.PrintOrder(order));
    }

    private static async Task<IResult> ExportPrintOrder(
        int printOrderId,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        CancellationToken cancellationToken)
    {
        if (EndpointAccess.UserId(principal) is not int userId)
        {
            return Results.Unauthorized();
        }
        var order = await PrintOrderQuery(db).SingleOrDefaultAsync(item => item.Id == printOrderId, cancellationToken);
        if (order is null || !await CanAccessOrder(order, userId, "Photographer", db, cancellationToken))
        {
            return Results.NotFound(new ApiError("Print order not found.", "not_found"));
        }

        try
        {
            await using var buffer = new MemoryStream();
            using (var archive = new ZipArchive(buffer, ZipArchiveMode.Create, leaveOpen: true))
            {
                var grouped = order.Items.GroupBy(item => item.PrintSize.Label)
                    .OrderBy(group => group.Key, StringComparer.OrdinalIgnoreCase);
                var summary = new StringBuilder();
                summary.AppendLine($"OrderID,Studio,Couple,EventDate,OrderStatus,Size,Photo,Quantity");
                var coupleName = order.Booking.Couple.CoupleNames ?? order.Booking.Couple.FullName;
                var eventDateStr = order.Booking.EventDate.ToString("yyyy-MM-dd");
                var studioName = order.Booking.Photographer.StudioName;

                foreach (var group in grouped)
                {
                    var folder = SafeArchiveName(group.Key);
                    var usedFiles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                    foreach (var item in group)
                    {
                        var fileName = SafeArchiveName(item.Photo.FileName);
                        if (!usedFiles.Add(fileName))
                        {
                            fileName = $"{item.PhotoId}-{fileName}";
                        }
                        var entry = archive.CreateEntry($"{folder}/{fileName}", CompressionLevel.NoCompression);
                        await using var entryStream = entry.Open();
                        await storage.CopyToAsync(item.Photo.ObjectKey, entryStream, cancellationToken);
                        summary.Append(order.Id).Append(',')
                            .Append(Csv(studioName)).Append(',')
                            .Append(Csv(coupleName)).Append(',')
                            .Append(Csv(eventDateStr)).Append(',')
                            .Append(Csv(order.Status)).Append(',')
                            .Append(Csv(group.Key)).Append(',')
                            .Append(Csv(item.Photo.FileName)).Append(',')
                            .Append(item.Quantity).Append('\n');
                    }
                }

                var summaryEntry = archive.CreateEntry("order-summary.csv", CompressionLevel.Optimal);
                await using var summaryStream = summaryEntry.Open();
                await using var writer = new StreamWriter(summaryStream, new UTF8Encoding(false));
                await writer.WriteAsync(summary.ToString());
            }
            buffer.Position = 0;
            return Results.File(buffer.ToArray(), "application/zip", $"wedpho-print-order-{order.Id}.zip");
        }
        catch (StorageConfigurationException exception)
        {
            return Results.Json(new ApiError(exception.Message, "storage_not_configured"), statusCode: 503);
        }
    }

    private static IQueryable<PrintOrder> PrintOrderQuery(WedphoDbContext db) =>
        db.PrintOrders.AsNoTracking()
            .Include(item => item.Booking).ThenInclude(booking => booking.Photographer)
            .Include(item => item.Booking).ThenInclude(booking => booking.Couple)
            .Include(item => item.Items).ThenInclude(item => item.Photo)
            .Include(item => item.Items).ThenInclude(item => item.PrintSize);

    private static async Task<List<PrintOrder>> FilterAuthorizedOrders(
        List<PrintOrder> orders,
        int userId,
        string? role,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        var allowedBookingIds = role switch
        {
            "Couple" => await db.Bookings.AsNoTracking()
                .Where(item => item.CoupleUserId == userId)
                .Select(item => item.Id)
                .ToListAsync(cancellationToken),
            "Photographer" => await GetPhotographerBookingIds(db, userId, cancellationToken),
            "Admin" => orders.Select(item => item.BookingId).ToList(),
            _ => []
        };
        var allowed = allowedBookingIds.ToHashSet();
        return orders.Where(item => allowed.Contains(item.BookingId)).ToList();
    }

    private static async Task<List<int>> GetPhotographerBookingIds(
        WedphoDbContext db,
        int userId,
        CancellationToken cancellationToken)
    {
        var photographerId = await db.Photographers.AsNoTracking()
            .Where(item => item.UserId == userId)
            .Select(item => (int?)item.Id)
            .SingleOrDefaultAsync(cancellationToken);
        return photographerId is null
            ? []
            : await db.Bookings.AsNoTracking()
                .Where(item => item.PhotographerId == photographerId.Value)
                .Select(item => item.Id)
                .ToListAsync(cancellationToken);
    }

    private static async Task<bool> CanAccessOrder(
        PrintOrder order,
        int userId,
        string? role,
        WedphoDbContext db,
        CancellationToken cancellationToken)
    {
        if (role == "Admin")
        {
            return true;
        }
        if (role == "Couple")
        {
            return order.Booking.CoupleUserId == userId;
        }
        if (role == "Photographer")
        {
            return order.Booking.Photographer.UserId == userId;
        }
        return await db.Bookings.AnyAsync(item =>
            item.Id == order.BookingId && item.CoupleUserId == userId, cancellationToken);
    }

    private static void AddNotification(
        WedphoDbContext db,
        int userId,
        string? email,
        string title,
        string message,
        string link)
    {
        db.Notifications.Add(new Notification
        {
            UserId = userId,
            Title = title,
            Message = message,
            Link = link,
            CreatedAt = DateTime.UtcNow
        });
        if (!string.IsNullOrWhiteSpace(email))
        {
            db.EmailOutbox.Add(new EmailOutbox
            {
                UserId = userId,
                Recipient = email,
                Subject = title,
                HtmlBody = $"<p>{System.Net.WebUtility.HtmlEncode(message)}</p><p><a href=\"{System.Net.WebUtility.HtmlEncode(link)}\">Open Wedpho</a></p>",
                CreatedAt = DateTime.UtcNow
            });
        }
    }

    private static string SafeArchiveName(string value)
    {
        var normalized = Path.GetFileName(value.Trim()).Replace("\\", "").Replace("/", "");
        var clean = new string(normalized.Where(character => char.IsLetterOrDigit(character)
                || character is '-' or '_' or '.' or ' ').ToArray()).Trim();
        return string.IsNullOrWhiteSpace(clean) ? "photo" : clean;
    }

    private static string Csv(string value) => $"\"{value.Replace("\"", "\"\"")}\"";
}
