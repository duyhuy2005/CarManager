using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;
using CarRental.Api.Services;

namespace CarRental.Api.Controllers;

/// <summary>
/// Quên mật khẩu, xác minh email, đăng xuất mọi thiết bị, xoá tài khoản và xe yêu thích của khách.
/// Mã gửi qua email chỉ lưu dạng băm; mã đặt lại mật khẩu sống 30 phút, mã xác minh email 15 phút.
/// </summary>
[ApiController]
[Route("api/auth")]
public class AccountSecurityController : ControllerBase
{
    private static readonly TimeSpan ResetLifetime = TimeSpan.FromMinutes(30);
    private static readonly TimeSpan CodeLifetime = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan ResendGap = TimeSpan.FromSeconds(60);
    private const int MaxResetMailsPerHour = 3;
    private const int MaxFailedAttempts = 5;

    private readonly CarRentalDbContext _context;
    private readonly NotificationEmailService _mail;
    private readonly IAuthService _auth;
    private readonly IConfiguration _config;
    private readonly ISecureStorageService _storage;

    public AccountSecurityController(CarRentalDbContext context, NotificationEmailService mail, IAuthService auth, IConfiguration config, ISecureStorageService storage)
    {
        _context = context;
        _mail = mail;
        _auth = auth;
        _config = config;
        _storage = storage;
    }

    private int CurrentUserId => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;
    private string? Ip => HttpContext.Connection.RemoteIpAddress?.ToString();

