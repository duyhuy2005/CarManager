namespace CarRental.Api.Services;

public interface ISecureStorageService
{
    Task<(string RelativePath, string StoredFileName, long FileSize)> SaveFileAsync(
        Stream fileStream,
        string originalFileName,
        string subFolder = "general");

    Task<(Stream? Stream, string ContentType, string OriginalFileName)> GetFileStreamAsync(string relativePath);

    bool DeleteFile(string relativePath);
}

public class SecureStorageService : ISecureStorageService
{
    private readonly string _storageBasePath;
    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf", ".jpg", ".jpeg", ".png", ".webp"
    };

    public SecureStorageService(IConfiguration configuration, IWebHostEnvironment env)
    {
        // Lưu trữ ngoài wwwroot
        var customPath = configuration["SecureStorage:BasePath"];
        if (string.IsNullOrWhiteSpace(customPath))
        {
            // Mặc định lưu tại thư mục cấp cha ngoài wwwroot
            _storageBasePath = Path.GetFullPath(Path.Combine(env.ContentRootPath, "..", "..", "secure_storage"));
        }
        else
        {
            _storageBasePath = Path.GetFullPath(customPath);
        }

        if (!Directory.Exists(_storageBasePath))
        {
            Directory.CreateDirectory(_storageBasePath);
        }
    }

    public async Task<(string RelativePath, string StoredFileName, long FileSize)> SaveFileAsync(
        Stream fileStream,
        string originalFileName,
        string subFolder = "general")
    {
        var ext = Path.GetExtension(originalFileName);
        if (string.IsNullOrWhiteSpace(ext) || !AllowedExtensions.Contains(ext))
        {
            throw new ArgumentException($"Định dạng file không được phép. Chỉ chấp nhận: {string.Join(", ", AllowedExtensions)}");
        }

        // Tạo tên tệp ngẫu nhiên GUID
        var storedFileName = $"{Guid.NewGuid():N}{ext}";
        var folderPath = Path.Combine(_storageBasePath, subFolder);
        if (!Directory.Exists(folderPath))
        {
            Directory.CreateDirectory(folderPath);
        }

        var fullPath = Path.Combine(folderPath, storedFileName);
        using (var dest = new FileStream(fullPath, FileMode.Create, FileAccess.Write))
        {
            await fileStream.CopyToAsync(dest);
        }

        var fileInfo = new FileInfo(fullPath);
        var relativePath = Path.Combine(subFolder, storedFileName).Replace('\\', '/');

        return (relativePath, storedFileName, fileInfo.Length);
    }

    public Task<(Stream? Stream, string ContentType, string OriginalFileName)> GetFileStreamAsync(string relativePath)
    {
        var safeRelative = relativePath.Replace('/', Path.DirectorySeparatorChar).Replace('\\', Path.DirectorySeparatorChar);
        var fullPath = Path.GetFullPath(Path.Combine(_storageBasePath, safeRelative));

        // Phòng chống Path Traversal Attack
        if (!fullPath.StartsWith(_storageBasePath.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
        {
            throw new UnauthorizedAccessException("Đường dẫn tệp không hợp lệ!");
        }

        if (!File.Exists(fullPath))
        {
            return Task.FromResult<(Stream?, string, string)>((null, "application/octet-stream", Path.GetFileName(fullPath)));
        }

        var stream = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read);
        var ext = Path.GetExtension(fullPath).ToLowerInvariant();
        var contentType = ext switch
        {
            ".pdf" => "application/pdf",
            ".jpg" or ".jpeg" => "image/jpeg",
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "application/octet-stream"
        };

        return Task.FromResult<(Stream?, string, string)>((stream, contentType, Path.GetFileName(fullPath)));
    }

    public bool DeleteFile(string relativePath)
    {
        var safeRelative = relativePath.Replace('/', Path.DirectorySeparatorChar).Replace('\\', Path.DirectorySeparatorChar);
        var fullPath = Path.GetFullPath(Path.Combine(_storageBasePath, safeRelative));

        if (!fullPath.StartsWith(_storageBasePath.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        if (File.Exists(fullPath))
        {
            File.Delete(fullPath);
            return true;
        }

        return false;
    }
}
