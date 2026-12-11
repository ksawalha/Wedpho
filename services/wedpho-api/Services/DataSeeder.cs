using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;

namespace Wedpho.Api.Services;

public static class DataSeeder
{
    public static async Task EnsureRolesAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<int>>>();
        await EnsureRolesAsync(roles);
    }

    public static async Task SeedAsync(IServiceProvider services, ILogger logger)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<WedphoDbContext>();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
        var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<int>>>();
        var storage = scope.ServiceProvider.GetRequiredService<IPhotoStorage>();

        await EnsureRolesAsync(roles);

        if (await db.Users.AnyAsync())
        {
            return;
        }

        var admin = await CreateUserAsync(users, "Karam Sawalha", "admin@wedpho.jo", "WedphoAdmin123!", "Admin", "+962790000001");
        var couple1 = await CreateUserAsync(users, "Rami Al-Fayez", "couple@wedpho.jo", "WedphoCouple123!", "Couple", "+962791112233", "Rami & Salma");
        var couple2 = await CreateUserAsync(users, "Omar Haddad", "omar.layla@wedpho.jo", "WedphoCouple123!", "Couple", "+962792223344", "Omar & Layla");

        var studioDefs = new[]
        {
            new
            {
                Name = "Lina Al-Masri",
                Email = "lina@wedpho.jo",
                Studio = "Lina Al-Masri Studio",
                Bio = "Editorial and documentary wedding photography across Amman. Capturing Katb Al-Kitab mornings in Jabal Amman and candlelit receptions in Abdoun with natural warmth.",
                Years = 9,
                Areas = new List<string> { "Abdoun", "Jabal Amman", "Dabouq" },
                Services = new List<string> { "Photography", "Videography" },
                Styles = new List<string> { "Editorial", "Documentary" },
                Contact = "+962 79 555 0101 · Abdoun, Amman",
                Status = "Approved",
                Links = new List<string> { "https://instagram.com/linaalmasri.jo" },
                Packages = new[]
                {
                    ("Katb Al-Kitab Intimate", "Ceremony & family portraits (3 hours)", new List<string> { "200+ edited high-res photos", "Private online gallery", "Print-ready originals" }, 450m, "Fixed"),
                    ("Full Amman Wedding Day", "Preparation, Zaffa, and evening reception", new List<string> { "650+ edited high-res photos", "2 photographers", "Highlight reel", "10x15 cm preview box" }, 1150m, "Fixed"),
                },
                Albums = new[] { ("Ceremony", "#d7c3ae", "#364138"), ("Reception", "#cbb39b", "#2a352d"), ("Portraits", "#dfd0be", "#4d594f") }
            },
            new
            {
                Name = "Tariq Haddad",
                Email = "tariq@wedpho.jo",
                Studio = "Tariq Haddad Visuals",
                Bio = "Classic and fine-art wedding storytelling in Jordan since 2016. Known for calm direction, timeless black-and-white frames, and meticulous print preparation.",
                Years = 10,
                Areas = new List<string> { "Dabouq", "Khalda", "Sweifieh" },
                Services = new List<string> { "Photography", "Cinematic filming" },
                Styles = new List<string> { "Fine art", "Classic" },
                Contact = "+962 79 555 0202 · Dabouq, Amman",
                Status = "Approved",
                Links = new List<string> { "https://instagram.com/tariqhaddad.visuals" },
                Packages = new[]
                {
                    ("Hourly Coverage", "Flexible hourly coverage for small gatherings", new List<string> { "60+ photos per hour", "Online private delivery", "Color & B&W edits" }, 140m, "Hourly"),
                    ("Royal Heritage Collection", "Full-day photography + cinematic 4K film", new List<string> { "800+ high-res photos", "8-minute cinematic film", "2 lead creatives", "Organized print prep" }, 1650m, "Fixed"),
                },
                Albums = new[] { ("Fine Art", "#d4c8bc", "#2e3932"), ("Zaffa", "#c5b29e", "#3b463e"), ("Details", "#e3d6c8", "#504136") }
            },
            new
            {
                Name = "Noor Al-Qudah",
                Email = "noor@wedpho.jo",
                Studio = "Noor & Cedar Photography",
                Bio = "Warm, unhurried documentary coverage for couples who want real laughter, quiet glances, and zero awkward posing — from Dead Sea sunsets to Amman garden venues.",
                Years = 6,
                Areas = new List<string> { "Jabal Al-Weibdeh", "Abdoun", "Dead Sea" },
                Services = new List<string> { "Photography" },
                Styles = new List<string> { "Documentary", "Fine art" },
                Contact = "+962 79 555 0303 · Weibdeh, Amman",
                Status = "Approved",
                Links = new List<string> { "https://instagram.com/noorandcedar" },
                Packages = new[]
                {
                    ("Weibdeh Morning Session", "2-hour engagement or Katb Al-Kitab session", new List<string> { "140+ edited photos", "Private gallery", "Original-quality downloads" }, 320m, "Fixed"),
                    ("Full Day Documentary", "Up to 10 hours unobtrusive wedding coverage", new List<string> { "600+ edited photos", "Same-week sneak peek", "Print-shop ready files" }, 920m, "Fixed"),
                },
                Albums = new[] { ("Golden Hour", "#dfc7ae", "#364138"), ("Candid Moments", "#ccb7a1", "#46392f") }
            },
            new
            {
                Name = "Zayd Al-Khatib",
                Email = "zayd@wedpho.jo",
                Studio = "Zayd Al-Khatib Films",
                Bio = "Cinematic filming, drone venue sweeps, and editorial photography crafted for grand hotel ballrooms and outdoor estate weddings across Jordan.",
                Years = 8,
                Areas = new List<string> { "Mecca Street", "Abdali", "Al-Jubaiha" },
                Services = new List<string> { "Photography", "Videography", "Cinematic filming" },
                Styles = new List<string> { "Editorial", "Classic" },
                Contact = "+962 79 555 0404 · Abdali, Amman",
                Status = "Approved",
                Links = new List<string> { "https://instagram.com/zaydfilms.jo" },
                Packages = new[]
                {
                    ("Cinema + Stills Duo", "Complete photo & video team for 8 hours", new List<string> { "500+ edited photos", "5-minute highlight film", "Full ceremony audio" }, 1300m, "Fixed"),
                    ("Reception Only", "Evening reception coverage (5 hours)", new List<string> { "350+ photos", "Teaser reel in 72h" }, 680m, "Fixed"),
                },
                Albums = new[] { ("Cinema Stills", "#c8b9a6", "#2c362f"), ("Ballroom", "#d9cbb8", "#413730") }
            },
            new
            {
                Name = "Maya Touqan",
                Email = "maya.pending@wedpho.jo",
                Studio = "Maya Touqan Atelier",
                Bio = "New boutique film and digital wedding studio in Shmeisani applying for Wedpho verification.",
                Years = 4,
                Areas = new List<string> { "Shmeisani", "Abdoun" },
                Services = new List<string> { "Photography", "Videography" },
                Styles = new List<string> { "Fine art" },
                Contact = "+962 79 555 0505 · Shmeisani, Amman",
                Status = "Pending",
                Links = new List<string> { "https://instagram.com/mayatouqan.atelier" },
                Packages = new[]
                {
                    ("Atelier Essential", "6-hour coverage with film & digital blend", new List<string> { "350+ edited photos", "1 roll 35mm film" }, 750m, "Fixed"),
                },
                Albums = new[] { ("Sample Work", "#d8c5b2", "#364138") }
            }
        };

        var createdPhotographers = new List<Photographer>();
        var standardSizes = new[] { "10×15 cm", "13×18 cm", "15×21 cm", "20×30 cm", "30×45 cm", "50×70 cm" };

        foreach (var def in studioDefs)
        {
            var pUser = await CreateUserAsync(users, def.Name, def.Email, "WedphoPhoto123!", "Photographer", "+962795550000");
            var photographer = new Photographer
            {
                UserId = pUser.Id,
                StudioName = def.Studio,
                Bio = def.Bio,
                YearsExperience = def.Years,
                AreasCovered = def.Areas,
                Services = def.Services,
                ShootingStyles = def.Styles,
                ApprovalStatus = def.Status,
                ContactDetails = def.Contact,
                ExistingWorkLinks = def.Links,
                Packages = def.Packages.Select(pkg => new Package
                {
                    Name = pkg.Item1,
                    Description = pkg.Item2,
                    Inclusions = pkg.Item3,
                    PriceJod = pkg.Item4,
                    PriceType = pkg.Item5,
                    IsActive = true
                }).ToList(),
                PrintSizes = standardSizes.Select(label => new PrintSize { Label = label }).ToList()
            };
            db.Photographers.Add(photographer);
            await db.SaveChangesAsync();

            var sort = 1;
            foreach (var (album, bg, fg) in def.Albums)
            {
                var key = $"portfolio/{photographer.Id}/seed-{sort}.svg";
                var svg = CreateWeddingArtworkSvg(def.Studio, album, bg, fg);
                await storage.SaveDirectAsync(key, Encoding.UTF8.GetBytes(svg), CancellationToken.None);
                db.PortfolioPhotos.Add(new PortfolioPhoto
                {
                    PhotographerId = photographer.Id,
                    ObjectKey = key,
                    FileName = $"{album.ToLowerInvariant().Replace(' ', '-')}.svg",
                    Album = album,
                    SortOrder = sort++,
                    UploadDate = DateTime.UtcNow.AddDays(-10)
                });
            }

            db.UnavailableDates.Add(new UnavailableDate
            {
                PhotographerId = photographer.Id,
                Date = DateTime.UtcNow.Date.AddDays(14),
                Reason = "Family commitment"
            });

            createdPhotographers.Add(photographer);
        }

        // Completed booking with delivered photos, print order, and verified review
        var lina = createdPhotographers[0];
        var tariq = createdPhotographers[1];
        var completedBooking = new Booking
        {
            CoupleUserId = couple1.Id,
            PhotographerId = lina.Id,
            PackageId = lina.Packages[1].Id,
            RequestType = "Package",
            EventDate = DateTime.UtcNow.Date.AddDays(-12),
            Locations = ["Jabal Amman", "Four Seasons Hotel Amman"],
            ReceptionIncluded = true,
            Services = ["Photography", "Videography"],
            EstimatedHours = 9,
            Notes = "Outdoor Katb Al-Kitab at 4 PM followed by evening dinner reception.",
            RequestTime = DateTime.UtcNow.AddDays(-30),
            ResponseTime = DateTime.UtcNow.AddDays(-30).AddHours(1.5),
            ReminderSent = false,
            Status = "Completed",
            PhotosDelivered = true
        };
        db.Bookings.Add(completedBooking);
        await db.SaveChangesAsync();

        var deliveredKey1 = $"booking/{completedBooking.Id}/seed-ceremony-01.svg";
        var deliveredKey2 = $"booking/{completedBooking.Id}/seed-reception-02.svg";
        await storage.SaveDirectAsync(deliveredKey1, Encoding.UTF8.GetBytes(CreateWeddingArtworkSvg("Rami & Salma", "Ceremony Portrait", "#dfccb8", "#364138")), CancellationToken.None);
        await storage.SaveDirectAsync(deliveredKey2, Encoding.UTF8.GetBytes(CreateWeddingArtworkSvg("Rami & Salma", "Evening Zaffa", "#cbb49d", "#2c3830")), CancellationToken.None);

        var photo1 = new Photo
        {
            BookingId = completedBooking.Id,
            ObjectKey = deliveredKey1,
            FileName = "rami-salma-ceremony-01.svg",
            ContentType = "image/svg+xml",
            SizeBytes = 1024,
            UploadDate = DateTime.UtcNow.AddDays(-5)
        };
        var photo2 = new Photo
        {
            BookingId = completedBooking.Id,
            ObjectKey = deliveredKey2,
            FileName = "rami-salma-reception-02.svg",
            ContentType = "image/svg+xml",
            SizeBytes = 1024,
            UploadDate = DateTime.UtcNow.AddDays(-5)
        };
        db.Photos.AddRange(photo1, photo2);
        await db.SaveChangesAsync();

        db.Reviews.Add(new Review
        {
            BookingId = completedBooking.Id,
            Rating = 5,
            Comment = "Lina and her team were calm, punctual, and captured every emotion during our Katb Al-Kitab and reception. Delivering the full original gallery on Wedpho made sharing and printing effortless.",
            ReviewDate = DateTime.UtcNow.AddDays(-3),
            Reply = "Thank you Rami & Salma! Wishing you a lifetime of joy together."
        });

        db.PrintOrders.Add(new PrintOrder
        {
            BookingId = completedBooking.Id,
            Status = "Accepted",
            OrderDate = DateTime.UtcNow.AddDays(-2),
            Items =
            [
                new PrintOrderItem
                {
                    PhotoId = photo1.Id,
                    PrintSizeId = lina.PrintSizes[3].Id,
                    Quantity = 2
                },
                new PrintOrderItem
                {
                    PhotoId = photo2.Id,
                    PrintSizeId = lina.PrintSizes[1].Id,
                    Quantity = 4
                }
            ]
        });

        var completed2 = new Booking
        {
            CoupleUserId = couple2.Id,
            PhotographerId = tariq.Id,
            RequestType = "Custom",
            EventDate = DateTime.UtcNow.Date.AddDays(-20),
            Locations = ["Dabouq Villa", "St. Regis Amman"],
            ReceptionIncluded = true,
            Services = ["Photography", "Cinematic filming"],
            EstimatedHours = 10,
            RequestTime = DateTime.UtcNow.AddDays(-40),
            ResponseTime = DateTime.UtcNow.AddDays(-40).AddHours(2.2),
            Status = "Completed",
            PhotosDelivered = true,
            QuoteAccepted = true,
            Quote = new Quote
            {
                QuotePriceJod = 1480m,
                Conditions = "Includes 2 photographers, 1 cinematographer, and full-day coverage.",
                QuoteDate = DateTime.UtcNow.AddDays(-39)
            }
        };
        db.Bookings.Add(completed2);
        await db.SaveChangesAsync();

        db.Reviews.Add(new Review
        {
            BookingId = completed2.Id,
            Rating = 5,
            Comment = "Every frame feels like a museum print. Tariq guided our family portraits in Dabouq with zero stress.",
            ReviewDate = DateTime.UtcNow.AddDays(-8)
        });

        var upcomingConfirmed = new Booking
        {
            CoupleUserId = couple1.Id,
            PhotographerId = tariq.Id,
            PackageId = tariq.Packages[0].Id,
            RequestType = "Package",
            EventDate = DateTime.UtcNow.Date.AddDays(30),
            Locations = ["Jabal Amman"],
            ReceptionIncluded = false,
            Services = ["Photography"],
            EstimatedHours = 3,
            Notes = "Engagement portrait session before sunset.",
            RequestTime = DateTime.UtcNow.AddDays(-2),
            ResponseTime = DateTime.UtcNow.AddDays(-2).AddHours(1),
            Status = "Confirmed",
            PhotosDelivered = false
        };
        db.Bookings.Add(upcomingConfirmed);

        var pendingRequest = new Booking
        {
            CoupleUserId = couple2.Id,
            PhotographerId = lina.Id,
            RequestType = "Custom",
            EventDate = DateTime.UtcNow.Date.AddDays(45),
            Locations = ["Groom's home in Khalda", "Fairmont Amman"],
            ReceptionIncluded = true,
            Services = ["Photography", "Videography"],
            EstimatedHours = 8,
            Notes = "Looking for natural documentary coverage of preparation and evening celebration.",
            RequestTime = DateTime.UtcNow.AddHours(-3),
            Status = "Pending"
        };
        db.Bookings.Add(pendingRequest);

        await db.SaveChangesAsync();

        logger.LogInformation("Seeded Wedpho Amman initial data (admin@wedpho.jo / couple@wedpho.jo / lina@wedpho.jo).");
    }

    private static async Task EnsureRolesAsync(RoleManager<IdentityRole<int>> roles)
    {
        foreach (var role in new[] { "Couple", "Photographer", "Admin" })
        {
            if (!await roles.RoleExistsAsync(role))
            {
                var result = await roles.CreateAsync(new IdentityRole<int>(role));
                if (!result.Succeeded)
                {
                    throw new InvalidOperationException(
                        $"Failed to create the {role} role: {string.Join(", ", result.Errors.Select(error => error.Description))}");
                }
            }
        }
    }

    private static async Task<AppUser> CreateUserAsync(
        UserManager<AppUser> users,
        string fullName,
        string email,
        string password,
        string role,
        string phone,
        string? coupleNames = null)
    {
        var user = new AppUser
        {
            UserName = email,
            Email = email,
            EmailConfirmed = true,
            FullName = fullName,
            PhoneNumber = phone,
            CoupleNames = coupleNames,
            Role = role,
            ConsentGiven = true,
            ConsentUpdatedAt = DateTime.UtcNow,
            ShareWithThirdParties = false
        };
        var result = await users.CreateAsync(user, password);
        if (!result.Succeeded)
        {
            throw new InvalidOperationException($"Failed to seed {email}: {string.Join(", ", result.Errors.Select(e => e.Description))}");
        }
        await users.AddToRoleAsync(user, role);
        return user;
    }

    private static string CreateWeddingArtworkSvg(string title, string subtitle, string bg, string fg) =>
        $"""
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1125">
          <defs>
            <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="{bg}"/>
              <stop offset="100%" stop-color="#f7f2ea"/>
            </linearGradient>
          </defs>
          <rect width="900" height="1125" fill="url(#g)"/>
          <rect x="44" y="44" width="812" height="1037" rx="28" fill="none" stroke="{fg}" stroke-opacity="0.22" stroke-width="2"/>
          <circle cx="450" cy="430" r="145" fill="{fg}" fill-opacity="0.09"/>
          <circle cx="450" cy="430" r="92" fill="none" stroke="{fg}" stroke-opacity="0.35" stroke-width="2"/>
          <text x="450" y="685" text-anchor="middle" font-family="Georgia, serif" font-size="44" fill="{fg}">{System.Security.SecurityElement.Escape(title)}</text>
          <text x="450" y="740" text-anchor="middle" font-family="monospace" font-size="22" letter-spacing="4" fill="{fg}" fill-opacity="0.72">{System.Security.SecurityElement.Escape(subtitle.ToUpperInvariant())}</text>
          <text x="450" y="1010" text-anchor="middle" font-family="monospace" font-size="16" letter-spacing="3" fill="{fg}" fill-opacity="0.55">WEDPHO · AMMAN, JORDAN</text>
        </svg>
        """;
}
