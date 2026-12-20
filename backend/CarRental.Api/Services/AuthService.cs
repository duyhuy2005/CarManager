using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;

namespace CarRental.Api.Services;

public interface IAuthService
{
    Task<(bool Success, string? Token, User? User, string? Error)> LoginAsync(string username, string password);
    Task<(bool Success, User? User, string? Error)> RegisterCustomerAsync(RegisterDto dto);
    string GenerateJwtToken(User user);
    Task<string?> RecordFailureAsync(User user, string reason);
}

public class RegisterDto
{
    public string Username { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? Address { get; set; }
    public string? CitizenId { get; set; }
    public string? DrivingLicenseNumber { get; set; }
    /// <summary>Khách tích đồng ý điều khoản ở form đăng ký</summary>
    public bool AcceptTerms { get; set; }
}

public class AuthService : IAuthService
{
    private readonly CarRentalDbContext _context;
    private readonly IConfiguration _config;

    public AuthService(CarRentalDbContext context, IConfiguration config)
    {
        _context = context;
        _config = config;
    }

    public async Task<(bool Success, string? Token, User? User, string? Error)> LoginAsync(string username, string password)
    {
        const string wrong = "Tài khoản hoặc mật khẩu không chính xác.";
        var user = await _context.Users
            .FirstOrDefaultAsync(u => u.Username == username && u.IsActive);
        if (user == null) return (false, null, null, wrong);

        // Khoá tài khoản sau nhiều lần sai, chống dò mật khẩu từ nhiều địa chỉ IP (giới hạn theo IP không chặn được)
        var now = DateTime.UtcNow;
        if (user.LockoutUntil > now)
            return (false, null, user, $"Tài khoản tạm khoá đến {user.LockoutUntil.Value.AddHours(7):HH:mm} vì nhập sai mật khẩu {MaxFailedLogins} lần liền. Thử lại sau, hoặc dùng Quên mật khẩu.");

        if (!BCrypt.Net.BCrypt.Verify(password, user.PasswordHash))
            return (false, null, user, await RecordFailureAsync(user, "mật khẩu") ?? wrong);

        if (user.FailedLoginCount != 0 || user.LockoutUntil != null)
        {
            user.FailedLoginCount = 0;
            user.LockoutUntil = null;
            await _context.SaveChangesAsync();
        }

        var token = GenerateJwtToken(user);
        return (true, token, user, null);
    }

    public async Task<(bool Success, User? User, string? Error)> RegisterCustomerAsync(RegisterDto dto)
    {
        dto.Username = dto.Username?.Trim() ?? "";
        dto.FullName = dto.FullName?.Trim() ?? "";
        dto.PhoneNumber = dto.PhoneNumber?.Trim() ?? "";
        dto.Email = string.IsNullOrWhiteSpace(dto.Email) ? null : dto.Email.Trim().ToLowerInvariant();
        dto.CitizenId = string.IsNullOrWhiteSpace(dto.CitizenId) ? null : dto.CitizenId.Trim();
        dto.DrivingLicenseNumber = string.IsNullOrWhiteSpace(dto.DrivingLicenseNumber) ? null : dto.DrivingLicenseNumber.Trim();

        if (!System.Text.RegularExpressions.Regex.IsMatch(dto.Username, "^[A-Za-z0-9_.]{4,50}$"))
            return (false, null, "Tên đăng nhập 4 đến 50 ký tự, chỉ gồm chữ không dấu, số, dấu chấm hoặc gạch dưới.");
        var passwordProblem = CarRental.Api.Controllers.AuthController.PasswordProblem(dto.Password);
        if (passwordProblem != null) return (false, null, passwordProblem);
        if (dto.FullName.Length < 2 || dto.FullName.Length > 100)
            return (false, null, "Họ tên từ 2 đến 100 ký tự.");
        if (!System.Text.RegularExpressions.Regex.IsMatch(dto.PhoneNumber, "^0[0-9]{9}$"))
            return (false, null, "Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0.");
        if (dto.Email != null && !CarRental.Api.Controllers.AuthController.IsValidEmail(dto.Email))
            return (false, null, "Email không đúng định dạng.");
        if (dto.CitizenId != null && !System.Text.RegularExpressions.Regex.IsMatch(dto.CitizenId, "^[0-9]{12}$"))
            return (false, null, "Số CCCD gồm 12 chữ số.");
        if (dto.DrivingLicenseNumber != null && !System.Text.RegularExpressions.Regex.IsMatch(dto.DrivingLicenseNumber, "^[0-9]{12}$"))
            return (false, null, "Số GPLX gồm 12 chữ số.");

        if (!dto.AcceptTerms)
            return (false, null, "Cần đồng ý điều khoản sử dụng để tạo tài khoản.");

        if (await _context.Users.AnyAsync(u => u.Username == dto.Username))
        {
            return (false, null, "Tên đăng nhập đã tồn tại trong hệ thống.");
        }

        if (await _context.Users.AnyAsync(u => u.PhoneNumber == dto.PhoneNumber))
        {
            return (false, null, "Số điện thoại đã được đăng ký.");
        }
        if (dto.Email != null && await _context.Users.AnyAsync(u => u.Email == dto.Email))
            return (false, null, "Email đã được tài khoản khác dùng.");
        // CCCD, GPLX lưu mã hoá: kiểm tra trùng trên mã tra cứu
        var citizenLookup = CarRental.Api.Infrastructure.Security.SensitiveData.Lookup(dto.CitizenId);
        var licenceLookup = CarRental.Api.Infrastructure.Security.SensitiveData.Lookup(dto.DrivingLicenseNumber);
        if (citizenLookup != null && await _context.Users.AnyAsync(u => u.CitizenIdLookup == citizenLookup))
            return (false, null, "Số CCCD đã được đăng ký. Liên hệ cơ sở nếu đây là CCCD của bạn.");
        if (licenceLookup != null && await _context.Users.AnyAsync(u => u.DrivingLicenseNumberLookup == licenceLookup))
            return (false, null, "Số GPLX đã được tài khoản khác khai báo.");

        var user = new User
        {
            Username = dto.Username.Trim(),
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
            FullName = dto.FullName.Trim(),
            PhoneNumber = dto.PhoneNumber.Trim(),
            Email = dto.Email?.Trim(),
            Address = dto.Address?.Trim(),
            CitizenId = dto.CitizenId?.Trim(),
            DrivingLicenseNumber = dto.DrivingLicenseNumber?.Trim(),
            Role = UserRole.Customer,
            IsActive = true,
            IsEmailVerified = false,
            IsPhoneVerified = false,
            AcceptedTermsAt = DateTime.UtcNow,
            CreatedAt = DateTime.UtcNow
        };

        _context.Users.Add(user);
        await _context.SaveChangesAsync();

        return (true, user, null);
    }

