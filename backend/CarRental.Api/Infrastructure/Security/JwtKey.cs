using System.Security.Cryptography;

namespace CarRental.Api.Infrastructure.Security;

/// <summary>
/// Khoá ký phiên đăng nhập (JWT). Không để trong appsettings.json: lấy từ cấu hình Jwt:Key (nên đặt bằng biến
/// môi trường Jwt__Key), không có thì đọc file Jwt:KeyFile (mặc định secrets/jwt.key ở thư mục gốc dự án).
/// Môi trường phát triển tự tạo file khi thiếu; môi trường thật không có khoá thì không khởi động.
/// Đổi khoá làm mọi phiên đang mở hết hiệu lực (ai cũng phải đăng nhập lại), không mất dữ liệu.
/// </summary>
public static class JwtKey
{
    private static string? _value;

    public static string Value => _value ?? throw new InvalidOperationException("Chưa nạp khoá ký JWT.");

    public static void Load(IConfiguration config, IHostEnvironment env)
    {
        var inline = config["Jwt:Key"];
        if (!string.IsNullOrWhiteSpace(inline))
        {
            if (inline.Length < 32) throw new InvalidOperationException("Jwt:Key phải dài ít nhất 32 ký tự.");
            _value = inline;
            return;
        }

        var path = Path.GetFullPath(config["Jwt:KeyFile"] ?? "../../secrets/jwt.key", env.ContentRootPath);
        if (File.Exists(path))
        {
            _value = File.ReadAllText(path).Trim();
            if (_value.Length < 32) throw new InvalidOperationException($"Khoá JWT trong {path} quá ngắn (cần ít nhất 32 ký tự).");
            return;
        }
        if (!env.IsDevelopment())
            throw new InvalidOperationException($"Thiếu khoá ký JWT. Đặt biến môi trường Jwt__Key (ít nhất 32 ký tự) hoặc đặt file khoá tại {path}.");

        _value = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, _value);
        Console.WriteLine($"[Bảo mật] Đã tạo khoá ký JWT mới tại {path}.");
    }
}
