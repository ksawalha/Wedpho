using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;

namespace Wedpho.Api.Domain;

public sealed class AppUser : IdentityUser<int>
{
    [MaxLength(120)]
    public string FullName { get; set; } = "";

    [MaxLength(160)]
    public string? CoupleNames { get; set; }

    [MaxLength(24)]
    public string Role { get; set; } = "Couple";

    public bool ConsentGiven { get; set; }
    public DateTime? ConsentUpdatedAt { get; set; }
    public bool ShareWithThirdParties { get; set; }
    public bool IsBlocked { get; set; }

    [MaxLength(1000)]
    public string? BlockReason { get; set; }

    public Photographer? Photographer { get; set; }
}

public sealed class Photographer
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [MaxLength(120)]
    public string StudioName { get; set; } = "";

    [MaxLength(3000)]
    public string Bio { get; set; } = "";

    public int YearsExperience { get; set; }
    public List<string> AreasCovered { get; set; } = [];
    public List<string> Services { get; set; } = [];
    public List<string> ShootingStyles { get; set; } = [];

    [MaxLength(32)]
    public string ApprovalStatus { get; set; } = "Pending";

    [MaxLength(1000)]
    public string? RejectionReason { get; set; }

    [MaxLength(300)]
    public string? ContactDetails { get; set; }

    public List<string> ExistingWorkLinks { get; set; } = [];
    public AppUser User { get; set; } = null!;
    public List<PortfolioPhoto> PortfolioPhotos { get; set; } = [];
    public List<UnavailableDate> UnavailableDates { get; set; } = [];
    public List<Package> Packages { get; set; } = [];
    public List<PrintSize> PrintSizes { get; set; } = [];
}

public sealed class PortfolioPhoto
{
    public int Id { get; set; }
    public int PhotographerId { get; set; }

    [MaxLength(1024)]
    public string ObjectKey { get; set; } = "";

    [MaxLength(255)]
    public string FileName { get; set; } = "";

    [MaxLength(100)]
    public string Album { get; set; } = "Weddings";

    public int SortOrder { get; set; }
    public DateTime UploadDate { get; set; } = DateTime.UtcNow;
    public Photographer Photographer { get; set; } = null!;
}

public sealed class UnavailableDate
{
    public int Id { get; set; }
    public int PhotographerId { get; set; }
    public DateTime Date { get; set; }

    [MaxLength(500)]
    public string? Reason { get; set; }

    public Photographer Photographer { get; set; } = null!;
}

public sealed class Package
{
    public int Id { get; set; }
    public int PhotographerId { get; set; }

    [MaxLength(100)]
    public string Name { get; set; } = "";

    [MaxLength(1000)]
    public string Description { get; set; } = "";

    public List<string> Inclusions { get; set; } = [];
    public decimal PriceJod { get; set; }

    [MaxLength(16)]
    public string PriceType { get; set; } = "Fixed";

    public bool IsActive { get; set; } = true;
    public Photographer Photographer { get; set; } = null!;
}

public sealed class PrintSize
{
    public int Id { get; set; }
    public int PhotographerId { get; set; }

    [MaxLength(64)]
    public string Label { get; set; } = "";

    public Photographer Photographer { get; set; } = null!;
}

public sealed class Booking
{
    public int Id { get; set; }
    public int CoupleUserId { get; set; }
    public int PhotographerId { get; set; }
    public int? PackageId { get; set; }

    [MaxLength(16)]
    public string RequestType { get; set; } = "Package";

    public DateTime EventDate { get; set; }

    [MaxLength(5)]
    public string? EventTime { get; set; }

    public List<string> Locations { get; set; } = [];
    public bool ReceptionIncluded { get; set; }
    public List<string> Services { get; set; } = [];
    public decimal EstimatedHours { get; set; }

    [MaxLength(2000)]
    public string? Notes { get; set; }

    public DateTime RequestTime { get; set; } = DateTime.UtcNow;
    public DateTime? ResponseTime { get; set; }
    public bool ReminderSent { get; set; }
    public bool SecondBookingConfirmed { get; set; }
    public bool QuoteAccepted { get; set; }

