using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Infrastructure.Data;

namespace CarRental.Api.Infrastructure.Security;

/// <summary>
/// Mã hoá số CCCD, số GPLX và bản chụp hợp đồng đã ký khi lưu vào CSDL (AES-256-GCM).
/// Người đọc được file CSDL hoặc bản sao lưu .bak mà không có khoá thì chỉ thấy chuỗi "enc1:...".
///
/// Mỗi lần mã hoá dùng một nonce ngẫu nhiên, nên cùng một số cho ra chuỗi khác nhau: không so sánh
/// cột mã hoá trong truy vấn (u.CitizenId == x luôn sai). Kiểm tra trùng và tra cứu dùng cột *Lookup,
/// là HMAC-SHA256 của số đã chuẩn hoá, do CarRentalDbContext tự điền khi lưu.
///
/// Khoá chính 32 byte lấy từ cấu hình Security:SensitiveDataKey (base64, nên đặt bằng biến môi trường
/// Security__SensitiveDataKey), không có thì đọc file Security:SensitiveDataKeyFile. Mất khoá là mất
/// toàn bộ số CCCD, GPLX và nội dung hợp đồng đã ký: giữ một bản sao khoá ở nơi khác bản sao lưu CSDL.
/// </summary>
public static class SensitiveData
{
    public const string Prefix = "enc1:";
    private const int NonceSize = 12, TagSize = 16;

    private static byte[]? _encKey;
    private static byte[]? _lookupKey;

    /// <summary>Khoá vừa được tạo mới ở lần khởi động này (chưa từng có dữ liệu mã hoá bằng nó)</summary>
    public static bool KeyCreatedThisRun { get; private set; }
    public static string KeySource { get; private set; } = "";

    public static bool IsConfigured => _encKey != null;

    public static void Configure(byte[] masterKey)
    {
        if (masterKey.Length != 32) throw new InvalidOperationException("Khoá mã hoá dữ liệu nhạy cảm phải dài đúng 32 byte.");
        // Hai khoá con tách biệt: khoá mã hoá và khoá băm tra cứu
        _encKey = HKDF.DeriveKey(HashAlgorithmName.SHA256, masterKey, 32, info: Encoding.UTF8.GetBytes("carrental:sensitive:encrypt:v1"));
        _lookupKey = HKDF.DeriveKey(HashAlgorithmName.SHA256, masterKey, 32, info: Encoding.UTF8.GetBytes("carrental:sensitive:lookup:v1"));
    }

