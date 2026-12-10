using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Wedpho.Api.Data;
using Wedpho.Api.Domain;

namespace Wedpho.Api.Services;

public sealed class EmailOtpService(
    UserManager<AppUser> users,
    WedphoDbContext db,
    ITimeLimitedDataProtector protector)
{
    public const string VerificationTokenName = "EmailVerificationOtp";
    public const string PasswordResetTokenName = "PasswordResetOtp";

    private const string LoginProvider = "Wedpho";
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(10);

    public async Task<string> IssueAsync(AppUser user, string tokenName)
    {
        var code = RandomNumberGenerator.GetInt32(0, 1_000_000)
            .ToString("D6", System.Globalization.CultureInfo.InvariantCulture);
        var protectedCode = protector.Protect(code, Lifetime);
        var result = await users.SetAuthenticationTokenAsync(user, LoginProvider, tokenName, protectedCode);
        if (!result.Succeeded)
        {
            throw new InvalidOperationException("The one-time email code could not be stored.");
        }

        return code;
    }

    public async Task<bool> ConsumeAsync(
        AppUser user,
        string tokenName,
        string? submittedCode,
        CancellationToken cancellationToken = default)
    {
        var code = submittedCode?.Trim();
        if (code is null || !Regex.IsMatch(code, @"^\d{6}$", RegexOptions.CultureInvariant))
        {
            return false;
        }

        var storedCode = await users.GetAuthenticationTokenAsync(user, LoginProvider, tokenName);
        if (string.IsNullOrEmpty(storedCode))
        {
            return false;
        }

        string expectedCode;
        try
        {
            expectedCode = protector.Unprotect(storedCode);
        }
        catch (CryptographicException)
        {
            await users.RemoveAuthenticationTokenAsync(user, LoginProvider, tokenName);
            return false;
        }

        var expectedBytes = Encoding.ASCII.GetBytes(expectedCode);
        var submittedBytes = Encoding.ASCII.GetBytes(code);
        if (expectedBytes.Length != submittedBytes.Length
            || !CryptographicOperations.FixedTimeEquals(expectedBytes, submittedBytes))
        {
            return false;
        }

        // Delete the matching token atomically so parallel requests cannot reuse a valid code.
        var deleted = await db.Set<IdentityUserToken<int>>()
            .Where(token => token.UserId == user.Id
                && token.LoginProvider == LoginProvider
                && token.Name == tokenName
                && token.Value == storedCode)
            .ExecuteDeleteAsync(cancellationToken);

        return deleted == 1;
    }
}