    private static string Sha256(string text) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text))).ToLowerInvariant();

    /// <summary>Mốc thời gian làm tròn xuống giây, vì token ghi thời điểm cấp theo giây</summary>
    private static DateTime NowToSecond()
    {
        var now = DateTime.UtcNow;
        return now.AddTicks(-(now.Ticks % TimeSpan.TicksPerSecond));
    }

    private void Audit(int userId, string action, object? details = null) =>
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = userId,
            Action = action,
            EntityName = "User",
            EntityId = userId,
            NewValues = details == null ? null : System.Text.Json.JsonSerializer.Serialize(details),
            IpAddress = Ip,
            Timestamp = DateTime.UtcNow
        });

    // ===================================================================== Quên mật khẩu

    /// <summary>
    /// Gửi đường dẫn đặt lại mật khẩu tới email của tài khoản. Luôn trả cùng một câu trả lời,
    /// để không ai dò được email nào có tài khoản.
    /// </summary>
    [HttpPost("forgot-password")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordDto dto, CancellationToken ct)
    {
        const string reply = "Nếu email này thuộc một tài khoản đang hoạt động, đường dẫn đặt lại mật khẩu đã được gửi tới. Đường dẫn dùng được 30 phút.";
        var email = (dto.Email ?? string.Empty).Trim().ToLowerInvariant();
        if (!AuthController.IsValidEmail(email))
            return BadRequest(new { success = false, message = "Email không hợp lệ." });

        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email != null && u.Email.ToLower() == email && u.IsActive, ct);
        if (user == null) return Ok(new { success = true, message = reply });

        var hourAgo = DateTime.UtcNow.AddHours(-1);
        var recent = await _context.UserTokens.CountAsync(t => t.UserId == user.Id && t.Purpose == UserTokenPurpose.PasswordReset && t.CreatedAt > hourAgo, ct);
        if (recent >= MaxResetMailsPerHour) return Ok(new { success = true, message = reply });

        // Mã mới thay mã cũ chưa dùng
        var now = DateTime.UtcNow;
        await _context.UserTokens
            .Where(t => t.UserId == user.Id && t.Purpose == UserTokenPurpose.PasswordReset && t.UsedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.UsedAt, now), ct);

        var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        _context.UserTokens.Add(new UserToken
        {
            UserId = user.Id,
            Purpose = UserTokenPurpose.PasswordReset,
            TokenHash = Sha256(token),
            SentTo = email,
            ExpiresAt = now.Add(ResetLifetime)
        });
        Audit(user.Id, "PASSWORD_RESET_REQUESTED");
        await _context.SaveChangesAsync(ct);

        var link = $"{(_config["App:PublicUrl"] ?? "http://localhost:5173").TrimEnd('/')}/?reset={token}";
        await _mail.SendDirectAsync(email, user.FullName, "Đặt lại mật khẩu CarRental Mỹ Hào",
            $"Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu cho tài khoản {user.Username}.\n\n" +
            $"Mở đường dẫn sau trong 30 phút để đặt mật khẩu mới:\n{link}\n\n" +
            "Nếu bạn không yêu cầu, hãy bỏ qua thư này; mật khẩu của bạn không thay đổi.", ct);
        return Ok(new { success = true, message = reply });
    }

    /// <summary>Đặt mật khẩu mới bằng mã trong thư. Mọi phiên đăng nhập cũ hết hiệu lực.</summary>
    [HttpPost("reset-password")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordWithTokenDto dto, CancellationToken ct)
    {
        const string invalid = "Đường dẫn đặt lại mật khẩu không đúng, đã dùng hoặc đã hết hạn. Hãy yêu cầu đường dẫn mới.";
        if (string.IsNullOrWhiteSpace(dto.Token) || dto.Token.Length > 100)
            return BadRequest(new { success = false, message = invalid });
        var problem = AuthController.PasswordProblem(dto.NewPassword);
        if (problem != null) return BadRequest(new { success = false, message = problem });

        var hash = Sha256(dto.Token.Trim());
        var now = DateTime.UtcNow;
        var row = await _context.UserTokens.Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == hash && t.Purpose == UserTokenPurpose.PasswordReset, ct);
        if (row == null || row.UsedAt != null || row.ExpiresAt < now || row.User == null || !row.User.IsActive)
            return BadRequest(new { success = false, message = invalid });
        // Email đã đổi sau khi gửi thư: thư cũ không còn quyền
        if (!string.Equals(row.User.Email?.Trim(), row.SentTo, StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { success = false, message = invalid });

        var user = row.User;
        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.NewPassword);
        user.PasswordChangedAt = NowToSecond();
        user.FailedLoginCount = 0; user.LockoutUntil = null; // đặt lại mật khẩu qua email thì mở khoá
        user.UpdatedAt = now;
        user.IsEmailVerified = true; // mở được thư là chứng minh nắm email
        row.UsedAt = now;
        Audit(user.Id, "PASSWORD_RESET");
        await _context.SaveChangesAsync(ct);
        return Ok(new { success = true, message = "Đã đặt mật khẩu mới. Hãy đăng nhập bằng mật khẩu mới; các thiết bị khác đã bị đăng xuất." });
    }

    // ===================================================================== Xác minh email

    [HttpPost("email/send-code")]
    [Authorize]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> SendEmailCode(CancellationToken ct)
    {
        var user = await _context.Users.FindAsync(new object[] { CurrentUserId }, ct);
        if (user == null || !user.IsActive) return Unauthorized();
        var email = user.Email?.Trim().ToLowerInvariant();
        if (string.IsNullOrEmpty(email)) return BadRequest(new { success = false, message = "Tài khoản chưa có email. Thêm email trước khi xác minh." });
        if (user.IsEmailVerified) return BadRequest(new { success = false, message = "Email này đã được xác minh." });

        var now = DateTime.UtcNow;
        var last = await _context.UserTokens.Where(t => t.UserId == user.Id && t.Purpose == UserTokenPurpose.EmailVerification)
            .OrderByDescending(t => t.CreatedAt).Select(t => (DateTime?)t.CreatedAt).FirstOrDefaultAsync(ct);
        if (last != null && now - last.Value < ResendGap)
            return BadRequest(new { success = false, message = $"Vừa gửi mã. Chờ {(int)Math.Ceiling((ResendGap - (now - last.Value)).TotalSeconds)} giây rồi gửi lại." });

        await _context.UserTokens
            .Where(t => t.UserId == user.Id && t.Purpose == UserTokenPurpose.EmailVerification && t.UsedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.UsedAt, now), ct);
        var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        _context.UserTokens.Add(new UserToken
        {
            UserId = user.Id,
            Purpose = UserTokenPurpose.EmailVerification,
            TokenHash = Sha256($"{user.Id}:{code}"),
            SentTo = email,
            ExpiresAt = now.Add(CodeLifetime)
        });
        await _context.SaveChangesAsync(ct);

        var sent = await _mail.SendDirectAsync(email, user.FullName, "Mã xác minh email CarRental Mỹ Hào",
            $"Mã xác minh email của bạn là: {code}\n\nMã dùng được 15 phút. Không đưa mã này cho người khác, kể cả nhân viên cơ sở.", ct);
        if (!sent) return StatusCode(503, new { success = false, message = "Hệ thống chưa gửi được thư. Thử lại sau ít phút." });
        return Ok(new { success = true, message = $"Đã gửi mã 6 số tới {email}. Mã dùng được 15 phút." });
    }

    [HttpPost("email/verify")]
    [Authorize]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> VerifyEmail([FromBody] VerifyEmailDto dto, CancellationToken ct)
    {
        var user = await _context.Users.FindAsync(new object[] { CurrentUserId }, ct);
        if (user == null || !user.IsActive) return Unauthorized();
        if (user.IsEmailVerified) return Ok(new { success = true, message = "Email đã được xác minh.", isEmailVerified = true });
        var code = (dto.Code ?? string.Empty).Trim();
        if (!System.Text.RegularExpressions.Regex.IsMatch(code, @"^\d{6}$"))
            return BadRequest(new { success = false, message = "Mã xác minh gồm 6 chữ số." });

        var now = DateTime.UtcNow;
        var row = await _context.UserTokens
            .Where(t => t.UserId == user.Id && t.Purpose == UserTokenPurpose.EmailVerification && t.UsedAt == null)
            .OrderByDescending(t => t.CreatedAt).FirstOrDefaultAsync(ct);
        var email = user.Email?.Trim().ToLowerInvariant();
        if (row == null || row.ExpiresAt < now || row.SentTo != email)
            return BadRequest(new { success = false, message = "Mã đã hết hạn hoặc email đã đổi. Gửi mã mới." });

        if (row.TokenHash != Sha256($"{user.Id}:{code}"))
        {
            row.FailedAttempts++;
            if (row.FailedAttempts >= MaxFailedAttempts) row.UsedAt = now;
            await _context.SaveChangesAsync(ct);
            return BadRequest(new
            {
                success = false,
                message = row.UsedAt != null ? "Nhập sai quá 5 lần, mã đã bị huỷ. Gửi mã mới." : $"Mã không đúng. Còn {MaxFailedAttempts - row.FailedAttempts} lần thử."
            });
        }
        row.UsedAt = now;
        user.IsEmailVerified = true;
        user.UpdatedAt = now;
        Audit(user.Id, "EMAIL_VERIFIED", new { Email = email });
        await _context.SaveChangesAsync(ct);
        return Ok(new { success = true, message = "Đã xác minh email.", isEmailVerified = true });
    }

    // ===================================================================== Phiên đăng nhập

    /// <summary>Đăng xuất mọi thiết bị khác; phiên đang dùng nhận token mới</summary>
    [HttpPost("logout-all")]
    [Authorize]
    public async Task<IActionResult> LogoutAll(CancellationToken ct)
    {
        var user = await _context.Users.FindAsync(new object[] { CurrentUserId }, ct);
        if (user == null || !user.IsActive) return Unauthorized();
        user.SessionsRevokedAt = NowToSecond();
        Audit(user.Id, "SESSIONS_REVOKED");
        await _context.SaveChangesAsync(ct);
        return Ok(new { success = true, message = "Đã đăng xuất khỏi mọi thiết bị khác.", token = _auth.GenerateJwtToken(user) });
    }

    // ===================================================================== Xoá tài khoản

    /// <summary>
    /// Khách tự đóng tài khoản. Không đóng được khi còn đơn chưa kết thúc.
    /// Hợp đồng và chứng từ của đơn đã thuê phải lưu theo luật kế toán, nên giấy tờ gắn với các đơn đó được giữ;
    /// tài khoản chưa từng thuê thì xoá luôn giấy tờ và email.
    /// </summary>
    [HttpPost("delete-account")]
    [Authorize(Roles = "Customer")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> DeleteAccount([FromBody] DeleteAccountDto dto, CancellationToken ct)
    {
        var user = await _context.Users.FindAsync(new object[] { CurrentUserId }, ct);
        if (user == null || !user.IsActive) return Unauthorized();
        if (string.IsNullOrEmpty(dto.Password) || !BCrypt.Net.BCrypt.Verify(dto.Password, user.PasswordHash))
            return BadRequest(new { success = false, message = "Mật khẩu không đúng." });

        var openStatuses = new[] { RentalStatus.PendingConfirmation, RentalStatus.Confirmed, RentalStatus.Deposited, RentalStatus.InProgress };
        var open = await _context.Rentals.CountAsync(r => r.CustomerId == user.Id && openStatuses.Contains(r.Status), ct);
        if (open > 0)
            return BadRequest(new { success = false, message = $"Bạn còn {open} đơn thuê chưa kết thúc. Huỷ hoặc hoàn tất các đơn đó trước khi xoá tài khoản." });

        var hasRentals = await _context.Rentals.AnyAsync(r => r.CustomerId == user.Id, ct);
        var now = NowToSecond();
        user.IsActive = false;
        user.SessionsRevokedAt = now;
        user.UpdatedAt = now;
        user.FacebookUrl = null;
        user.GoogleId = null;
        user.AvatarUrl = null;
        if (!hasRentals)
        {
            if (!string.IsNullOrEmpty(user.DrivingLicenseFrontImageUrl)) _storage.DeleteFile(user.DrivingLicenseFrontImageUrl);
            user.DrivingLicenseFrontImageUrl = null;
            user.CitizenId = null;
            user.DrivingLicenseNumber = null;
            user.DrivingLicenseName = null;
            user.DrivingLicenseDob = null;
            user.DrivingLicenseClass = null;
            user.DrivingLicenseExpiry = null;
            user.DrivingLicenseStatus = AuthController.LicenseNone;
            user.Address = null;
            user.Email = null;
            user.IsEmailVerified = false;
        }
        await _context.UserFavoriteVehicles.Where(f => f.UserId == user.Id).ExecuteDeleteAsync(ct);
        await _context.UserTokens.Where(t => t.UserId == user.Id).ExecuteDeleteAsync(ct);
        Audit(user.Id, "ACCOUNT_CLOSED_BY_CUSTOMER", new { Reason = dto.Reason?.Trim() is { Length: > 0 } r ? r[..Math.Min(300, r.Length)] : null, KeptForRentals = hasRentals });
        await _context.SaveChangesAsync(ct);
        return Ok(new
        {
            success = true,
            message = hasRentals
                ? "Đã đóng tài khoản. Hợp đồng và chứng từ của các chuyến đã thuê được cơ sở lưu theo quy định kế toán."
                : "Đã xoá tài khoản cùng giấy tờ và email của bạn."
        });
    }

    // ===================================================================== Xe yêu thích

    [HttpGet("favorites")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> GetFavorites(CancellationToken ct)
    {
        var rows = await _context.UserFavoriteVehicles.AsNoTracking()
            .Where(f => f.UserId == CurrentUserId && f.Vehicle != null && f.Vehicle.IsActive)
            .OrderByDescending(f => f.CreatedAt)
            .Select(f => new { f.VehicleId, f.CreatedAt })
            .ToListAsync(ct);
        return Ok(new { success = true, data = rows });
    }

    [HttpPost("favorites/{vehicleId:int}")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> AddFavorite(int vehicleId, CancellationToken ct)
    {
        if (!await _context.Vehicles.AnyAsync(v => v.Id == vehicleId && v.IsActive, ct))
            return NotFound(new { success = false, message = "Xe không tồn tại hoặc đã ngừng khai thác." });
        if (await _context.UserFavoriteVehicles.AnyAsync(f => f.UserId == CurrentUserId && f.VehicleId == vehicleId, ct))
            return Ok(new { success = true, message = "Xe đã có trong danh sách yêu thích." });
        if (await _context.UserFavoriteVehicles.CountAsync(f => f.UserId == CurrentUserId, ct) >= 50)
            return BadRequest(new { success = false, message = "Danh sách yêu thích tối đa 50 xe." });
        _context.UserFavoriteVehicles.Add(new UserFavoriteVehicle { UserId = CurrentUserId, VehicleId = vehicleId });
        try { await _context.SaveChangesAsync(ct); }
        catch (DbUpdateException) { /* bấm hai lần cùng lúc: chỉ mục duy nhất giữ một dòng */ }
        return Ok(new { success = true, message = "Đã thêm vào xe yêu thích." });
    }

    [HttpDelete("favorites/{vehicleId:int}")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> RemoveFavorite(int vehicleId, CancellationToken ct)
    {
        await _context.UserFavoriteVehicles.Where(f => f.UserId == CurrentUserId && f.VehicleId == vehicleId).ExecuteDeleteAsync(ct);
        return Ok(new { success = true, message = "Đã bỏ khỏi xe yêu thích." });
    }
}

public class ForgotPasswordDto { public string? Email { get; set; } }
public class ResetPasswordWithTokenDto { public string? Token { get; set; } public string NewPassword { get; set; } = string.Empty; }
public class VerifyEmailDto { public string? Code { get; set; } }
public class DeleteAccountDto { public string? Password { get; set; } public string? Reason { get; set; } }
