using System.Collections.Concurrent;
using Amazon;
using Amazon.S3;
using Amazon.S3.Model;
using Wedpho.Api.Endpoints;

namespace Wedpho.Api.Services;

public interface IPhotoStorage
{
    bool IsConfigured { get; }
    Task<PhotoUploadTicket> CreateUploadTicketAsync(
        string prefix,
        string fileName,
        string contentType,
        long sizeBytes,
        HttpContext context,
        CancellationToken cancellationToken);
    Task<string?> CreateDownloadUrlAsync(string objectKey, HttpContext context, CancellationToken cancellationToken);
    Task<bool> ExistsAsync(string objectKey, CancellationToken cancellationToken);
    Task CopyToAsync(string objectKey, Stream destination, CancellationToken cancellationToken);
    Task SaveLocalUploadAsync(string token, Stream body, long? contentLength, CancellationToken cancellationToken);
    Task ServeLocalUploadAsync(string token, HttpContext context, CancellationToken cancellationToken);
}

public sealed class PhotoStorage : IPhotoStorage, IDisposable
{
    private const long MaximumPhotoSizeBytes = 104_857_600;
    private static readonly TimeSpan TicketLifetime = TimeSpan.FromMinutes(15);
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;
    private readonly ILogger<PhotoStorage> _logger;
    private readonly ConcurrentDictionary<string, LocalTicket> _uploadTickets = new();
    private readonly ConcurrentDictionary<string, LocalTicket> _downloadTickets = new();
    private readonly string _localRoot;
    private readonly IAmazonS3? _s3;
    private readonly string? _bucket;

    public PhotoStorage(
        IConfiguration configuration,
        IWebHostEnvironment environment,
        ILogger<PhotoStorage> logger)
    {
        _configuration = configuration;
        _environment = environment;
        _logger = logger;
        _localRoot = configuration["PHOTO_LOCAL_STORAGE_PATH"]
            ?? Path.Combine(Environment.CurrentDirectory, "App_Data", "private-uploads");

        var endpoint = configuration["OBJECT_STORAGE_ENDPOINT"];
        _bucket = configuration["OBJECT_STORAGE_BUCKET"];
        var accessKey = configuration["OBJECT_STORAGE_ACCESS_KEY"];
        var secretKey = configuration["OBJECT_STORAGE_SECRET_KEY"];

        if (!string.IsNullOrWhiteSpace(endpoint)
            && !string.IsNullOrWhiteSpace(_bucket)
            && !string.IsNullOrWhiteSpace(accessKey)
            && !string.IsNullOrWhiteSpace(secretKey))
        {
            var region = configuration["OBJECT_STORAGE_REGION"] ?? "us-east-1";
            _s3 = new AmazonS3Client(
                accessKey,
                secretKey,
                new AmazonS3Config
                {
                    ServiceURL = endpoint,
                    AuthenticationRegion = region,
                    ForcePathStyle = true
                });
        }
    }

    public bool IsConfigured => _s3 is not null || _environment.IsDevelopment();

