using Wedpho.Api.Domain;

namespace Wedpho.Api.Endpoints;

public sealed record ApiError(string Error, string? Code = null);
public sealed record AuthMessage(string Message);

public sealed record RegisterInput(
    string FullName,
    string Email,
    string Password,
    string Role,
    string? Phone,
    string? CoupleNames,
    bool ConsentGiven,
    bool ShareWithThirdParties);

public sealed record LoginInput(string Email, string Password);
public sealed record EmailInput(string Email);
public sealed record EmailVerificationInput(string Email, string Code);
public sealed record PasswordResetInput(string Email, string Code, string NewPassword);

public sealed record AccountDto(
    int Id,
    string ClerkUserId,
    string FullName,
    string Email,
    string? Phone,
    string Role,
    string? CoupleNames,
    bool ConsentGiven,
    bool ShareWithThirdParties,
    bool IsBlocked);

public sealed record AccountUpdateInput(
    string? FullName,
    string? Phone,
    string? CoupleNames,
    bool? ConsentGiven,
    bool? ShareWithThirdParties);

public sealed record AccountDeleteConfirmation(bool Confirm);

public sealed record PhotographerCardDto(
    int Id,
    string StudioName,
    string Bio,
    int YearsExperience,
    IReadOnlyList<string> AreasCovered,
    IReadOnlyList<string> Services,
    IReadOnlyList<string> ShootingStyles,
    double AverageRating,
    int ReviewCount,
    double? ResponseHours,
    decimal? StartingPrice,
    string? CoverPhotoUrl,
    bool Verified);

public sealed record PhotographerProfileDto(
    int Id,
    string StudioName,
    string Bio,
    int YearsExperience,
    IReadOnlyList<string> AreasCovered,
    IReadOnlyList<string> Services,
    IReadOnlyList<string> ShootingStyles,
    double AverageRating,
    int ReviewCount,
    double? ResponseHours,
    decimal? StartingPrice,
    string? CoverPhotoUrl,
    bool Verified,
    int UserId,
    string? ContactDetails,
    string ApprovalStatus,
    string? RejectionReason,
    IReadOnlyList<string> ExistingWorkLinks,
    IReadOnlyList<PortfolioPhotoDto> PortfolioPhotos,
    IReadOnlyList<PackageDto> Packages,
    IReadOnlyList<PrintSizeDto> PrintSizes);

public sealed record PhotographerProfileInput(
    string StudioName,
    string Bio,
    int YearsExperience,
    IReadOnlyList<string> AreasCovered,
    IReadOnlyList<string> Services,
    IReadOnlyList<string> ShootingStyles,
    string? ContactDetails,
    IReadOnlyList<string>? ExistingWorkLinks);

public sealed record PortfolioPhotoDto(
    int Id,
    string ObjectKey,
    string? PreviewUrl,
    string Album,
    int SortOrder,
    string FileName = "");

public sealed record PortfolioPhotoCreateInput(
    string ObjectKey,
    string FileName,
    string Album,
    int SortOrder);

public sealed record PortfolioPhotoUpdateInput(
    string? Album,
    int? SortOrder);

public sealed record PortfolioReorderInput(IReadOnlyList<int> PhotoIds);

public sealed record PackageDto(
    int Id,
    string Name,
    string Description,
    IReadOnlyList<string> Inclusions,
    decimal PriceJod,
    string PriceType);

public sealed record PackageInput(
    string Name,
    string Description,
    IReadOnlyList<string> Inclusions,
    decimal PriceJod,
    string PriceType);

public sealed record PrintSizeDto(int Id, string Label);
public sealed record PrintSizeInput(string Label);
public sealed record AvailabilityDayDto(int? Id, DateOnly Date, bool Available, string? Reason);
public sealed record UnavailableDateInput(DateOnly Date, string? Reason);

public sealed record BookingInput(
    int PhotographerId,
    int? PackageId,
    string RequestType,
    DateOnly EventDate,
    IReadOnlyList<string> Locations,
    string? EventTime = null,
    bool ReceptionIncluded = false,
    IReadOnlyList<string>? Services = null,
    decimal EstimatedHours = 0,
    string? Notes = null);

public sealed record BookingDetailsUpdateInput(
    DateOnly EventDate,
    string? EventTime,
    IReadOnlyList<string> Locations,
    string? Notes);

public sealed record BookingActionInput(
    string Action,
    decimal? QuotePriceJod,
    string? QuoteConditions,
    string? CancelReason,
    bool? ConfirmSecondBooking,
    bool? ConfirmCancellation);

public sealed record BookingDto(
    int Id,
    int CoupleUserId,
    int PhotographerId,
    string PhotographerName,
    string CoupleNames,
    string? CoupleEmail,
    string? CouplePhone,
    int? PackageId,
    string? PackageName,
    string RequestType,
    DateOnly EventDate,
    string? EventTime,
    IReadOnlyList<string> Locations,
    bool ReceptionIncluded,
    IReadOnlyList<string> Services,
    decimal EstimatedHours,
    string? Notes,
    DateTime RequestTime,
    DateTime? ResponseTime,
    bool ReminderSent,
    bool SecondBookingConfirmed,
    string? CancelReason,
    string Status,
    decimal? QuotePriceJod,
    string? QuoteConditions,
    bool PhotosDelivered,
    bool QuoteAccepted = false,
    bool HasReview = false);

public sealed record PhotoDto(
    int Id,
    int BookingId,
    string FileName,
    string ContentType,
    long SizeBytes,
    DateTime UploadedAt,
    string? DownloadUrl);

