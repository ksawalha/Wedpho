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
    Task<string?> CreateDownloadUrlAsync(
        string objectKey,
        HttpContext context,
        CancellationToken cancellationToken,
        bool inlinePreview = false,
        string? contentType = null);
    Task<bool> ExistsAsync(string objectKey, CancellationToken cancellationToken);
    Task CopyToAsync(string objectKey, Stream destination, CancellationToken cancellationToken);
    Task DeleteAsync(string objectKey, CancellationToken cancellationToken);
    Task SaveDirectAsync(string objectKey, byte[] content, CancellationToken cancellationToken);
    Task<ResumableUploadSession> InitResumableAsync(
        string prefix,
        string fileName,
        string contentType,
        long totalSizeBytes,
        CancellationToken cancellationToken);
    Task<ResumableUploadStatus> GetResumableStatusAsync(string sessionId, CancellationToken cancellationToken);
    Task<ResumableUploadStatus> AppendResumableChunkAsync(
        string sessionId,
        long offset,
        Stream chunkStream,
        CancellationToken cancellationToken);
    Task<string> CompleteResumableAsync(string sessionId, CancellationToken cancellationToken);
    Task SaveLocalUploadAsync(string token, Stream body, long? contentLength, CancellationToken cancellationToken);
    Task ServeLocalUploadAsync(string token, HttpContext context, CancellationToken cancellationToken);
}

public sealed record ResumableUploadSession(string SessionId, string ObjectKey, int ChunkSizeBytes, DateTime ExpiresAt);
public sealed record ResumableUploadStatus(string SessionId, string ObjectKey, long UploadedBytes, long TotalSizeBytes, bool Completed);

public sealed class PhotoStorage : IPhotoStorage, IDisposable
{
    private const long MaximumPhotoSizeBytes = 104_857_600;
    private const int DefaultChunkSizeBytes = 2 * 1024 * 1024;
    private static readonly TimeSpan TicketLifetime = TimeSpan.FromMinutes(30);
    private readonly IWebHostEnvironment _environment;
    private readonly ILogger<PhotoStorage> _logger;
    private readonly ConcurrentDictionary<string, LocalTicket> _uploadTickets = new();
    private readonly ConcurrentDictionary<string, LocalTicket> _downloadTickets = new();
    private readonly ConcurrentDictionary<string, ResumableSessionState> _resumableSessions = new();
    private readonly string _localRoot;
    private readonly string _resumableRoot;
    private readonly IAmazonS3? _s3;
    private readonly string? _bucket;

    public PhotoStorage(
        IConfiguration configuration,
        IWebHostEnvironment environment,
        ILogger<PhotoStorage> logger)
    {
        _environment = environment;
        _logger = logger;
        _localRoot = configuration["PHOTO_LOCAL_STORAGE_PATH"]
            ?? Path.Combine(Environment.CurrentDirectory, "App_Data", "private-uploads");
        _resumableRoot = Path.Combine(Path.GetDirectoryName(_localRoot) ?? Environment.CurrentDirectory, "resumable-staging");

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

    public Task<PhotoUploadTicket> CreateUploadTicketAsync(
        string prefix,
        string fileName,
        string contentType,
        long sizeBytes,
        HttpContext context,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        ValidateImageRequest(fileName, contentType, sizeBytes);
        if (!IsConfigured)
        {
            throw new StorageConfigurationException(
                "Private object storage is not configured. Set the DigitalOcean Spaces S3 endpoint, bucket, access key and secret key.");
        }

        var key = BuildObjectKey(prefix, fileName);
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
            return Task.FromResult(new PhotoUploadTicket(_s3.GetPreSignedURL(request), key, expiresAt));
        }

        var token = CreateToken();
        _uploadTickets[token] = new LocalTicket(key, contentType, sizeBytes, Path.GetFileName(fileName), expiresAt, false);
        var uploadUrl = $"/api/storage/local-upload/{token}";
        return Task.FromResult(new PhotoUploadTicket(uploadUrl, key, expiresAt));
    }