    public async Task<PhotoUploadTicket> CreateUploadTicketAsync(
        string prefix,
        string fileName,
        string contentType,
        long sizeBytes,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (sizeBytes is <= 0 or > MaximumPhotoSizeBytes)
        {
            throw new ArgumentOutOfRangeException(nameof(sizeBytes), "Images must be between 1 byte and 100 MB.");
        }
        if (!contentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
        {
            throw new ArgumentException("Only image files are accepted.", nameof(contentType));
        }
        if (!IsConfigured)
        {
            throw new StorageConfigurationException(
                "Private object storage is not configured. Set the DigitalOcean Spaces S3 endpoint, bucket, access key and secret key.");
        }

        var safePrefix = string.Join('/', prefix.Split('/')
            .Where(segment => !string.IsNullOrWhiteSpace(segment) && segment != "." && segment != ".."));
        var key = $"{safePrefix}/{Guid.NewGuid():N}-{Path.GetFileName(fileName)}";
        var expiresAt = DateTime.UtcNow.Add(TicketLifetime);

        if (_s3 is not null)
        {
            var request = new GetPreSignedUrlRequest
            {
                BucketName = _bucket,
                Key = key,
                Verb = HttpVerb.PUT,
                Expires = expiresAt,
                ContentType = contentType
            };
            return new PhotoUploadTicket(_s3.GetPreSignedURL(request), key, expiresAt);
        }

        var token = CreateToken();
        _uploadTickets[token] = new LocalTicket(key, contentType, sizeBytes, fileName, expiresAt);
        var uploadUrl = $"/api/storage/local-upload/{token}";
        return new PhotoUploadTicket(uploadUrl, key, expiresAt);
    }

    public async Task<string?> CreateDownloadUrlAsync(
        string objectKey,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var expiresAt = DateTime.UtcNow.AddMinutes(5);
        if (_s3 is not null)
        {
            var request = new GetPreSignedUrlRequest
            {
                BucketName = _bucket,
                Key = objectKey,
                Verb = HttpVerb.GET,
                Expires = expiresAt
            };
            return _s3.GetPreSignedURL(request);
        }

        if (!_environment.IsDevelopment())
        {
            return null;
        }
        if (!await LocalFileExistsAsync(objectKey, cancellationToken))
        {
            return null;
        }

        var token = CreateToken();
        _downloadTickets[token] = new LocalTicket(
            objectKey,
            "application/octet-stream",
            0,
            Path.GetFileName(objectKey),
            expiresAt);
        return $"/api/storage/local/{token}";
    }

    public async Task<bool> ExistsAsync(string objectKey, CancellationToken cancellationToken)
    {
        if (_s3 is not null)
        {
            try
            {
                await _s3.GetObjectMetadataAsync(_bucket, objectKey, cancellationToken);
                return true;
            }
            catch (AmazonS3Exception exception) when (
                exception.StatusCode == System.Net.HttpStatusCode.NotFound
                || exception.ErrorCode == "NoSuchKey")
            {
                return false;
            }
        }

        return _environment.IsDevelopment()
            && await LocalFileExistsAsync(objectKey, cancellationToken);
    }

    public async Task CopyToAsync(string objectKey, Stream destination, CancellationToken cancellationToken)
    {
        if (_s3 is not null)
        {
            using var response = await _s3.GetObjectAsync(_bucket, objectKey, cancellationToken);
            await response.ResponseStream.CopyToAsync(destination, cancellationToken);
            return;
        }

        if (!_environment.IsDevelopment())
        {
            throw new StorageConfigurationException("Private object storage is not configured.");
        }
        var path = ResolveLocalPath(objectKey);
        await using var file = new FileStream(
            path,
            FileMode.Open,
            FileAccess.Read,
            FileShare.Read,
            64 * 1024,
            FileOptions.Asynchronous | FileOptions.SequentialScan);
        await file.CopyToAsync(destination, cancellationToken);
    }

    public async Task SaveLocalUploadAsync(
        string token,
        Stream body,
        long? contentLength,
        CancellationToken cancellationToken)
    {
        if (!_environment.IsDevelopment()
            || !_uploadTickets.TryRemove(token, out var ticket)
            || ticket.ExpiresAt <= DateTime.UtcNow)
        {
            throw new FileNotFoundException("This upload link has expired or is invalid.");
        }
        if (contentLength is > MaximumPhotoSizeBytes)
        {
            throw new ArgumentOutOfRangeException(nameof(contentLength), "Image files cannot exceed 100 MB.");
        }

        var path = ResolveLocalPath(ticket.ObjectKey);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        await using var output = new FileStream(
            path,
            FileMode.CreateNew,
            FileAccess.Write,
            FileShare.None,
            64 * 1024,
            FileOptions.Asynchronous | FileOptions.SequentialScan);
        await body.CopyToAsync(output, cancellationToken);
        await output.FlushAsync(cancellationToken);
        if (output.Length != ticket.SizeBytes)
        {
            output.Close();
            File.Delete(path);
            throw new InvalidDataException("The uploaded image size did not match the upload request.");
        }
    }

    public async Task ServeLocalUploadAsync(
        string token,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        if (!_environment.IsDevelopment())
        {
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }

        var isUpload = context.Request.Path.StartsWithSegments("/api/storage/local-upload");
        var tickets = isUpload ? _uploadTickets : _downloadTickets;
        if (!tickets.TryGetValue(token, out var ticket) || ticket.ExpiresAt <= DateTime.UtcNow)
        {
            tickets.TryRemove(token, out _);
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }

        if (isUpload && HttpMethods.IsPut(context.Request.Method))
        {
            try
            {
                await SaveLocalUploadAsync(token, context.Request.Body, context.Request.ContentLength, cancellationToken);
                context.Response.StatusCode = StatusCodes.Status200OK;
            }
            catch (ArgumentOutOfRangeException exception)
            {
                context.Response.StatusCode = StatusCodes.Status413PayloadTooLarge;
                await context.Response.WriteAsJsonAsync(new ApiError(exception.Message, "file_too_large"), cancellationToken);
            }
            catch (FileNotFoundException)
            {
                context.Response.StatusCode = StatusCodes.Status404NotFound;
            }
            catch (InvalidDataException exception)
            {
                context.Response.StatusCode = StatusCodes.Status400BadRequest;
                await context.Response.WriteAsJsonAsync(new ApiError(exception.Message, "invalid_upload"), cancellationToken);
            }

            return;
        }

        if (!isUpload && HttpMethods.IsGet(context.Request.Method))
        {
            var filePath = ResolveLocalPath(ticket.ObjectKey);
            if (!File.Exists(filePath))
            {
                context.Response.StatusCode = StatusCodes.Status404NotFound;
                return;
            }
            context.Response.ContentType = ticket.ContentType;
            context.Response.Headers.CacheControl = "private, no-store";
            context.Response.Headers.ContentDisposition = $"attachment; filename*=UTF-8''{Uri.EscapeDataString(ticket.FileName)}";
            await context.Response.SendFileAsync(filePath, cancellationToken);
            return;
        }

        context.Response.StatusCode = StatusCodes.Status405MethodNotAllowed;
    }

    private async Task<bool> LocalFileExistsAsync(string objectKey, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        return await Task.FromResult(File.Exists(ResolveLocalPath(objectKey)));
    }

    private string ResolveLocalPath(string objectKey)
    {
        var segments = objectKey.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (segments.Length == 0 || segments.Any(segment => segment is "." or ".."))
        {
            throw new ArgumentException("Invalid private object key.", nameof(objectKey));
        }
        var path = Path.GetFullPath(Path.Combine(_localRoot, Path.Combine(segments)));
        var root = Path.GetFullPath(_localRoot) + Path.DirectorySeparatorChar;
        if (!path.StartsWith(root, StringComparison.Ordinal))
        {
            throw new ArgumentException("Invalid private object key.", nameof(objectKey));
        }
        return path;
    }

    private static string CreateToken() =>
        Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();

    public void Dispose() => _s3?.Dispose();

    private sealed record LocalTicket(
        string ObjectKey,
        string ContentType,
        long SizeBytes,
        string FileName,
        DateTime ExpiresAt);
}

public sealed class StorageConfigurationException(string message) : Exception(message);