public sealed record PhotoUploadInput(string FileName, string ContentType, long SizeBytes);
public sealed record PhotoUploadTicket(string UploadUrl, string ObjectKey, DateTime ExpiresAt);
public sealed record PhotoUploadComplete(string FileName, string ContentType, long SizeBytes, string ObjectKey);
public sealed record DownloadTicket(string DownloadUrl, DateTime ExpiresAt);

public sealed record ReviewDto(
    int Id,
    int BookingId,
    int PhotographerId,
    string CoupleName,
    int Rating,
    string Comment,
    DateTime ReviewDate,
    string? Reply,
    bool VerifiedBooking,
    bool Reported);

public sealed record ReviewInput(int BookingId, int Rating, string Comment);
public sealed record ReviewActionInput(string Action, string? Text);
public sealed record PrintOrderItemInput(int PhotoId, int PrintSizeId, int Quantity);
public sealed record PrintOrderInput(int BookingId, IReadOnlyList<PrintOrderItemInput> Items);
public sealed record PrintOrderUpdateInput(string Status);

public sealed record PrintOrderItemDto(
    int Id,
    int PhotoId,
    string FileName,
    int PrintSizeId,
    string PrintSizeLabel,
    int Quantity);

public sealed record PrintOrderDto(
    int Id,
    int BookingId,
    string Status,
    DateTime OrderDate,
    IReadOnlyList<PrintOrderItemDto> Items);

public sealed record NotificationDto(
    int Id,
    string Title,
    string Message,
    DateTime CreatedAt,
    bool Read,
    string? Link = null);

public sealed record DashboardDto(
    string Role,
    int PendingBookings,
    int ConfirmedBookings,
    int CompletedBookings,
    IReadOnlyList<NotificationDto> Notifications,
    IReadOnlyList<BookingDto> Bookings);

public sealed record AdminDashboardDto(
    int Photographers,
    int PendingPhotographers,
    int Requests,
    int ConfirmedBookings,
    int CompletedBookings,
    int ReportedReviews,
    int Couples = 0,
    int BlockedUsers = 0);

public sealed record PhotographerDecisionInput(string Decision, string? Reason);
public sealed record UserBlockInput(string Reason, bool Confirm);
public sealed record AuditEntryDto(int Id, string AdminName, string Action, string Target, DateTime ActionTime);

public sealed record AdminUserDto(
    int Id,
    string FullName,
    string Email,
    string? Phone,
    string Role,
    bool EmailConfirmed,
    bool IsBlocked,
    string? BlockReason,
    bool ConsentGiven,
    string? PhotographerApprovalStatus);

public sealed record BreachAffectedUserDto(
    int Id,
    string FullName,
    string Email,
    string? Phone,
    string Role,
    bool ConsentGiven);

public sealed record BreachNotifyInput(
    string IncidentSummary,
    string RecommendedAction,
    IReadOnlyList<int>? UserIds,
    bool Confirm);

public sealed record BreachNotifyResultDto(
    int NotifiedCount,
    DateTime RecordedAt,
    string Message);

public static class DtoMapper
{
    public static AccountDto Account(AppUser user) =>
        new(
            user.Id,
            user.Id.ToString(System.Globalization.CultureInfo.InvariantCulture),
            user.FullName,
            user.Email ?? "",
            user.PhoneNumber,
            user.Role,
            user.CoupleNames,
            user.ConsentGiven,
            user.ShareWithThirdParties,
            user.IsBlocked);

    public static PackageDto Package(Package package) =>
        new(package.Id, package.Name, package.Description, package.Inclusions, package.PriceJod, package.PriceType);

    public static ReviewDto Review(Review review) =>
        new(
            review.Id,
            review.BookingId,
            review.Booking.PhotographerId,
            review.Booking.Couple.CoupleNames ?? review.Booking.Couple.FullName,
            review.Rating,
            review.Comment,
            review.ReviewDate,
            review.Reply,
            review.Booking.Status == "Completed",
            review.IsReported);

    public static BookingDto Booking(Booking booking) =>
        new(
            booking.Id,
            booking.CoupleUserId,
            booking.PhotographerId,
            booking.Photographer.StudioName,
            booking.Couple.CoupleNames ?? booking.Couple.FullName,
            booking.Couple.Email,
            booking.Couple.PhoneNumber,
            booking.PackageId,
            booking.Package?.Name,
            booking.RequestType,
            DateOnly.FromDateTime(booking.EventDate),
            booking.EventTime,
            booking.Locations,
            booking.ReceptionIncluded,
            booking.Services,
            booking.EstimatedHours,
            booking.Notes,
            booking.RequestTime,
            booking.ResponseTime,
            booking.ReminderSent,
            booking.SecondBookingConfirmed,
            booking.CancelReason,
            booking.Status,
            booking.Quote?.QuotePriceJod,
            booking.Quote?.Conditions,
            booking.PhotosDelivered,
            booking.QuoteAccepted,
            booking.Review is not null);

    public static PrintOrderDto PrintOrder(PrintOrder order) =>
        new(
            order.Id,
            order.BookingId,
            order.Status,
            order.OrderDate,
            order.Items.Select(item => new PrintOrderItemDto(
                item.Id,
                item.PhotoId,
                item.Photo.FileName,
                item.PrintSizeId,
                item.PrintSize.Label,
                item.Quantity)).ToArray());
}

public static class EndpointAccess
{
    public static int? UserId(System.Security.Claims.ClaimsPrincipal principal)
    {
        var raw = principal.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        return int.TryParse(raw, out var id) ? id : null;
    }

    public static bool IsCancellationReason(string? value) =>
        value is "Schedule changed" or "Event postponed" or "Event cancelled"
            or "Budget changed" or "Photographer unavailable" or "Personal reason" or "Other";
}
