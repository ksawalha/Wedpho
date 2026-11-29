using Microsoft.EntityFrameworkCore;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;
using Wedpho.Api.Services;

namespace Wedpho.Api.Endpoints;

public static class PhotoEndpoints
{
    public static IEndpointRouteBuilder MapPhotoEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/bookings/{bookingId:int}/photos", ListPhotos).RequireAuthorization();
        app.MapPost("/api/bookings/{bookingId:int}/photos/upload-url", RequestUpload)
            .RequireAuthorization(policy => policy.RequireRole("Photographer"));
        app.MapPost("/api/bookings/{bookingId:int}/photos/complete", CompleteUpload)
            .RequireAuthorization(policy => policy.RequireRole("Photographer"));
        app.MapPost("/api/photos/{photoId:int}/download-url", RequestDownload).RequireAuthorization();

        app.MapMethods("/api/storage/local-upload/{token}", ["PUT"], ServeLocalUpload).AllowAnonymous();
        app.MapGet("/api/storage/local/{token}", ServeLocalUpload).AllowAnonymous();
        return app;
    }

    private static async Task<IResult> ListPhotos(
        int bookingId,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        var booking = await BookingEndpoints.GetAuthorizedBooking(bookingId, principal, db, cancellationToken);
        if (booking is null)
        {
            return Results.NotFound(new ApiError("Booking not found.", "not_found"));
        }
        if (booking.Status is not ("Confirmed" or "Completed") || !booking.PhotosDelivered)
        {
            return Results.Conflict(new ApiError("Photos are not available yet.", "photos_not_delivered"));
        }

        var photos = await db.Photos.AsNoTracking()
            .Where(item => item.BookingId == bookingId)
            .OrderBy(item => item.UploadDate)
            .ToListAsync(cancellationToken);
        var output = new List<PhotoDto>(photos.Count);
        foreach (var photo in photos)
        {
            output.Add(new PhotoDto(
                photo.Id,
                photo.BookingId,
                photo.FileName,
                photo.ContentType,
                photo.SizeBytes,
                photo.UploadDate,
                await storage.CreateDownloadUrlAsync(photo.ObjectKey, context, cancellationToken)));
        }
        return Results.Ok(output);
    }

    private static async Task<IResult> RequestUpload(
        int bookingId,
        PhotoUploadInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        if (input.SizeBytes is <= 0 or > 104_857_600
            || string.IsNullOrWhiteSpace(input.FileName)
            || input.FileName.Length > 255
            || !input.ContentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
        {
            return Results.BadRequest(new ApiError("Use an image file smaller than 100 MB.", "invalid_photo"));
        }

        var booking = await BookingEndpoints.GetAuthorizedBooking(bookingId, principal, db, cancellationToken);
        if (booking is null || booking.Photographer.UserId != EndpointAccess.UserId(principal))
        {
            return Results.NotFound(new ApiError("Booking not found.", "not_found"));
        }
        if (booking.Status != "Confirmed")
        {
            return Results.Conflict(new ApiError("Only confirmed bookings can receive delivered photos.", "booking_not_confirmed"));
        }
        try
        {
            var ticket = await storage.CreateUploadTicketAsync(
                $"booking/{bookingId}",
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

    private static async Task<IResult> CompleteUpload(
        int bookingId,
        PhotoUploadComplete input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        CancellationToken cancellationToken)
    {
        if (EndpointAccess.UserId(principal) is not int photographerUserId
            || string.IsNullOrWhiteSpace(input.FileName)
            || input.FileName.Length > 255
            || input.SizeBytes is <= 0 or > 104_857_600
            || !input.ContentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase)
            || !input.ObjectKey.StartsWith($"booking/{bookingId}/", StringComparison.Ordinal))
        {
            return Results.BadRequest(new ApiError("The uploaded image metadata is invalid.", "invalid_photo"));
        }

        var booking = await db.Bookings
            .Include(item => item.Photographer)
            .SingleOrDefaultAsync(item => item.Id == bookingId, cancellationToken);
        if (booking is null || booking.Photographer.UserId != photographerUserId)
        {
            return Results.NotFound(new ApiError("Booking not found.", "not_found"));
        }
        if (booking.Status != "Confirmed")
        {
            return Results.Conflict(new ApiError("Only confirmed bookings can receive delivered photos.", "booking_not_confirmed"));
        }
        if (!await storage.ExistsAsync(input.ObjectKey, cancellationToken))
        {
            return Results.BadRequest(new ApiError("The uploaded file was not found in private storage.", "upload_missing"));
        }

        var photo = new Photo
        {
            BookingId = bookingId,
            ObjectKey = input.ObjectKey,
            FileName = Path.GetFileName(input.FileName),
            ContentType = input.ContentType,
            SizeBytes = input.SizeBytes,
            UploadDate = DateTime.UtcNow
        };
        db.Photos.Add(photo);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Results.Conflict(new ApiError("This photo has already been registered.", "photo_already_registered"));
        }
        return Results.Created($"/api/bookings/{bookingId}/photos", new PhotoDto(
            photo.Id,
            photo.BookingId,
            photo.FileName,
            photo.ContentType,
            photo.SizeBytes,
            photo.UploadDate,
            null));
    }

    private static async Task<IResult> RequestDownload(
        int photoId,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        var photo = await db.Photos.AsNoTracking()
            .Include(item => item.Booking)
            .ThenInclude(booking => booking.Photographer)
            .SingleOrDefaultAsync(item => item.Id == photoId, cancellationToken);
        if (photo is null
            || !await BookingEndpoints.CanAccess(photo.Booking, EndpointAccess.UserId(principal) ?? -1,
                principal.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value, db, cancellationToken)
            || photo.Booking.Status is not ("Confirmed" or "Completed")
            || !photo.Booking.PhotosDelivered)
        {
            return Results.NotFound(new ApiError("Photo not found.", "not_found"));
        }

        var url = await storage.CreateDownloadUrlAsync(photo.ObjectKey, context, cancellationToken);
        if (url is null)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
        return Results.Ok(new DownloadTicket(url, DateTime.UtcNow.AddMinutes(5)));
    }

    private static async Task ServeLocalUpload(
        string token,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        await storage.ServeLocalUploadAsync(token, context, cancellationToken);
    }
}