    [MaxLength(500)]
    public string? CancelReason { get; set; }

    [MaxLength(16)]
    public string Status { get; set; } = "Pending";

    public bool PhotosDelivered { get; set; }
    public AppUser Couple { get; set; } = null!;
    public Photographer Photographer { get; set; } = null!;
    public Package? Package { get; set; }
    public Quote? Quote { get; set; }
    public List<Photo> Photos { get; set; } = [];
    public Review? Review { get; set; }
    public List<PrintOrder> PrintOrders { get; set; } = [];
}

public sealed class Quote
{
    public int Id { get; set; }
    public int BookingId { get; set; }
    public decimal QuotePriceJod { get; set; }

    [MaxLength(2000)]
    public string Conditions { get; set; } = "";

    public DateTime QuoteDate { get; set; } = DateTime.UtcNow;
    public Booking Booking { get; set; } = null!;
}

public sealed class Photo
{
    public int Id { get; set; }
    public int BookingId { get; set; }

    [MaxLength(1024)]
    public string ObjectKey { get; set; } = "";

    [MaxLength(255)]
    public string FileName { get; set; } = "";

    [MaxLength(128)]
    public string ContentType { get; set; } = "image/jpeg";

    public long SizeBytes { get; set; }
    public DateTime UploadDate { get; set; } = DateTime.UtcNow;
    public Booking Booking { get; set; } = null!;
}

public sealed class Review
{
    public int Id { get; set; }
    public int BookingId { get; set; }
    public int Rating { get; set; }

    [MaxLength(3000)]
    public string Comment { get; set; } = "";

    public DateTime ReviewDate { get; set; } = DateTime.UtcNow;

    [MaxLength(2000)]
    public string? Reply { get; set; }

    public bool IsReported { get; set; }
    public bool IsHidden { get; set; }
    public DateTime? RepliedAt { get; set; }
    public Booking Booking { get; set; } = null!;
}

public sealed class PrintOrder
{
    public int Id { get; set; }
    public int BookingId { get; set; }

    [MaxLength(24)]
    public string Status { get; set; } = "Requested";

    public DateTime OrderDate { get; set; } = DateTime.UtcNow;
    public Booking Booking { get; set; } = null!;
    public List<PrintOrderItem> Items { get; set; } = [];
}

public sealed class PrintOrderItem
{
    public int Id { get; set; }
    public int PrintOrderId { get; set; }
    public int PhotoId { get; set; }
    public int PrintSizeId { get; set; }
    public int Quantity { get; set; }
    public PrintOrder PrintOrder { get; set; } = null!;
    public Photo Photo { get; set; } = null!;
    public PrintSize PrintSize { get; set; } = null!;
}

public sealed class AuditLog
{
    public int Id { get; set; }
    public int AdminUserId { get; set; }

    [MaxLength(100)]
    public string Action { get; set; } = "";

    [MaxLength(255)]
    public string Target { get; set; } = "";

    public DateTime ActionTime { get; set; } = DateTime.UtcNow;
    public AppUser AdminUser { get; set; } = null!;
}

public sealed class Notification
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [MaxLength(160)]
    public string Title { get; set; } = "";

    [MaxLength(1000)]
    public string Message { get; set; } = "";

    [MaxLength(500)]
    public string? Link { get; set; }

    public bool IsRead { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public AppUser User { get; set; } = null!;
}

public sealed class EmailOutbox
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [MaxLength(320)]
    public string Recipient { get; set; } = "";

    [MaxLength(200)]
    public string Subject { get; set; } = "";

    public string HtmlBody { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? SentAt { get; set; }
    public int Attempts { get; set; }

    [MaxLength(1000)]
    public string? LastError { get; set; }
}

public static class JsonValueConverters
{
    public static string SerializeList(List<string> values) =>
        JsonSerializer.Serialize(values);

    public static List<string> DeserializeList(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return [];
        }

        try
        {
            return JsonSerializer.Deserialize<List<string>>(value) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }
}
