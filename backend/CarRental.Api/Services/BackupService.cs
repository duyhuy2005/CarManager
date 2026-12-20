using System.IO.Compression;
using Microsoft.Data.SqlClient;

namespace CarRental.Api.Services;

/// <summary>
/// Sao lưu mỗi ngày một lần: cơ sở dữ liệu (.bak) và kho tệp ảnh, giấy tờ (.zip).
/// Tính theo tuổi bản gần nhất thay vì giờ cố định, vì máy có thể tắt ban đêm.
/// Tệp .zip được tạo sau cùng nên một bản chỉ được coi là xong khi có đủ cả hai tệp.
/// </summary>
public class BackupService : BackgroundService
{
    private const int KeepCopies = 14;
    private const string Prefix = "MyHao_";
    private readonly string _connectionString;
    private readonly string _storage;
    private readonly ILogger<BackupService> _logger;

    public string Folder { get; }
    public string? LastError { get; private set; }
    /// <summary>Thư mục thứ hai (ổ khác, ổ mạng hoặc thư mục đồng bộ đám mây). Trống nghĩa là chưa cấu hình.</summary>
    public string? MirrorFolder { get; }
    public string? MirrorError { get; private set; }

    public BackupService(IConfiguration configuration, IWebHostEnvironment env, ILogger<BackupService> logger)
    {
        _connectionString = configuration.GetConnectionString("DefaultConnection") ?? "";
        _storage = Path.GetFullPath(configuration["SecureStorage:BasePath"] ?? "../../secure_storage", env.ContentRootPath);
        Folder = Path.GetFullPath(configuration["Backup:Folder"] ?? "../../backups", env.ContentRootPath);
        var mirror = configuration["Backup:MirrorFolder"];
        MirrorFolder = string.IsNullOrWhiteSpace(mirror) ? null : Path.GetFullPath(mirror, env.ContentRootPath);
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(TimeSpan.FromMinutes(1), stoppingToken);
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if (LastCompletedUtc() is not { } last || DateTime.UtcNow - last >= TimeSpan.FromHours(24)) await RunOnceAsync(stoppingToken);
                LastError = null;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LastError = ex.Message;
                _logger.LogError(ex, "Sao lưu thất bại, sẽ thử lại sau 1 giờ");
            }
            await Task.Delay(TimeSpan.FromHours(1), stoppingToken);
        }
    }

    public DateTime? LastCompletedUtc() =>
        Completed().Select(f => (DateTime?)f.LastWriteTimeUtc).FirstOrDefault();

    private List<FileInfo> Completed() => !Directory.Exists(Folder) ? new() :
        new DirectoryInfo(Folder).GetFiles(Prefix + "*.zip")
            .Where(f => File.Exists(Path.ChangeExtension(f.FullName, ".bak")))
            .OrderByDescending(f => f.Name).ToList();

    private async Task RunOnceAsync(CancellationToken ct)
    {
        Directory.CreateDirectory(Folder);
        var target = Path.Combine(Folder, $"{Prefix}{DateTime.UtcNow.AddHours(7):yyyyMMdd_HHmmss}");
        var bak = target + ".bak";
        var partialZip = target + ".zip.tmp";
        try
        {
            await using var connection = new SqlConnection(_connectionString);
            await connection.OpenAsync(ct);
            await ExecuteAsync(connection, "DECLARE @db sysname = DB_NAME(); BACKUP DATABASE @db TO DISK = @path WITH INIT, CHECKSUM;", bak, ct);
            await ExecuteAsync(connection, "RESTORE VERIFYONLY FROM DISK = @path WITH CHECKSUM;", bak, ct);

            // Chép tệp sau cơ sở dữ liệu: mọi tệp mà bản sao dữ liệu nhắc tới đều đã nằm trong kho
            if (Directory.Exists(_storage)) ZipFile.CreateFromDirectory(_storage, partialZip);
            else using (ZipFile.Open(partialZip, ZipArchiveMode.Create)) { }
            File.Move(partialZip, target + ".zip");
        }
        catch
        {
            // Bản dở dang không được nằm lẫn với bản dùng được
            foreach (var path in new[] { bak, partialZip }) { try { File.Delete(path); } catch (Exception ex) { _logger.LogWarning(ex, "Không xoá được bản sao lưu dở dang"); } }
            throw;
        }
        _logger.LogInformation("Đã sao lưu vào {Target}", target);
        CopyToMirror(target);

        foreach (var old in Completed().Skip(KeepCopies))
        {
            File.Delete(Path.ChangeExtension(old.FullName, ".bak"));
            old.Delete();
        }
    }

    /// <summary>Chép bản vừa xong sang thư mục thứ hai; hỏng ổ máy chủ vẫn còn bản sao. Lỗi ở đây không làm hỏng bản chính.</summary>
    private void CopyToMirror(string target)
    {
        if (MirrorFolder == null) return;
        try
        {
            Directory.CreateDirectory(MirrorFolder);
            foreach (var ext in new[] { ".bak", ".zip" })
            {
                var src = target + ext;
                var dst = Path.Combine(MirrorFolder, Path.GetFileName(src));
                File.Copy(src, dst + ".tmp", true);
                File.Move(dst + ".tmp", dst, true);
            }
            foreach (var old in new DirectoryInfo(MirrorFolder).GetFiles(Prefix + "*.zip").OrderByDescending(f => f.Name).Skip(KeepCopies))
            {
                File.Delete(Path.ChangeExtension(old.FullName, ".bak"));
                old.Delete();
            }
            MirrorError = null;
        }
        catch (Exception ex)
        {
            MirrorError = ex.Message;
            _logger.LogError(ex, "Không chép được bản sao lưu sang thư mục thứ hai");
        }
    }

    public DateTime? LastMirrorUtc() => MirrorFolder == null || !Directory.Exists(MirrorFolder) ? null :
        new DirectoryInfo(MirrorFolder).GetFiles(Prefix + "*.zip").Where(f => File.Exists(Path.ChangeExtension(f.FullName, ".bak")))
            .OrderByDescending(f => f.Name).Select(f => (DateTime?)f.LastWriteTimeUtc).FirstOrDefault();

    private static async Task ExecuteAsync(SqlConnection connection, string sql, string path, CancellationToken ct)
    {
        await using var command = new SqlCommand(sql, connection) { CommandTimeout = 1800 };
        command.Parameters.AddWithValue("@path", path);
        await command.ExecuteNonQueryAsync(ct);
    }
}