    public async Task<string?> CreateDownloadUrlAsync(
        string objectKey,
        HttpContext context,
        CancellationToken cancellationToken,
        bool inlinePreview = false,
        string? contentType = null)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var expiresAt = DateTime.UtcNow.AddMinutes(10);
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
        var resolvedType = contentType ?? InferContentType(objectKey);
        _downloadTickets[token] = new LocalTicket(
            objectKey,
            resolvedType,
            0,
            Path.GetFileName(objectKey),
            expiresAt,
            inlinePreview);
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

    public async Task DeleteAsync(string objectKey, CancellationToken cancellationToken)
    {
        if (_s3 is not null)
        {
            await _s3.DeleteObjectAsync(_bucket, objectKey, cancellationToken);
            return;
        }

        if (_environment.IsDevelopment())
        {
            var path = ResolveLocalPath(objectKey);
            if (File.Exists(path))
            {
                File.Delete(path);
            }
        }
    }

    public async Task SaveDirectAsync(string objectKey, byte[] content, CancellationToken cancellationToken)
    {
        if (_s3 is not null)
        {
            using var stream = new MemoryStream(content);
            await _s3.PutObjectAsync(new PutObjectRequest
            {
                BucketName = _bucket,
                Key = objectKey,
                InputStream = stream,
                ContentType = InferContentType(objectKey)
            }, cancellationToken);
            return;
        }

        var path = ResolveLocalPath(objectKey);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        await File.WriteAllBytesAsync(path, content, cancellationToken);
    }

    public Task<ResumableUploadSession> InitResumableAsync(
        string prefix,
        string fileName,
        string contentType,
        long totalSizeBytes,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        ValidateImageRequest(fileName, contentType, totalSizeBytes);
        if (!IsConfigured)
        {
            throw new StorageConfigurationException("Private object storage is not configured.");
        }

        var sessionId = CreateToken();
        var objectKey = BuildObjectKey(prefix, fileName);
        var stagingPath = Path.Combine(_resumableRoot, $"{sessionId}.part");
        Directory.CreateDirectory(_resumableRoot);
        var expiresAt = DateTime.UtcNow.AddHours(6);

        _resumableSessions[sessionId] = new ResumableSessionState(
            sessionId,
            objectKey,
            Path.GetFileName(fileName),
            contentType,
            totalSizeBytes,
            stagingPath,
            expiresAt);

        return Task.FromResult(new ResumableUploadSession(sessionId, objectKey, DefaultChunkSizeBytes, expiresAt));
    }

    public Task<ResumableUploadStatus> GetResumableStatusAsync(string sessionId, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (!_resumableSessions.TryGetValue(sessionId, out var session) || session.ExpiresAt <= DateTime.UtcNow)
        {
            throw new FileNotFoundException("Resumable upload session not found or expired.");
        }

        var currentLength = File.Exists(session.StagingPath) ? new FileInfo(session.StagingPath).Length : 0L;
        return Task.FromResult(new ResumableUploadStatus(
            session.SessionId,
            session.ObjectKey,
            currentLength,
            session.TotalSizeBytes,
            session.Completed));
    }

    public async Task<ResumableUploadStatus> AppendResumableChunkAsync(
        string sessionId,
        long offset,
        Stream chunkStream,
        CancellationToken cancellationToken)
    {
        if (!_resumableSessions.TryGetValue(sessionId, out var session) || session.ExpiresAt <= DateTime.UtcNow)
        {
            throw new FileNotFoundException("Resumable upload session not found or expired.");
        }

        Directory.CreateDirectory(_resumableRoot);
        await using var stream = new FileStream(
            session.StagingPath,
            FileMode.OpenOrCreate,
            FileAccess.ReadWrite,
            FileShare.None,
            64 * 1024,
            FileOptions.Asynchronous);

        if (offset < 0 || offset > stream.Length)
        {
            throw new InvalidDataException($"Unexpected chunk offset {offset}. Expected <= {stream.Length}.");
        }

        stream.Seek(offset, SeekOrigin.Begin);
        await chunkStream.CopyToAsync(stream, cancellationToken);
        await stream.FlushAsync(cancellationToken);

        if (stream.Length > session.TotalSizeBytes)
        {
            throw new InvalidDataException("Uploaded bytes exceed declared file size.");
        }

        return new ResumableUploadStatus(
            session.SessionId,
            session.ObjectKey,
            stream.Length,
            session.TotalSizeBytes,
            false);
    }

