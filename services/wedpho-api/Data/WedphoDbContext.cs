using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using Wedpho.Api.Domain;

namespace Wedpho.Api.Data;

public sealed class WedphoDbContext
    : IdentityDbContext<AppUser, IdentityRole<int>, int>
{
    public WedphoDbContext(DbContextOptions<WedphoDbContext> options)
        : base(options) { }

    public DbSet<Photographer> Photographers => Set<Photographer>();
    public DbSet<PortfolioPhoto> PortfolioPhotos => Set<PortfolioPhoto>();
    public DbSet<UnavailableDate> UnavailableDates => Set<UnavailableDate>();
    public DbSet<Package> Packages => Set<Package>();
    public DbSet<PrintSize> PrintSizes => Set<PrintSize>();
    public DbSet<Booking> Bookings => Set<Booking>();
    public DbSet<Quote> Quotes => Set<Quote>();
    public DbSet<Photo> Photos => Set<Photo>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<PrintOrder> PrintOrders => Set<PrintOrder>();
    public DbSet<PrintOrderItem> PrintOrderItems => Set<PrintOrderItem>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<EmailOutbox> EmailOutbox => Set<EmailOutbox>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<AppUser>().ToTable("Users");
        builder.Entity<IdentityRole<int>>().ToTable("Roles");
        builder.Entity<IdentityUserRole<int>>().ToTable("UserRoles");
        builder.Entity<IdentityUserClaim<int>>().ToTable("UserClaims");
        builder.Entity<IdentityUserLogin<int>>().ToTable("UserLogins");
        builder.Entity<IdentityRoleClaim<int>>().ToTable("RoleClaims");
        builder.Entity<IdentityUserToken<int>>().ToTable("UserTokens");

        var isMySql = Database.IsMySql();
        var isPostgreSql = Database.IsNpgsql();
        var dateOnlyConverter = new ValueConverter<DateTime, DateOnly>(
            value => DateOnly.FromDateTime(value),
            value => value.ToDateTime(TimeOnly.MinValue));
        var listConverter = new ValueConverter<List<string>, string>(
            values => JsonValueConverters.SerializeList(values),
            value => JsonValueConverters.DeserializeList(value));
        var listComparer = new ValueComparer<List<string>>(
            (left, right) => ReferenceEquals(left, right) || (left != null && right != null && left.SequenceEqual(right)),
            list => list.Aggregate(0, (hash, item) => HashCode.Combine(hash, item.GetHashCode())),
            list => list.ToList());

        builder.Entity<Photographer>(entity =>
        {
            entity.HasIndex(x => x.UserId).IsUnique();
            var areas = entity.Property(x => x.AreasCovered).HasConversion(listConverter);
            areas.Metadata.SetValueComparer(listComparer);
            var services = entity.Property(x => x.Services).HasConversion(listConverter);
            services.Metadata.SetValueComparer(listComparer);
            var styles = entity.Property(x => x.ShootingStyles).HasConversion(listConverter);
            styles.Metadata.SetValueComparer(listComparer);
            var links = entity.Property(x => x.ExistingWorkLinks).HasConversion(listConverter);
            links.Metadata.SetValueComparer(listComparer);

            if (isMySql)
            {
                areas.HasColumnType("json");
                services.HasColumnType("json");
                styles.HasColumnType("json");
                links.HasColumnType("json");
            }

            entity.HasOne(x => x.User).WithOne(x => x.Photographer)
                .HasForeignKey<Photographer>(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<UnavailableDate>(entity =>
        {
            entity.HasIndex(x => new { x.PhotographerId, x.Date }).IsUnique();
            if (isPostgreSql)
            {
                entity.Property(x => x.Date)
                    .HasConversion(dateOnlyConverter)
                    .HasColumnType("date");
            }
        });

        builder.Entity<Package>(entity =>
        {
            var inclusions = entity.Property(x => x.Inclusions).HasConversion(listConverter);
            inclusions.Metadata.SetValueComparer(listComparer);
            if (isMySql)
            {
                inclusions.HasColumnType("json");
            }
            entity.Property(x => x.PriceJod).HasPrecision(12, 3);
        });

        builder.Entity<Booking>(entity =>
        {
            entity.Property(x => x.EventTime).HasMaxLength(5);
            var locations = entity.Property(x => x.Locations).HasConversion(listConverter);
            locations.Metadata.SetValueComparer(listComparer);
            var services = entity.Property(x => x.Services).HasConversion(listConverter);
            services.Metadata.SetValueComparer(listComparer);
            if (isMySql)
            {
                locations.HasColumnType("json");
                services.HasColumnType("json");
                entity.Property(x => x.EventDate).HasColumnType("date");
            }
            else if (isPostgreSql)
            {
                entity.Property(x => x.EventDate)
                    .HasConversion(dateOnlyConverter)
                    .HasColumnType("date");
            }
            entity.Property(x => x.EstimatedHours).HasPrecision(5, 2);
            entity.HasIndex(x => new { x.PhotographerId, x.EventDate, x.Status });
            entity.HasOne(x => x.Couple).WithMany()
                .HasForeignKey(x => x.CoupleUserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.Photographer).WithMany()
                .HasForeignKey(x => x.PhotographerId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.Package).WithMany()
                .HasForeignKey(x => x.PackageId).OnDelete(DeleteBehavior.SetNull);
        });

        builder.Entity<Quote>()
            .HasIndex(x => x.BookingId).IsUnique();
        builder.Entity<Quote>().Property(x => x.QuotePriceJod).HasPrecision(12, 3);
        builder.Entity<Quote>()
            .HasOne(x => x.Booking).WithOne(x => x.Quote)
            .HasForeignKey<Quote>(x => x.BookingId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Entity<Photo>().HasIndex(x => new { x.BookingId, x.ObjectKey }).IsUnique();
        if (isMySql)
        {
            builder.Entity<Photo>().Property(x => x.SizeBytes).HasColumnType("bigint");
            builder.Entity<EmailOutbox>().Property(x => x.HtmlBody).HasColumnType("longtext");
        }

        builder.Entity<Review>()
            .HasIndex(x => x.BookingId).IsUnique();
        builder.Entity<Review>()
            .HasOne(x => x.Booking).WithOne(x => x.Review)
            .HasForeignKey<Review>(x => x.BookingId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Entity<PrintOrderItem>()
            .HasOne(x => x.PrintOrder).WithMany(x => x.Items)
            .HasForeignKey(x => x.PrintOrderId).OnDelete(DeleteBehavior.Cascade);
        builder.Entity<PrintOrderItem>()
            .HasOne(x => x.Photo).WithMany()
            .HasForeignKey(x => x.PhotoId).OnDelete(DeleteBehavior.Restrict);
        builder.Entity<PrintOrderItem>()
            .HasOne(x => x.PrintSize).WithMany()
            .HasForeignKey(x => x.PrintSizeId).OnDelete(DeleteBehavior.Restrict);

        builder.Entity<AuditLog>()
            .HasOne(x => x.AdminUser).WithMany()
            .HasForeignKey(x => x.AdminUserId).OnDelete(DeleteBehavior.Restrict);
        builder.Entity<Notification>()
            .HasOne(x => x.User).WithMany()
            .HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.Entity<EmailOutbox>().HasIndex(x => new { x.SentAt, x.CreatedAt });
    }
}
            