    /// <summary>Đọc khoá từ cấu hình hoặc file; chỉ tạo khoá mới khi đang chạy môi trường phát triển</summary>
    public static void ConfigureFrom(IConfiguration config, IHostEnvironment env)
    {
        var inline = config["Security:SensitiveDataKey"];
        if (!string.IsNullOrWhiteSpace(inline))
        {
            Configure(Convert.FromBase64String(inline.Trim()));
            KeySource = "cấu hình Security:SensitiveDataKey";
            return;
        }

        var path = Path.GetFullPath(config["Security:SensitiveDataKeyFile"] ?? "../../secrets/sensitive-data.key", env.ContentRootPath);
        KeySource = path;
        if (File.Exists(path))
        {
            Configure(Convert.FromBase64String(File.ReadAllText(path).Trim()));
            return;
        }
        if (!env.IsDevelopment())
            throw new InvalidOperationException($"Thiếu khoá mã hoá dữ liệu nhạy cảm. Đặt biến môi trường Security__SensitiveDataKey hoặc đặt file khoá tại {path}.");

        var key = RandomNumberGenerator.GetBytes(32);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, Convert.ToBase64String(key));
        Configure(key);
        KeyCreatedThisRun = true;
        Console.WriteLine($"[Bảo mật] Đã tạo khoá mã hoá CCCD/GPLX mới tại {path}. Hãy chép khoá này ra nơi khác bản sao lưu CSDL: mất khoá là mất dữ liệu.");
    }

    public static string? Protect(string? plain)
    {
        if (string.IsNullOrEmpty(plain) || plain.StartsWith(Prefix, StringComparison.Ordinal)) return plain;
        var key = _encKey ?? throw new InvalidOperationException("Chưa cấu hình khoá mã hoá dữ liệu nhạy cảm.");
        var data = Encoding.UTF8.GetBytes(plain);
        var buffer = new byte[NonceSize + data.Length + TagSize];
        var nonce = buffer.AsSpan(0, NonceSize);
        RandomNumberGenerator.Fill(nonce);
        using var aes = new AesGcm(key, TagSize);
        aes.Encrypt(nonce, data, buffer.AsSpan(NonceSize, data.Length), buffer.AsSpan(NonceSize + data.Length, TagSize));
        return Prefix + Convert.ToBase64String(buffer);
    }

    public static string? Unprotect(string? stored)
    {
        // Giá trị chưa mã hoá (dữ liệu cũ trước khi chạy bước mã hoá) đọc nguyên văn
        if (string.IsNullOrEmpty(stored) || !stored.StartsWith(Prefix, StringComparison.Ordinal)) return stored;
        var key = _encKey ?? throw new InvalidOperationException("Chưa cấu hình khoá mã hoá dữ liệu nhạy cảm.");
        var buffer = Convert.FromBase64String(stored.Substring(Prefix.Length));
        var length = buffer.Length - NonceSize - TagSize;
        if (length < 0) throw new CryptographicException("Dữ liệu mã hoá bị hỏng.");
        var plain = new byte[length];
        using var aes = new AesGcm(key, TagSize);
        aes.Decrypt(buffer.AsSpan(0, NonceSize), buffer.AsSpan(NonceSize, length), buffer.AsSpan(NonceSize + length, TagSize), plain);
        return Encoding.UTF8.GetString(plain);
    }

    /// <summary>Chuẩn hoá trước khi băm: bỏ khoảng trắng, viết hoa</summary>
    public static string Normalize(string value) => new string(value.Where(c => !char.IsWhiteSpace(c)).ToArray()).ToUpperInvariant();

    /// <summary>Mã tra cứu (HMAC-SHA256, 64 ký tự hex) để kiểm tra trùng và tìm đúng số; null khi trống</summary>
    public static string? Lookup(string? plain)
    {
        if (string.IsNullOrWhiteSpace(plain)) return null;
        var key = _lookupKey ?? throw new InvalidOperationException("Chưa cấu hình khoá mã hoá dữ liệu nhạy cảm.");
        return Convert.ToHexString(HMACSHA256.HashData(key, Encoding.UTF8.GetBytes(Normalize(plain))));
    }

    /// <summary>Che số, chỉ chừa 4 ký tự cuối</summary>
    public static string? Mask(string? value) =>
        string.IsNullOrEmpty(value) ? value : value.Length <= 4 ? "****" : new string('*', value.Length - 4) + value[^4..];

    private static readonly (string Table, string Column, string? LookupColumn)[] Columns =
    {
        ("Users", "CitizenId", "CitizenIdLookup"),
        ("Users", "DrivingLicenseNumber", "DrivingLicenseNumberLookup"),
        ("Partners", "CitizenId", "CitizenIdLookup"),
        ("PartnerRegistrations", "CitizenId", "CitizenIdLookup"),
        ("RentalContracts", "SignedSnapshotJson", null),
    };

    /// <summary>
    /// Chạy sau MigrateAsync: mã hoá các giá trị còn lưu dạng chữ thường và điền cột tra cứu.
    /// Chạy lại không làm gì thêm. Trước đó kiểm tra khoá đúng với dữ liệu đã mã hoá.
    /// </summary>
    public static async Task EncryptExistingAsync(CarRentalDbContext context, CancellationToken ct = default)
    {
        var connection = (SqlConnection)context.Database.GetDbConnection();
        var opened = connection.State != System.Data.ConnectionState.Open;
        if (opened) await connection.OpenAsync(ct);
        try
        {
            // 1. Khoá có khớp dữ liệu đã mã hoá không: sai khoá thì dừng, không mã hoá thêm bằng khoá lạ
            foreach (var (table, column, _) in Columns)
            {
                await using var probe = new SqlCommand($"SELECT TOP 1 [{column}] FROM [{table}] WHERE [{column}] LIKE 'enc1:%'", connection);
                if (await probe.ExecuteScalarAsync(ct) is not string sample) continue;
                try { Unprotect(sample); }
                catch (CryptographicException)
                {
                    throw new InvalidOperationException(
                        $"Khoá mã hoá ({KeySource}) không mở được dữ liệu đã mã hoá trong bảng {table}. " +
                        (KeyCreatedThisRun ? "Khoá vừa được tạo mới, có lẽ file khoá cũ đã bị xoá hoặc di chuyển: khôi phục file khoá cũ. " : "") +
                        "Ứng dụng dừng để không ghi đè dữ liệu bằng khoá sai.");
                }
            }

            // 2. Mã hoá giá trị còn ở dạng chữ thường, trong một giao dịch
            await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
            var total = 0;
            foreach (var (table, column, lookup) in Columns)
            {
                var rows = new List<(int Id, string Value)>();
                await using (var read = new SqlCommand(
                    $"SELECT [Id], [{column}] FROM [{table}] WHERE [{column}] IS NOT NULL AND [{column}] <> N'' AND [{column}] NOT LIKE 'enc1:%'", connection, tx))
                await using (var reader = await read.ExecuteReaderAsync(ct))
                    while (await reader.ReadAsync(ct)) rows.Add((reader.GetInt32(0), reader.GetString(1)));

                foreach (var (id, value) in rows)
                {
                    var sql = lookup == null
                        ? $"UPDATE [{table}] SET [{column}] = @v WHERE [Id] = @id"
                        : $"UPDATE [{table}] SET [{column}] = @v, [{lookup}] = @h WHERE [Id] = @id";
                    await using var update = new SqlCommand(sql, connection, tx);
                    update.Parameters.AddWithValue("@v", Protect(value)!);
                    update.Parameters.AddWithValue("@id", id);
                    if (lookup != null) update.Parameters.AddWithValue("@h", (object?)Lookup(value) ?? DBNull.Value);
                    await update.ExecuteNonQueryAsync(ct);
                }
                total += rows.Count;
            }
            await tx.CommitAsync(ct);
            if (total > 0) Console.WriteLine($"[Bảo mật] Đã mã hoá {total} giá trị CCCD/GPLX/hợp đồng còn lưu dạng chữ thường.");
        }
        finally
        {
            if (opened) await connection.CloseAsync();
        }
    }
}