    public async Task<string> CompleteResumableAsync(string sessionId, CancellationToken cancellationToken)
    {
        if (!_resumableSessions.TryGetValue(sessionId, out var session) || session.ExpiresAt <= DateTime.UtcNow)
        {
            throw new FileNotFoundException("Resumable upload session not found or expired.");
        }

        if (!File.Exists(session.StagingPath))
        {
            throw new InvalidDataException("No uploaded data found for this session.");
        }

        var info = new FileInfo(session.StagingPath);
        if (info.Length != session.TotalSizeBytes)
        {
            throw new InvalidDataException($"Upload is incomplete ({info.Length} of {session.TotalSizeBytes} bytes).");
        }

        if (_s3 is not null)
        {
            await using var readStream = File.OpenRead(session.StagingPath);
            await _s3.PutObjectAsync(new PutObjectRequest
            {
                BucketName = _bucket,
                Key = session.ObjectKey,
                InputStream = readStream,
                ContentType = session.ContentType
            }, cancellationToken);
            File.Delete(session.StagingPath);
        }
        else
        {
            var targetPath = ResolveLocalPath(session.ObjectKey);
            Directory.CreateDirectory(Path.GetDirectoryName(targetPath)!);
            File.Move(session.StagingPath, targetPath, overwrite: true);
        }

        session.Completed = true;
        _resumableSessions.TryRemove(sessionId, out _);
        return session.ObjectKey;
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
            var disposition = ticket.InlinePreview ? "inline" : "attachment";
            context.Response.Headers.ContentDisposition = $"{disposition}; filename*=UTF-8''{Uri.EscapeDataString(ticket.FileName)}";
            await context.Response.SendFileAsync(filePath, cancellationToken);
            return;
        }

        context.Response.StatusCode = StatusCodes.Status405MethodNotAllowed;
    }

    private static void ValidateImageRequest(string fileName, string contentType, long sizeBytes)
    {
        if (sizeBytes is <= 0 or > MaximumPhotoSizeBytes)
        {
            throw new ArgumentOutOfRangeException(nameof(sizeBytes), "Images must be between 1 byte and 100 MB.");
        }
        if (string.IsNullOrWhiteSpace(fileName) || fileName.Length > 255)
        {
            throw new ArgumentException("A valid file name is required.", nameof(fileName));
        }
        if (!contentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
        {
            throw new ArgumentException("Only image files are accepted.", nameof(contentType));
        }
    }

    private static string BuildObjectKey(string prefix, string fileName)
    {
        var safePrefix = string.Join('/', prefix.Split('/')
            .Where(segment => !string.IsNullOrWhiteSpace(segment) && segment != "." && segment != ".."));
        return $"{safePrefix}/{Guid.NewGuid():N}-{Path.GetFileName(fileName)}";
    }

    private static string InferContentType(string objectKey) =>
        Path.GetExtension(objectKey).ToLowerInvariant() switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            ".gif" => "image/gif",
            ".svg" => "image/svg+xml",
            _ => "image/jpeg"
        };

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
        DateTime ExpiresAt,
        bool InlinePreview);

    private sealed class ResumableSessionState(
        string sessionId,
        string objectKey,
        string fileName,
        string contentType,
        long totalSizeBytes,
        string stagingPath,
        DateTime expiresAt)
    {
        public string SessionId { get; } = sessionId;
        public string ObjectKey { get; } = objectKey;
        public string FileName { get; } = fileName;
        public string ContentType { get; } = contentType;
        public long TotalSizeBytes { get; } = totalSizeBytes;
        public string StagingPath { get; } = stagingPath;
        public DateTime ExpiresAt { get; } = expiresAt;
        public bool Completed { get; set; }
    }
}

public sealed class StorageConfigurationException(string message) : Exception(message);
