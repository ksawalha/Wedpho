using System.Net;
using System.Net.Mail;
using Microsoft.EntityFrameworkCore;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;

namespace Wedpho.Api.Services;

public interface IEmailSender
{
    Task SendAsync(string to, string subject, string htmlBody, CancellationToken cancellationToken = default);
}

public sealed class SmtpEmailSender(IConfiguration configuration) : IEmailSender
{
    public async Task SendAsync(
        string to,
        string subject,
        string htmlBody,
        CancellationToken cancellationToken = default)
    {
        var host = configuration["SMTP_HOST"];
        var from = configuration["SMTP_FROM"];
        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(from))
        {
            throw new EmailConfigurationException(
                "Email delivery is not configured. Set SMTP_HOST and SMTP_FROM before sending account verification or notifications.");
        }

        var port = int.TryParse(configuration["SMTP_PORT"], out var configuredPort)
            ? configuredPort
            : 587;
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = !string.Equals(configuration["SMTP_USE_SSL"], "false", StringComparison.OrdinalIgnoreCase),
            DeliveryMethod = SmtpDeliveryMethod.Network,
            Timeout = 15000
        };

        var username = configuration["SMTP_USERNAME"];
        var password = configuration["SMTP_PASSWORD"];
        if (!string.IsNullOrWhiteSpace(username))
        {
            client.Credentials = new NetworkCredential(username, password);
        }

        using var message = new MailMessage(from, to, subject, htmlBody)
        {
            IsBodyHtml = true
        };
        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
    }
}

public sealed class EmailConfigurationException(string message) : Exception(message);

public sealed class AuditWriter(WedphoDbContext db)
{
    public async Task WriteAsync(int adminUserId, string action, string target, CancellationToken cancellationToken)
    {
        db.AuditLogs.Add(new AuditLog
        {
            AdminUserId = adminUserId,
            Action = action,
            Target = target,
            ActionTime = DateTime.UtcNow
        });
        await db.SaveChangesAsync(cancellationToken);
    }
}

public sealed class BackgroundNotificationWorker(
    IServiceScopeFactory scopeFactory,
    IEmailSender emailSender,
    ILogger<BackgroundNotificationWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await ProcessOutboxAsync(stoppingToken);
                await SendBookingRemindersAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception exception)
            {
                logger.LogError(exception, "Notification worker cycle failed");
            }

            await Task.Delay(TimeSpan.FromMinutes(1), stoppingToken);
        }
    }

    private async Task ProcessOutboxAsync(CancellationToken cancellationToken)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<WedphoDbContext>();
        var batch = await db.EmailOutbox
            .Where(item => item.SentAt == null && item.Attempts < 12)
            .OrderBy(item => item.CreatedAt)
            .Take(20)
            .ToListAsync(cancellationToken);

        foreach (var item in batch)
        {
            try
            {
                await emailSender.SendAsync(item.Recipient, item.Subject, item.HtmlBody, cancellationToken);
                item.SentAt = DateTime.UtcNow;
                item.LastError = null;
            }
            catch (EmailConfigurationException exception)
            {
                item.LastError = exception.Message;
                item.Attempts++;
                logger.LogWarning("Email outbox is waiting for SMTP configuration");
                break;
            }
            catch (Exception exception)
            {
                item.LastError = exception.Message[..Math.Min(exception.Message.Length, 1000)];
                item.Attempts++;
                logger.LogWarning(exception, "Email delivery attempt {Attempt} failed for outbox item {OutboxId}", item.Attempts, item.Id);
            }
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task SendBookingRemindersAsync(CancellationToken cancellationToken)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<WedphoDbContext>();
        var now = DateTime.UtcNow;
        var expiredRequests = await db.Bookings
            .Include(booking => booking.Photographer)
            .ThenInclude(photographer => photographer.User)
            .Where(booking => booking.Status == "Pending"
                && !booking.ReminderSent
                && booking.RequestTime <= now.AddHours(-24))
            .OrderBy(booking => booking.RequestTime)
            .Take(50)
            .ToListAsync(cancellationToken);

        foreach (var booking in expiredRequests)
        {
            booking.ReminderSent = true;
            var user = booking.Photographer.User;
            db.Notifications.Add(new Notification
            {
                UserId = user.Id,
                Title = "Booking request reminder",
                Message = $"A couple is waiting for your response about {booking.EventDate:dd MMM yyyy}.",
                Link = $"/bookings/{booking.Id}"
            });
            db.EmailOutbox.Add(new EmailOutbox
            {
                UserId = user.Id,
                Recipient = user.Email ?? "",
                Subject = "A couple is waiting for your response",
                HtmlBody = $"<p>You have an unanswered Wedpho booking request for {booking.EventDate:dd MMM yyyy}.</p>",
                CreatedAt = now
            });
        }

        if (expiredRequests.Count > 0)
        {
            await db.SaveChangesAsync(cancellationToken);
        }
    }
}