    public static readonly TimeSpan StaffSession = TimeSpan.FromHours(12);
    public static readonly TimeSpan CustomerSession = TimeSpan.FromDays(7);
    public const int MaxFailedLogins = 5;
    public static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(15);

    /// <summary>
    /// Ghi một lần sai (mật khẩu hoặc mã xác thực). Đủ MaxFailedLogins lần liền thì khoá tạm và trả câu báo khoá;
    /// chưa đủ thì trả null.
    /// </summary>
    public async Task<string?> RecordFailureAsync(User user, string reason)
    {
        var now = DateTime.UtcNow;
        user.FailedLoginCount++;
        if (user.FailedLoginCount >= MaxFailedLogins)
        {
            user.LockoutUntil = now.Add(LockoutDuration);
            user.FailedLoginCount = 0;
            _context.AuditLogs.Add(new AuditLog
            {
                UserId = user.Id,
                Action = "ACCOUNT_LOCKED",
                EntityName = "User",
                EntityId = user.Id,
                NewValues = System.Text.Json.JsonSerializer.Serialize(new { user.Username, LockoutUntil = user.LockoutUntil, Reason = $"Sai {reason} {MaxFailedLogins} lần liền" }),
                Timestamp = now
            });
            await _context.SaveChangesAsync();
            return $"Sai {reason} {MaxFailedLogins} lần liền. Tài khoản tạm khoá {LockoutDuration.TotalMinutes:0} phút, hoặc dùng Quên mật khẩu để đặt lại.";
        }
        await _context.SaveChangesAsync();
        return null;
    }

    public string GenerateJwtToken(User user)
    {
        var jwtKey = CarRental.Api.Infrastructure.Security.JwtKey.Value;
        var jwtIssuer = _config["Jwt:Issuer"] ?? "MyHaoCarRentalApi";
        var jwtAudience = _config["Jwt:Audience"] ?? "MyHaoCarRentalApp";

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Name, user.Username),
            new Claim("FullName", user.FullName),
            new Claim(ClaimTypes.Role, user.Role.ToString()),
            new Claim("PhoneNumber", user.PhoneNumber),
            new Claim(JwtRegisteredClaimNames.Iat, DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString(), ClaimValueTypes.Integer64)
        };

        var token = new JwtSecurityToken(
            issuer: jwtIssuer,
            audience: jwtAudience,
            claims: claims,
            // Nhân viên, quản trị đụng tới tiền và giấy tờ khách: phiên ngắn. Khách giữ đăng nhập 7 ngày
            expires: DateTime.UtcNow.Add(user.Role == UserRole.Customer ? CustomerSession : StaffSession),
            signingCredentials: creds
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
