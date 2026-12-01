using System.IO.Compression;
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
        app.MapGet("/api/bookings/{bookingId:int}/photos/archive", DownloadArchive).RequireAuthorization();
        app.MapPost("/api/bookings/{bookingId:int}/photos/upload-url", RequestUpload)
            .RequireAuthorization(policy => policy.RequireRole("Photographer"));
        app.MapPost("/api/bookings/{bookingId:int}/photos/complete", CompleteUpload)
            .RequireAuthorization(policy => policy.RequireRole("Photographer"));
        app.MapPost("/api/bookings/{bookingId:int}/photos/resumable/init", InitResumableUpload)
            .RequireAuthorization(policy => policy.RequireRole("Photographer"));
        app.MapGet("/api/bookings/{bookingId:int}/photos/resumable/{sessionId}", GetResumableStatus)
            .RequireAuthorization(policy => policy.RequireRole("Photographer"));
        app.MapPut("/api/bookings/{bookingId:int}/photos/resumable/{sessionId}/chunk", UploadResumableChunk)
            .RequireAuthorization(policy => policy.RequireRole("Photographer"));
        app.MapPost("/api/bookings/{bookingId:int}/photos/resumable/{sessionId}/complete", CompleteResumableUpload)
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
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }
        var role = principal.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
        var booking = await BookingEndpoints.GetAuthorizedBooking(bookingId, principal, db, cancellationToken);
        if (booking is null || !await BookingEndpoints.CanAccessDeliveredPhotos(booking, userId.Value, role, db, cancellationToken))
        {
            return Results.NotFound(new ApiError("Booking not found.", "not_found"));
        }

        var isAssignedPhotographer = role == "Photographer" && booking.Photographer.UserId == userId.Value;
        if (booking.Status is not ("Confirmed" or "Completed")
            || (!booking.PhotosDelivered && !isAssignedPhotographer))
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
                await storage.CreateDownloadUrlAsync(photo.ObjectKey, context, cancellationToken, inlinePreview: true, contentType: photo.ContentType)));
        }
        return Results.Ok(output);
    }

    private static async Task<IResult> DownloadArchive(
        int bookingId,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        CancellationToken cancellationToken)
    {
        var userId = EndpointAccess.UserId(principal);
        if (userId is null)
        {
            return Results.Unauthorized();
        }
        var role = principal.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
        var booking = await BookingEndpoints.GetAuthorizedBooking(bookingId, principal, db, cancellationToken);
        if (booking is null || !await BookingEndpoints.CanAccessDeliveredPhotos(booking, userId.Value, role, db, cancellationToken))
        {
            return Results.NotFound(new ApiError("Booking not found.", "not_found"));
        }

        var isAssignedPhotographer = role == "Photographer" && booking.Photographer.UserId == userId.Value;
        if (booking.Status is not ("Confirmed" or "Completed")
            || (!booking.PhotosDelivered && !isAssignedPhotographer))
        {
            return Results.Conflict(new ApiError("Photos are not available yet.", "photos_not_delivered"));
        }

        var photos = await db.Photos.AsNoTracking()
            .Where(item => item.BookingId == bookingId)
            .OrderBy(item => item.UploadDate)
            .ToListAsync(cancellationToken);
        if (photos.Count == 0)
        {
            return Results.NotFound(new ApiError("No delivered photos found.", "not_found"));
        }

        try
        {
            await using var buffer = new MemoryStream();
            using (var archive = new ZipArchive(buffer, ZipArchiveMode.Create, leaveOpen: true))
            {
                var usedNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var photo in photos)
                {
                    var name = Path.GetFileName(photo.FileName);
                    if (string.IsNullOrWhiteSpace(name))
                    {
                        name = $"photo-{photo.Id}.jpg";
                    }
                    if (!usedNames.Add(name))
                    {
                        name = $"{photo.Id}-{name}";
                    }
                    var entry = archive.CreateEntry(name, CompressionLevel.NoCompression);
                    await using var entryStream = entry.Open();
                    await storage.CopyToAsync(photo.ObjectKey, entryStream, cancellationToken);
                }
            }
            buffer.Position = 0;
            return Results.File(buffer.ToArray(), "application/zip", $"wedpho-booking-{bookingId}-photos.zip");
        }
        catch (StorageConfigurationException exception)
        {
            return Results.Json(new ApiError(exception.Message, "storage_not_configured"), statusCode: 503);
        }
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

    private static async Task<IResult> InitResumableUpload(
        int bookingId,
        PhotoUploadInput input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        CancellationToken cancellationToken)
    {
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
            var session = await storage.InitResumableAsync(
                $"booking/{bookingId}",
                input.FileName,
                input.ContentType,
                input.SizeBytes,
                cancellationToken);
            return Results.Ok(session);
        }
        catch (Exception ex) when (ex is ArgumentException or StorageConfigurationException)
        {
            return Results.BadRequest(new ApiError(ex.Message, "invalid_photo"));
        }
    }

    private static async Task<IResult> GetResumableStatus(
        int bookingId,
        string sessionId,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        CancellationToken cancellationToken)
    {
        var booking = await BookingEndpoints.GetAuthorizedBooking(bookingId, principal, db, cancellationToken);
        if (booking is null || booking.Photographer.UserId != EndpointAccess.UserId(principal))
        {
            return Results.NotFound(new ApiError("Booking not found.", "not_found"));
        }
        try
        {
            return Results.Ok(await storage.GetResumableStatusAsync(sessionId, cancellationToken));
        }
        catch (FileNotFoundException ex)
        {
            return Results.NotFound(new ApiError(ex.Message, "session_not_found"));
        }
    }

    private static async Task<IResult> UploadResumableChunk(
        int bookingId,
        string sessionId,
        long offset,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        var booking = await BookingEndpoints.GetAuthorizedBooking(bookingId, principal, db, cancellationToken);
        if (booking is null || booking.Photographer.UserId != EndpointAccess.UserId(principal))
        {
            return Results.NotFound(new ApiError("Booking not found.", "not_found"));
        }
        try
        {
            var status = await storage.AppendResumableChunkAsync(sessionId, offset, context.Request.Body, cancellationToken);
            return Results.Ok(status);
        }
        catch (FileNotFoundException ex)
        {
            return Results.NotFound(new ApiError(ex.Message, "session_not_found"));
        }
        catch (InvalidDataException ex)
        {
            return Results.BadRequest(new ApiError(ex.Message, "invalid_chunk"));
        }
    }

    private static async Task<IResult> CompleteResumableUpload(
        int bookingId,
        string sessionId,
        PhotoUploadComplete input,
        System.Security.Claims.ClaimsPrincipal principal,
        WedphoDbContext db,
        IPhotoStorage storage,
        CancellationToken cancellationToken)
    {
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
            var objectKey = await storage.CompleteResumableAsync(sessionId, cancellationToken);
            var photo = new Photo
            {
                BookingId = bookingId,
                ObjectKey = objectKey,
                FileName = Path.GetFileName(input.FileName),
                ContentType = input.ContentType,
                SizeBytes = input.SizeBytes,
                UploadDate = DateTime.UtcNow
            };
            db.Photos.Add(photo);
            await db.SaveChangesAsync(cancellationToken);
            return Results.Created($"/api/bookings/{bookingId}/photos", new PhotoDto(
                photo.Id,
                photo.BookingId,
                photo.FileName,
                photo.ContentType,
                photo.SizeBytes,
                photo.UploadDate,
                null));
        }
        catch (FileNotFoundException ex)
        {
            return Results.NotFound(new ApiError(ex.Message, "session_not_found"));
        }
        catch (InvalidDataException ex)
        {
            return Results.BadRequest(new ApiError(ex.Message, "incomplete_upload"));
        }
    }

    private static async Task<IResult> RequestDownload(
        int photoId,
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
        var role = principal.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
        var photo = await db.Photos.AsNoTracking()
            .Include(item => item.Booking)
            .ThenInclude(booking => booking.Photographer)
            .SingleOrDefaultAsync(item => item.Id == photoId, cancellationToken);
        if (photo is null
            || !await BookingEndpoints.CanAccessDeliveredPhotos(photo.Booking, userId.Value, role, db, cancellationToken)
            || photo.Booking.Status is not ("Confirmed" or "Completed"))
        {
            return Results.NotFound(new ApiError("Photo not found.", "not_found"));
        }

        var isAssignedPhotographer = role == "Photographer" && photo.Booking.Photographer.UserId == userId.Value;
        if (!photo.Booking.PhotosDelivered && !isAssignedPhotographer)
        {
            return Results.NotFound(new ApiError("Photo not found.", "not_found"));
        }

        var url = await storage.CreateDownloadUrlAsync(photo.ObjectKey, context, cancellationToken, inlinePreview: false, contentType: photo.ContentType);
        if (url is null)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
        return Results.Ok(new DownloadTicket(url, DateTime.UtcNow.AddMinutes(10)));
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
