using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;
using Wedpho.Api.Services;

namespace Wedpho.Api.Endpoints;

public static class AuthEndpoints
{
    private static readonly Regex EmailPattern = new(
        @"^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);

    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var auth = app.MapGroup("/api/auth");

        auth.MapPost("/register", Register).AllowAnonymous();
        auth.MapPost("/login", Login).AllowAnonymous().RequireRateLimiting("login");
        auth.MapPost("/logout", Logout).RequireAuthorization();
        auth.MapPost("/verify-email", VerifyEmail).AllowAnonymous().RequireRateLimiting("login");
        auth.MapPost("/resend-verification", ResendVerification).AllowAnonymous().RequireRateLimiting("login");
        auth.MapPost("/forgot-password", ForgotPassword).AllowAnonymous().RequireRateLimiting("login");
        auth.MapPost("/reset-password", ResetPassword).AllowAnonymous().RequireRateLimiting("login");

        return app;
    }

    private static async Task<IResult> Register(
        RegisterInput input,
        UserManager<AppUser> users,
        WedphoDbContext db,
        ILoggerFactory loggerFactory,
        EmailOtpService otp,
        CancellationToken cancellationToken)
    {
        if (!IsValidEmail(input.Email))
        {
            return Results.BadRequest(new ApiError("Enter a valid email address, such as name@example.com.", "invalid_email"));
        }
        var email = input.Email.Trim();

        if (!input.ConsentGiven)
        {
            return Results.BadRequest(new ApiError("Consent is required before Wedpho can store account data.", "consent_required"));
        }
        if (input.Role is not ("Couple" or "Photographer"))
        {
            return Results.BadRequest(new ApiError("Choose Couple or Photographer.", "invalid_role"));
        }
        if (input.Password.Length < 8)
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["password"] = ["Password must be at least 8 characters."]
            });
        }
        if (await users.FindByEmailAsync(email) is not null)
        {
            return Results.Conflict(new ApiError("An account with this email already exists.", "email_in_use"));
        }

        var user = new AppUser
        {
            UserName = email,
            Email = email,
            EmailConfirmed = false,
            FullName = input.FullName.Trim(),
            PhoneNumber = input.Phone?.Trim(),
            CoupleNames = input.CoupleNames?.Trim(),
            Role = input.Role,
            ConsentGiven = true,
            ConsentUpdatedAt = DateTime.UtcNow,
            ShareWithThirdParties = input.ShareWithThirdParties
        };

        var created = await users.CreateAsync(user, input.Password);
        if (!created.Succeeded)
        {
            return Results.ValidationProblem(created.Errors
                .GroupBy(error => error.Code)
                .ToDictionary(group => group.Key, group => group.Select(error => error.Description).ToArray()));
        }

        var roleResult = await users.AddToRoleAsync(user, user.Role);
        if (!roleResult.Succeeded)
        {
            await users.DeleteAsync(user);
            return Results.Problem("The account role could not be created.", statusCode: 500);
        }

        if (user.Role == "Photographer")
        {
            var photographer = new Photographer
            {
                UserId = user.Id,
                StudioName = user.FullName,
                ApprovalStatus = "Pending",
                AreasCovered = ["Amman"],
                Services = ["Photography"],
                PrintSizes =
                [
                    new PrintSize { Label = "10×15 cm" },
                    new PrintSize { Label = "13×18 cm" },
                    new PrintSize { Label = "15×21 cm" },
                    new PrintSize { Label = "20×30 cm" },
                    new PrintSize { Label = "30×45 cm" }
                ]
            };
            db.Photographers.Add(photographer);
        }

        var code = await otp.IssueAsync(user, EmailOtpService.VerificationTokenName);
        db.EmailOutbox.Add(new EmailOutbox
        {
            UserId = user.Id,
            Recipient = user.Email!,
            Subject = "Verify your Wedpho email",
            HtmlBody = $"<p>Your Wedpho email verification code is <strong>{code}</strong>.</p><p>This code expires in 10 minutes.</p>",
            CreatedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync(cancellationToken);

        var logger = loggerFactory.CreateLogger("Wedpho.Auth");
        logger.LogInformation("A new {Role} account was registered for verification", user.Role);

        return Results.Accepted(value: new AuthMessage("Account created. Enter the six-digit code sent to your email to verify it before signing in."));
    }

    private static async Task<IResult> Login(
        LoginInput input,
        UserManager<AppUser> users,
        SignInManager<AppUser> signInManager)
    {
        if (!IsValidEmail(input.Email))
        {
            return Results.BadRequest(new ApiError("Enter a valid email address, such as name@example.com.", "invalid_email"));
        }

        var user = await users.FindByEmailAsync(input.Email.Trim());
        if (user is null)
        {
            return Results.Json(new ApiError("Email or password is incorrect.", "invalid_credentials"), statusCode: 401);
        }
        if (user.IsBlocked)
        {
            return Results.Json(new ApiError("This account is blocked. Contact Wedpho support.", "account_blocked"), statusCode: 403);
        }
        if (!user.EmailConfirmed)
        {
            return Results.Json(new ApiError("Verify your email before signing in.", "email_not_verified"), statusCode: 423);
        }

        var result = await signInManager.PasswordSignInAsync(
            user,
            input.Password,
            isPersistent: true,
            lockoutOnFailure: true);

        if (result.Succeeded)
        {
            return Results.Ok(DtoMapper.Account(user));
        }
        if (result.IsLockedOut)
        {
            return Results.Json(new ApiError("Too many failed attempts. Try again in 15 minutes.", "account_locked"), statusCode: 423);
        }

        return Results.Json(new ApiError("Email or password is incorrect.", "invalid_credentials"), statusCode: 401);
    }

    private static async Task<IResult> Logout(SignInManager<AppUser> signInManager)
    {
        await signInManager.SignOutAsync();
        return Results.NoContent();
    }

    private static bool IsValidEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            return false;
        }

        var normalized = email.Trim();
        if (normalized.Length > 254 || !EmailPattern.IsMatch(normalized))
        {
            return false;
        }

        var localPart = normalized[..normalized.IndexOf('@')];
        return !localPart.StartsWith('.') && !localPart.EndsWith('.') && !localPart.Contains("..");
    }

    private static async Task<IResult> VerifyEmail(
        EmailVerificationInput input,
        UserManager<AppUser> users,
        EmailOtpService otp,
        CancellationToken cancellationToken)
    {
        if (!IsValidEmail(input.Email))
        {
            return Results.BadRequest(new ApiError("The six-digit code is incorrect or expired. Request a new code.", "invalid_otp"));
        }

        var user = await users.FindByEmailAsync(input.Email.Trim());
        if (user is null || user.EmailConfirmed
            || !await otp.ConsumeAsync(user, EmailOtpService.VerificationTokenName, input.Code, cancellationToken))
        {
            return Results.BadRequest(new ApiError("The six-digit code is incorrect or expired. Request a new code.", "invalid_otp"));
        }

        user.EmailConfirmed = true;
        var result = await users.UpdateAsync(user);
        if (!result.Succeeded)
        {
            return Results.Problem("Your email could not be verified. Request a new code and try again.", statusCode: 500);
        }

        return Results.Ok(new AuthMessage("Your email is verified. You can now sign in."));
    }

    private static async Task<IResult> ResendVerification(
        EmailInput input,
        UserManager<AppUser> users,
        WedphoDbContext db,
        EmailOtpService otp,
        CancellationToken cancellationToken)
    {
        if (!IsValidEmail(input.Email))
        {
            return Results.Accepted(value: new AuthMessage("If that account needs verification, a new six-digit code will arrive shortly."));
        }

        var user = await users.FindByEmailAsync(input.Email.Trim());
        if (user is not null && !user.EmailConfirmed)
        {
            var code = await otp.IssueAsync(user, EmailOtpService.VerificationTokenName);
            db.EmailOutbox.Add(new EmailOutbox
            {
                UserId = user.Id,
                Recipient = user.Email!,
                Subject = "Verify your Wedpho email",
                HtmlBody = $"<p>Your Wedpho email verification code is <strong>{code}</strong>.</p><p>This code expires in 10 minutes.</p>",
                CreatedAt = DateTime.UtcNow
            });
            await db.SaveChangesAsync(cancellationToken);
        }

        return Results.Accepted(value: new AuthMessage("If that account needs verification, a new six-digit code will arrive shortly."));
    }

    private static async Task<IResult> ForgotPassword(
        EmailInput input,
        UserManager<AppUser> users,
        WedphoDbContext db,
        EmailOtpService otp,
        CancellationToken cancellationToken)
    {
        if (!IsValidEmail(input.Email))
        {
            return Results.Accepted(value: new AuthMessage("If an eligible account exists, a six-digit password reset code will arrive shortly."));
        }

        var user = await users.FindByEmailAsync(input.Email.Trim());
        if (user is not null && user.EmailConfirmed && !user.IsBlocked)
        {
            var code = await otp.IssueAsync(user, EmailOtpService.PasswordResetTokenName);
            db.EmailOutbox.Add(new EmailOutbox
            {
                UserId = user.Id,
                Recipient = user.Email!,
                Subject = "Reset your Wedpho password",
                HtmlBody = $"<p>Your Wedpho password reset code is <strong>{code}</strong>.</p><p>This code expires in 10 minutes.</p>",
                CreatedAt = DateTime.UtcNow
            });
            await db.SaveChangesAsync(cancellationToken);
        }

        return Results.Accepted(value: new AuthMessage("If an eligible account exists, a six-digit password reset code will arrive shortly."));
    }

    private static async Task<IResult> ResetPassword(
        PasswordResetInput input,
        UserManager<AppUser> users,
        EmailOtpService otp,
        CancellationToken cancellationToken)
    {
        if (!IsValidEmail(input.Email))
        {
            return Results.BadRequest(new ApiError("The six-digit code is incorrect or expired. Request a new code.", "invalid_otp"));
        }

        var user = await users.FindByEmailAsync(input.Email.Trim());
        if (user is null || user.IsBlocked)
        {
            return Results.BadRequest(new ApiError("The six-digit code is incorrect or expired. Request a new code.", "invalid_otp"));
        }

        var passwordValidation = IdentityResult.Success;
        foreach (var validator in users.PasswordValidators)
        {
            passwordValidation = await validator.ValidateAsync(users, user, input.NewPassword);
            if (!passwordValidation.Succeeded)
            {
                break;
            }
        }
        if (!passwordValidation.Succeeded)
        {
            return Results.ValidationProblem(passwordValidation.Errors
                .GroupBy(error => error.Code)
                .ToDictionary(group => group.Key, group => group.Select(error => error.Description).ToArray()));
        }

        if (!await otp.ConsumeAsync(user, EmailOtpService.PasswordResetTokenName, input.Code, cancellationToken))
        {
            return Results.BadRequest(new ApiError("The six-digit code is incorrect or expired. Request a new code.", "invalid_otp"));
        }

        var token = await users.GeneratePasswordResetTokenAsync(user);
        var result = await users.ResetPasswordAsync(user, token, input.NewPassword);
        if (!result.Succeeded)
        {
            return Results.ValidationProblem(result.Errors
                .GroupBy(error => error.Code)
                .ToDictionary(group => group.Key, group => group.Select(error => error.Description).ToArray()));
        }

        return Results.Ok(new AuthMessage("Your password has been changed. Sign in with the new password."));
    }

}
