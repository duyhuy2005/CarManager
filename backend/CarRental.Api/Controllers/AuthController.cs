using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;
using CarRental.Api.Services;

namespace CarRental.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;
    private readonly CarRentalDbContext _context;

    private readonly ISecureStorageService _storage;

    public AuthController(IAuthService _authService, CarRentalDbContext context, ISecureStorageService storage)
    {
        this._authService = _authService;
        _context = context;
        _storage = storage;
    }

    private async Task<object> UserDtoAsync(User user) => new
    {
        user.Id,
        user.Username,
        user.FullName,
        user.PhoneNumber,
        user.Email,
        Role = user.Role.ToString(),
        user.Address,
        user.CitizenId,
        user.DrivingLicenseNumber,
        user.DrivingLicenseName,
        user.DrivingLicenseDob,
        user.DrivingLicenseClass,
        user.DrivingLicenseExpiry,
        user.DateOfBirth,
        user.Gender,
        user.AvatarUrl,
        CompletedTripsCount = await _context.Rentals.CountAsync(r => r.CustomerId == user.Id && r.Status == RentalStatus.Completed),
        user.IsPhoneVerified,
        user.IsEmailVerified,
        user.FacebookUrl,
        user.GoogleId,
        user.DrivingLicenseFrontImageUrl,
        user.DrivingLicenseStatus,
        user.RefundBankName,
        user.RefundAccountNumber,
        user.RefundAccountName,
        user.CreatedAt
    };

    // Trạng thái GPLX: khách tự khai thì chỉ "Chờ duyệt"; chỉ nhân viên/Admin xem ảnh và đối chiếu mới đặt "Đã xác thực"
    public const DrivingLicenseStatus LicensePending = DrivingLicenseStatus.Pending;
    public const DrivingLicenseStatus LicenseVerified = DrivingLicenseStatus.Verified;
    public const DrivingLicenseStatus LicenseRejected = DrivingLicenseStatus.Rejected;
    public const DrivingLicenseStatus LicenseNone = DrivingLicenseStatus.None;
    private static string LicenseFolder(int userId) => $"license-photos/{userId}";

    /// <summary>Hạng GPLX được lái ô tô con (đến 9 chỗ) theo Luật Trật tự, an toàn giao thông đường bộ 2024 và hạng cũ còn hiệu lực</summary>
    public static readonly string[] CarLicenceClasses = { "B", "B1", "B2", "C1", "C", "D1", "D2", "D", "BE", "C1E", "CE", "D1E", "D2E", "DE", "E", "FB2", "FC", "FD", "FE" };

    /// <summary>Lý do GPLX chưa dùng được cho chuyến thuê kết thúc lúc rentalEndUtc; null nếu hợp lệ</summary>
    public static string? LicenceProblem(User user, DateTime rentalEndUtc)
    {
        if (user.DrivingLicenseExpiry != null && user.DrivingLicenseExpiry.Value.ToDateTime(TimeOnly.MaxValue) < rentalEndUtc.AddHours(7))
            return $"GPLX hết hạn ngày {user.DrivingLicenseExpiry:dd/MM/yyyy}, trước ngày trả xe. Cập nhật GPLX mới trong hồ sơ.";
        if (!string.IsNullOrEmpty(user.DrivingLicenseClass) && !CarLicenceClasses.Contains(user.DrivingLicenseClass))
            return $"GPLX hạng {user.DrivingLicenseClass} không được lái ô tô con.";
        return null;
    }

    /// <summary>Mật khẩu tối thiểu 8 ký tự, có chữ và số</summary>
    public static string? PasswordProblem(string? password)
    {
        if (string.IsNullOrEmpty(password) || password.Length < 8 || password.Length > 100)
            return "Mật khẩu từ 8 đến 100 ký tự.";
        if (!password.Any(char.IsLetter) || !password.Any(char.IsDigit))
            return "Mật khẩu phải có cả chữ và số.";
        return null;
    }

    public static bool IsValidEmail(string email) =>
        email.Length <= 100 && System.Text.RegularExpressions.Regex.IsMatch(email, @"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$");

    /// <summary>Đổi mật khẩu: cần mật khẩu hiện tại; các phiên đăng nhập cũ hết hiệu lực, trả token mới cho phiên này</summary>
    [Authorize]
    [HttpPut("password")]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("auth")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordDto dto)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        var user = await _context.Users.FindAsync(userId);
        if (user == null || !user.IsActive) return Unauthorized();
        if (string.IsNullOrEmpty(dto.CurrentPassword) || !BCrypt.Net.BCrypt.Verify(dto.CurrentPassword, user.PasswordHash))
            return BadRequest(new { success = false, message = "Mật khẩu hiện tại không đúng." });
        var problem = PasswordProblem(dto.NewPassword);
        if (problem != null) return BadRequest(new { success = false, message = problem });
        if (dto.NewPassword == dto.CurrentPassword)
            return BadRequest(new { success = false, message = "Mật khẩu mới phải khác mật khẩu hiện tại." });

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.NewPassword);
        // Làm tròn xuống giây vì thời điểm cấp token (iat) tính theo giây
        var now = DateTime.UtcNow;
        user.PasswordChangedAt = now.AddTicks(-(now.Ticks % TimeSpan.TicksPerSecond));
        user.UpdatedAt = now;
        _context.AuditLogs.Add(new AuditLog { UserId = user.Id, Action = "PASSWORD_CHANGED", EntityName = "User", EntityId = user.Id, IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(), Timestamp = now });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã đổi mật khẩu. Các thiết bị khác cần đăng nhập lại.", token = _authService.GenerateJwtToken(user) });
    }

    [HttpPost("login")]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("auth")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Username) || string.IsNullOrWhiteSpace(request.Password))
        {
            return BadRequest(new { success = false, message = "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu." });
        }

        var (success, token, user, error) = await _authService.LoginAsync(request.Username.Trim(), request.Password);
        if (!success || user == null || token == null)
            return Unauthorized(new { success = false, message = error ?? "Đăng nhập thất bại." });

        return Ok(new { success = true, token, user = await UserDtoAsync(user) });
    }

    [HttpPost("register")]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("auth")]
    public async Task<IActionResult> Register([FromBody] RegisterDto dto)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(new { success = false, message = "Thông tin không hợp lệ." });
        }

        var (success, user, error) = await _authService.RegisterCustomerAsync(dto);
        if (!success || user == null)
        {
            return BadRequest(new { success = false, message = error });
        }

        var token = _authService.GenerateJwtToken(user);
        return Ok(new
        {
            success = true,
            token,
            user = new
            {
                user.Id,
                user.Username,
                user.FullName,
                user.PhoneNumber,
                user.Email,
                Role = user.Role.ToString(),
                user.Address,
                user.CitizenId,
                user.DrivingLicenseNumber,
                user.DrivingLicenseName,
                user.DrivingLicenseDob,
                user.DrivingLicenseClass,
                user.DrivingLicenseExpiry,
                user.DateOfBirth,
                user.Gender,
                user.AvatarUrl,
                CompletedTripsCount = await _context.Rentals.CountAsync(r => r.CustomerId == user.Id && r.Status == RentalStatus.Completed),
                user.IsPhoneVerified,
                user.IsEmailVerified,
                user.FacebookUrl,
                user.GoogleId,
                user.DrivingLicenseFrontImageUrl,
                user.DrivingLicenseStatus,
                user.CreatedAt
            }
        });
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<IActionResult> GetCurrentUser()
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var userId))
        {
            return Unauthorized();
        }

        var user = await _context.Users.FindAsync(userId);
        if (user == null || !user.IsActive)
        {
            return Unauthorized();
        }

        return Ok(new { success = true, user = await UserDtoAsync(user) });
    }

    /// <summary>Khách khai hoặc xoá tài khoản ngân hàng nhận hoàn cọc (dùng cả khi đã nộp cọc tiền mặt)</summary>
    [Authorize(Roles = "Customer")]
    [HttpPut("profile/refund-account")]
    public async Task<IActionResult> UpdateRefundAccount([FromBody] RefundAccountDto dto)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        var user = await _context.Users.FindAsync(userId);
        if (user == null || !user.IsActive) return Unauthorized();
        var bank = dto.BankName?.Trim();
        var number = dto.AccountNumber?.Replace(" ", "").Trim();
        var holder = dto.AccountName?.Trim().ToUpperInvariant();
        var clear = string.IsNullOrEmpty(bank) && string.IsNullOrEmpty(number) && string.IsNullOrEmpty(holder);
        if (!clear)
        {
            if (string.IsNullOrEmpty(bank) || bank.Length > 100) return BadRequest(new { success = false, message = "Chọn ngân hàng." });
            if (number == null || !System.Text.RegularExpressions.Regex.IsMatch(number, @"^\d{6,19}$")) return BadRequest(new { success = false, message = "Số tài khoản gồm 6 đến 19 chữ số." });
            if (string.IsNullOrEmpty(holder) || holder.Length < 2 || holder.Length > 100) return BadRequest(new { success = false, message = "Nhập tên chủ tài khoản như trên ứng dụng ngân hàng." });
        }
        user.RefundBankName = clear ? null : bank;
        user.RefundAccountNumber = clear ? null : number;
        user.RefundAccountName = clear ? null : holder;
        user.UpdatedAt = DateTime.UtcNow;
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = userId, Action = clear ? "CLEAR_REFUND_ACCOUNT" : "UPDATE_REFUND_ACCOUNT", EntityName = "User", EntityId = userId,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { Bank = bank, Account = clear ? null : CarRental.Api.Infrastructure.Security.SensitiveData.Mask(number) }),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = clear ? "Đã xoá tài khoản nhận hoàn cọc." : "Đã lưu tài khoản nhận hoàn cọc.", user = await UserDtoAsync(user) });
    }

    [Authorize]
    [HttpPut("profile")]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileDto dto)
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var userId)) return Unauthorized();

        var user = await _context.Users.FindAsync(userId);
        if (user == null || !user.IsActive) return Unauthorized();

        var name = dto.FullName?.Trim();
        if (name != null && name.Length > 0 && (name.Length < 2 || name.Length > 100))
            return BadRequest(new { success = false, message = "Họ tên từ 2 đến 100 ký tự." });
        var address = dto.Address?.Trim();
        if (address != null && address.Length > 255)
            return BadRequest(new { success = false, message = "Địa chỉ tối đa 255 ký tự." });
        var gender = dto.Gender?.Trim();
        if (!string.IsNullOrEmpty(gender) && gender is not ("Nam" or "Nữ" or "Khác"))
            return BadRequest(new { success = false, message = "Giới tính chỉ nhận Nam, Nữ hoặc Khác." });
        if (dto.DateOfBirth.HasValue)
        {
            var dob = dto.DateOfBirth.Value.Date;
            var todayVn = DateTime.UtcNow.AddHours(7).Date;
            if (dob > todayVn.AddYears(-16) || dob < todayVn.AddYears(-100))
                return BadRequest(new { success = false, message = "Ngày sinh không hợp lệ." });
            // Ngày sinh dùng để kiểm tra đủ 18 tuổi khi thuê xe tự lái: GPLX đã duyệt thì phải khớp ngày sinh trên GPLX
            if (user.DrivingLicenseStatus == LicenseVerified && user.DrivingLicenseDob != null && user.DrivingLicenseDob.Value.Date != dob)
                return BadRequest(new { success = false, message = $"Ngày sinh phải khớp GPLX đã được duyệt ({user.DrivingLicenseDob:dd/MM/yyyy}). Cần sửa, vui lòng liên hệ cơ sở." });
            user.DateOfBirth = dob;
        }
        if (!string.IsNullOrEmpty(name)) user.FullName = name;
        if (!string.IsNullOrEmpty(gender)) user.Gender = gender;
        if (!string.IsNullOrEmpty(address)) user.Address = address;
        user.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(new
        {
            success = true,
            message = "Cập nhật thông tin thành công.",
            user = new
            {
                user.Id,
                user.Username,
                user.FullName,
                user.PhoneNumber,
                user.Email,
                Role = user.Role.ToString(),
                user.Address,
                user.CitizenId,
                user.DrivingLicenseNumber,
                user.DrivingLicenseName,
                user.DrivingLicenseDob,
                user.DrivingLicenseClass,
                user.DrivingLicenseExpiry,
                user.DateOfBirth,
                user.Gender,
                user.AvatarUrl,
                CompletedTripsCount = await _context.Rentals.CountAsync(r => r.CustomerId == user.Id && r.Status == RentalStatus.Completed),
                user.IsPhoneVerified,
                user.IsEmailVerified,
                user.FacebookUrl,
                user.GoogleId,
                user.DrivingLicenseFrontImageUrl,
                user.DrivingLicenseStatus,
                user.CreatedAt
            }
        });
    }

    [Authorize]
    [HttpPut("profile/phone")]
    public async Task<IActionResult> UpdatePhone([FromBody] UpdatePhoneDto dto)
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var userId)) return Unauthorized();

        var user = await _context.Users.FindAsync(userId);
        if (user == null || !user.IsActive) return Unauthorized();

        if (string.IsNullOrWhiteSpace(dto.PhoneNumber))
            return BadRequest(new { success = false, message = "Số điện thoại không được để trống." });

        var phone = dto.PhoneNumber.Trim();
        if (!System.Text.RegularExpressions.Regex.IsMatch(phone, "^0[0-9]{9}$"))
            return BadRequest(new { success = false, message = "Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0." });
        if (phone != user.PhoneNumber && await _context.Users.AnyAsync(u => u.PhoneNumber == phone && u.Id != user.Id))
            return BadRequest(new { success = false, message = "Số điện thoại này đã được tài khoản khác dùng." });
        // Chưa có gửi mã OTP nên đổi số thì số mới là "chưa xác thực"; nhân viên xác nhận khi gọi lại khách
        if (phone != user.PhoneNumber) { user.IsPhoneVerified = false; user.PhoneVerifiedAt = null; user.PhoneVerifiedById = null; }
        user.PhoneNumber = phone;
        user.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = user.IsPhoneVerified ? "Đã cập nhật số điện thoại." : "Đã cập nhật số điện thoại. Số mới chưa được xác thực.", user.PhoneNumber, user.IsPhoneVerified });
    }

    [Authorize]
    [HttpPut("profile/email")]
    public async Task<IActionResult> UpdateEmail([FromBody] UpdateEmailDto dto)
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var userId)) return Unauthorized();

        var user = await _context.Users.FindAsync(userId);
        if (user == null || !user.IsActive) return Unauthorized();

        if (string.IsNullOrWhiteSpace(dto.Email))
            return BadRequest(new { success = false, message = "Email không được để trống." });

        var email = dto.Email.Trim().ToLowerInvariant();
        if (!IsValidEmail(email))
            return BadRequest(new { success = false, message = "Email không đúng định dạng." });
        if (email != user.Email && await _context.Users.AnyAsync(u => u.Email == email && u.Id != user.Id))
            return BadRequest(new { success = false, message = "Email này đã được tài khoản khác dùng." });
        // Chưa có gửi thư xác thực nên email mới luôn là "chưa xác thực"
        if (email != user.Email) user.IsEmailVerified = false;
        user.Email = email;
        user.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = user.IsEmailVerified ? "Đã cập nhật email." : "Đã cập nhật email. Email mới chưa được xác thực.", user.Email, user.IsEmailVerified });
    }

    [Authorize]
    [HttpPut("profile/social")]
    public async Task<IActionResult> UpdateSocial([FromBody] UpdateSocialDto dto)
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var userId)) return Unauthorized();

        var user = await _context.Users.FindAsync(userId);
        if (user == null || !user.IsActive) return Unauthorized();

        if (dto.FacebookUrl != null) user.FacebookUrl = dto.FacebookUrl.Trim();
        if (dto.GoogleId != null) user.GoogleId = dto.GoogleId.Trim();
        user.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Cập nhật liên kết mạng xã hội thành công.", user.FacebookUrl, user.GoogleId });
    }

    [Authorize]
    [HttpPut("profile/license")]
    public async Task<IActionResult> UpdateLicense([FromBody] UpdateLicenseDto dto)
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var userId)) return Unauthorized();

        var user = await _context.Users.FindAsync(userId);
        if (user == null || !user.IsActive) return Unauthorized();

        var number = dto.DrivingLicenseNumber?.Trim();
        if (!string.IsNullOrEmpty(number) && !System.Text.RegularExpressions.Regex.IsMatch(number, "^[0-9]{12}$"))
            return BadRequest(new { success = false, message = "Số GPLX gồm 12 chữ số (in trên GPLX thẻ PET)." });
        var numberLookup = CarRental.Api.Infrastructure.Security.SensitiveData.Lookup(number);
        if (numberLookup != null && await _context.Users.AnyAsync(u => u.DrivingLicenseNumberLookup == numberLookup && u.Id != user.Id))
            return BadRequest(new { success = false, message = "Số GPLX này đã được tài khoản khác khai báo. Liên hệ cơ sở nếu đây là GPLX của bạn." });

        var changed = false;
        if (!string.IsNullOrEmpty(number) && number != user.DrivingLicenseNumber) { user.DrivingLicenseNumber = number; changed = true; }
        var name = dto.DrivingLicenseName?.Trim();
        if (!string.IsNullOrEmpty(name) && name != user.DrivingLicenseName) { user.DrivingLicenseName = name; changed = true; }
        if (dto.DrivingLicenseDob.HasValue && dto.DrivingLicenseDob != user.DrivingLicenseDob) { user.DrivingLicenseDob = dto.DrivingLicenseDob.Value; changed = true; }
        var licenceClass = dto.DrivingLicenseClass?.Trim().ToUpperInvariant();
        if (!string.IsNullOrEmpty(licenceClass))
        {
            if (!CarLicenceClasses.Contains(licenceClass))
                return BadRequest(new { success = false, message = "Hạng GPLX phải là hạng được lái ô tô con (B, B1, B2, C1, C, D...)." });
            if (licenceClass != user.DrivingLicenseClass) { user.DrivingLicenseClass = licenceClass; changed = true; }
        }
        if (dto.DrivingLicenseExpiry.HasValue)
        {
            var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));
            if (dto.DrivingLicenseExpiry.Value <= today)
                return BadRequest(new { success = false, message = "GPLX đã hết hạn. Cập nhật GPLX còn hạn." });
            if (dto.DrivingLicenseExpiry != user.DrivingLicenseExpiry) { user.DrivingLicenseExpiry = dto.DrivingLicenseExpiry; changed = true; }
        }
        // Ảnh GPLX chỉ nhận qua tải tệp (profile/license-photo), không nhận đường dẫn khách tự gửi.
        // GPLX đã duyệt hoặc bị từ chối mà đổi thông tin thì phải tải lại ảnh để cơ sở đối chiếu lại.
        if (changed)
        {
            var mustReupload = user.DrivingLicenseStatus == LicenseVerified || user.DrivingLicenseStatus == LicenseRejected;
            user.DrivingLicenseStatus = mustReupload || string.IsNullOrEmpty(user.DrivingLicenseFrontImageUrl) ? LicenseNone : LicensePending;
            AuditLicense(user.Id, user.Id, "LICENSE_UPDATED", new { DrivingLicenseNumber = CarRental.Api.Infrastructure.Security.SensitiveData.Mask(user.DrivingLicenseNumber), user.DrivingLicenseName, user.DrivingLicenseStatus });
        }
        user.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(new
        {
            success = true,
            message = !changed ? "Thông tin GPLX không thay đổi."
                : user.DrivingLicenseStatus == LicenseNone ? "Đã lưu GPLX. Tải ảnh mặt trước GPLX để cơ sở đối chiếu và duyệt."
                : "Đã lưu GPLX. Cơ sở sẽ đối chiếu ảnh và duyệt trước khi bạn ký hợp đồng.",
            user.DrivingLicenseNumber,
            user.DrivingLicenseName,
            user.DrivingLicenseDob,
            user.DrivingLicenseClass,
            user.DrivingLicenseExpiry,
            user.DrivingLicenseFrontImageUrl,
            user.DrivingLicenseStatus
        });
    }

    /// <summary>
    /// Danh sách người dùng hệ thống (Admin).
    /// </summary>
    [HttpGet("users")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetAllUsers()
    {
        // Nhân viên chỉ thấy hồ sơ khách (để duyệt GPLX); Admin thấy tất cả
        var staffOnly = !User.IsInRole("Admin");
        var users = await _context.Users
            .AsNoTracking()
            .Where(u => !staffOnly || u.Role == UserRole.Customer)
            .OrderBy(u => u.Role)
            .ThenBy(u => u.Username)
            .Select(u => new
            {
                u.Id,
                u.Username,
                u.FullName,
                u.PhoneNumber,
                u.Email,
                Role = u.Role.ToString(),
                u.Address,
                // Nhân viên chỉ cần 4 số cuối CCCD để đối chiếu khi khách đến quầy; số đầy đủ chỉ quản trị viên xem
                // Cột lưu mã hoá nên che số sau khi đọc (chạy phía ứng dụng), không cắt chuỗi trong SQL
                CitizenId = staffOnly ? CarRental.Api.Infrastructure.Security.SensitiveData.Mask(u.CitizenId) : u.CitizenId,
                u.DrivingLicenseNumber,
                u.DrivingLicenseName,
                u.DrivingLicenseDob,
                u.DrivingLicenseClass,
                u.DrivingLicenseExpiry,
                u.DrivingLicenseStatus,
                HasLicensePhoto = u.DrivingLicenseFrontImageUrl != null && u.DrivingLicenseFrontImageUrl != "",
                u.IsPhoneVerified,
                u.IsActive,
                u.CreatedAt,
                RiskLevel = (int)u.RiskLevel,
                u.RiskNote,
                u.RiskFlaggedAt
            })
            .ToListAsync();

        return Ok(new { success = true, total = users.Count, data = users });
    }

    /// <summary>Khách tải ảnh mặt trước GPLX: lưu thành tệp trong kho bảo mật, hồ sơ chuyển sang chờ duyệt.</summary>
    [Authorize]
    [HttpPost("profile/license-photo")]
    [RequestSizeLimit(12 * 1024 * 1024)]
    public async Task<IActionResult> UploadLicensePhoto(IFormFile? file)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        var user = await _context.Users.FindAsync(userId);
        if (user == null || !user.IsActive) return Unauthorized();
        if (file == null || file.Length == 0) return BadRequest(new { success = false, message = "Chọn ảnh GPLX để tải lên." });
        if (file.Length > 10 * 1024 * 1024) return BadRequest(new { success = false, message = "Ảnh tối đa 10MB." });

        using var buffer = new MemoryStream();
        await file.CopyToAsync(buffer);
        var bytes = buffer.ToArray();
        var ext = RentalsController.DetectImageExtension(bytes);
        if (ext == null) return BadRequest(new { success = false, message = "Ảnh phải là JPG, PNG hoặc WEBP." });

        buffer.Position = 0;
        var (path, _, _) = await _storage.SaveFileAsync(buffer, $"gplx{ext}", LicenseFolder(userId));
        user.DrivingLicenseFrontImageUrl = path;
        user.DrivingLicenseStatus = LicensePending;
        user.UpdatedAt = DateTime.UtcNow;
        AuditLicense(user.Id, user.Id, "LICENSE_PHOTO_UPLOADED", new { path, size = bytes.Length });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã tải ảnh GPLX. Cơ sở sẽ đối chiếu và duyệt trước khi bạn ký hợp đồng.", drivingLicenseStatus = user.DrivingLicenseStatus, hasLicensePhoto = true });
    }

    /// <summary>Xem ảnh GPLX: chính chủ, hoặc nhân viên/Admin.</summary>
    [Authorize]
    [HttpGet("users/{id:int}/license-photo")]
    public async Task<IActionResult> GetLicensePhoto(int id)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        if (userId != id && !User.IsInRole("Admin") && !User.IsInRole("Staff")) return StatusCode(403, new { success = false, message = "Không có quyền xem ảnh GPLX này." });
        var path = await _context.Users.Where(u => u.Id == id).Select(u => u.DrivingLicenseFrontImageUrl).FirstOrDefaultAsync();
        if (string.IsNullOrEmpty(path) || !path.StartsWith(LicenseFolder(id) + "/") || path.Contains("..")) return NotFound(new { success = false, message = "Chưa có ảnh GPLX." });
        var (stream, contentType, _) = await _storage.GetFileStreamAsync(path);
        if (stream == null) return NotFound(new { success = false, message = "Không tìm thấy tệp ảnh." });
        if (userId != id)
        {
            // Ghi lại mỗi lần nhân viên, quản trị mở ảnh GPLX của khách
            AuditLicense(userId, id, "VIEW_LICENSE_PHOTO", new { CustomerId = id });
            await _context.SaveChangesAsync();
        }
        Response.Headers.CacheControl = "private, no-store";
        return File(stream, contentType);
    }

    /// <summary>Nhân viên/Admin đối chiếu ảnh GPLX với thông tin khách khai rồi duyệt hoặc từ chối.</summary>
    [HttpPost("users/{id:int}/license-review")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> ReviewLicense(int id, [FromBody] ReviewLicenseDto dto)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var reviewerId)) return Unauthorized();
        var user = await _context.Users.FindAsync(id);
        if (user == null || user.Role != UserRole.Customer) return NotFound(new { success = false, message = "Không tìm thấy khách hàng." });
        var note = dto.Note?.Trim();
        if (dto.Approve)
        {
            if (string.IsNullOrEmpty(user.DrivingLicenseFrontImageUrl) || string.IsNullOrEmpty(user.DrivingLicenseNumber))
                return BadRequest(new { success = false, message = "Khách chưa có đủ ảnh GPLX và số GPLX nên chưa duyệt được." });
            if (string.IsNullOrEmpty(user.DrivingLicenseClass) || user.DrivingLicenseExpiry == null)
                return BadRequest(new { success = false, message = "Khách chưa khai hạng và ngày hết hạn GPLX nên chưa duyệt được." });
            if (user.DrivingLicenseExpiry.Value <= DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)))
                return BadRequest(new { success = false, message = "GPLX của khách đã hết hạn, không duyệt được." });
            user.DrivingLicenseStatus = LicenseVerified;
        }
        else
        {
            if (string.IsNullOrEmpty(note) || note.Length < 5)
                return BadRequest(new { success = false, message = "Ghi lý do từ chối (ít nhất 5 ký tự) để khách biết cần bổ sung gì." });
            user.DrivingLicenseStatus = LicenseRejected;
        }
        user.UpdatedAt = DateTime.UtcNow;
        AuditLicense(reviewerId, user.Id, dto.Approve ? "LICENSE_APPROVED" : "LICENSE_REJECTED", new { DrivingLicenseNumber = CarRental.Api.Infrastructure.Security.SensitiveData.Mask(user.DrivingLicenseNumber), user.DrivingLicenseName, note });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = dto.Approve ? "Đã duyệt GPLX của khách." : "Đã từ chối GPLX và ghi lý do.", drivingLicenseStatus = user.DrivingLicenseStatus });
    }

    /// <summary>Nhân viên xác nhận SĐT của khách khi gặp trực tiếp (gọi thử vào số đã khai và thấy máy khách đổ chuông)</summary>
    [Authorize(Roles = "Admin,Staff")]
    [HttpPost("users/{id}/verify-phone")]
    public async Task<IActionResult> VerifyCustomerPhone(int id)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var actorId)) return Unauthorized();
        var customer = await _context.Users.FirstOrDefaultAsync(u => u.Id == id && u.Role == UserRole.Customer);
        if (customer == null) return NotFound(new { success = false, message = "Không tìm thấy khách hàng." });
        if (customer.IsPhoneVerified) return Ok(new { success = true, message = "Số điện thoại đã được xác nhận trước đó." });
        customer.IsPhoneVerified = true;
        customer.PhoneVerifiedAt = DateTime.UtcNow;
        customer.PhoneVerifiedById = actorId;
        AuditLicense(actorId, id, "VERIFY_PHONE", new { Phone = CarRental.Api.Infrastructure.Security.SensitiveData.Mask(customer.PhoneNumber) });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã xác nhận số điện thoại của khách." });
    }

    /// <summary>Khách tải bản sao dữ liệu cá nhân của mình (JSON). Không kèm mật khẩu, mã tra cứu hay ảnh giấy tờ.</summary>
    [Authorize(Roles = "Customer")]
    [HttpGet("me/export")]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("auth")]
    public async Task<IActionResult> ExportMyData()
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        var u = await _context.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == userId);
        if (u == null) return Unauthorized();
        var rentals = await _context.Rentals.AsNoTracking().Where(r => r.CustomerId == userId).OrderBy(r => r.CreatedAt)
            .Select(r => new
            {
                r.BookingCode, Vehicle = r.Vehicle != null ? r.Vehicle.Make + " " + r.Vehicle.Model + " " + r.Vehicle.LicensePlate : null,
                Status = r.Status.ToString(), r.StartDate, r.EndDate, r.TotalAmount, r.DepositAmount, r.DeliveryAddress, r.CreatedAt,
                Transactions = r.Transactions.Select(t => new { t.TransactionCode, Type = t.TransactionType.ToString(), t.Amount, t.TransactionTime })
            }).ToListAsync();
        var favorites = await _context.UserFavoriteVehicles.AsNoTracking().Where(f => f.UserId == userId)
            .Select(f => f.Vehicle != null ? f.Vehicle.Make + " " + f.Vehicle.Model : null).ToListAsync();
        var notifications = await _context.Notifications.AsNoTracking().Where(n => n.UserId == userId).OrderByDescending(n => n.CreatedAt).Take(500)
            .Select(n => new { n.Kind, n.Title, n.Body, n.CreatedAt, n.ReadAt }).ToListAsync();
        var payload = new
        {
            ExportedAtUtc = DateTime.UtcNow,
            Account = new
            {
                u.Username, u.FullName, u.PhoneNumber, u.IsPhoneVerified, u.Email, u.IsEmailVerified, u.Address, u.DateOfBirth, u.Gender,
                u.CitizenId, u.DrivingLicenseNumber, u.DrivingLicenseName, u.DrivingLicenseDob, u.DrivingLicenseClass, u.DrivingLicenseExpiry,
                DrivingLicenseStatus = u.DrivingLicenseStatus.ToString(), u.RefundBankName, u.RefundAccountNumber, u.RefundAccountName,
                u.AcceptedTermsAt, u.CreatedAt
            },
            Rentals = rentals,
            FavoriteVehicles = favorites,
            Notifications = notifications
        };
        AuditLicense(userId, userId, "EXPORT_PERSONAL_DATA", new { Rentals = rentals.Count });
        await _context.SaveChangesAsync();
        var json = System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(payload, new System.Text.Json.JsonSerializerOptions { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
        Response.Headers.CacheControl = "no-store";
        return File(json, "application/json", $"du-lieu-ca-nhan-{u.Username}.json");
    }

    private void AuditLicense(int actorId, int customerId, string action, object values)
    {
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = actorId,
            Action = action,
            EntityName = "User",
            EntityId = customerId,
            NewValues = System.Text.Json.JsonSerializer.Serialize(values),
            Timestamp = DateTime.UtcNow
        });
    }

    /// <summary>
    /// Tạo tài khoản nhân viên hoặc quản trị viên (Admin). Khách hàng tự đăng ký.
    /// </summary>
    [HttpPost("users")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateUser([FromBody] CreateUserDto dto)
    {
        if (dto.Role is not (UserRole.Staff or UserRole.Admin))
            return BadRequest(new { success = false, message = "Chỉ tạo tài khoản nhân viên hoặc quản trị viên. Khách hàng tự đăng ký trên trang thuê xe." });
        var username = dto.Username?.Trim().ToLower() ?? "";
        if (!System.Text.RegularExpressions.Regex.IsMatch(username, "^[a-z0-9._]{4,30}$"))
            return BadRequest(new { success = false, message = "Tên đăng nhập 4 đến 30 ký tự, chỉ gồm chữ thường không dấu, số, dấu chấm, gạch dưới." });
        var pwProblem = PasswordProblem(dto.Password);
        if (pwProblem != null) return BadRequest(new { success = false, message = pwProblem });
        if (dto.Password.Contains(username, StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { success = false, message = "Mật khẩu không được chứa tên đăng nhập." });
        var fullName = dto.FullName?.Trim() ?? "";
        if (fullName.Length < 2 || fullName.Length > 100)
            return BadRequest(new { success = false, message = "Nhập họ tên (2 đến 100 ký tự)." });
        var phone = dto.PhoneNumber?.Trim() ?? "";
        if (!System.Text.RegularExpressions.Regex.IsMatch(phone, "^0[0-9]{9}$"))
            return BadRequest(new { success = false, message = "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0." });
        var email = string.IsNullOrWhiteSpace(dto.Email) ? null : dto.Email.Trim().ToLower();
        if (email != null && !IsValidEmail(email))
            return BadRequest(new { success = false, message = "Email không hợp lệ." });
        var citizenId = string.IsNullOrWhiteSpace(dto.CitizenId) ? null : dto.CitizenId.Trim();
        if (citizenId != null && !System.Text.RegularExpressions.Regex.IsMatch(citizenId, "^[0-9]{12}$"))
            return BadRequest(new { success = false, message = "Số CCCD gồm 12 chữ số." });
        var address = string.IsNullOrWhiteSpace(dto.Address) ? null : dto.Address.Trim();
        if (address?.Length > 300) return BadRequest(new { success = false, message = "Địa chỉ tối đa 300 ký tự." });

        if (await _context.Users.AnyAsync(u => u.Username.ToLower() == username))
            return BadRequest(new { success = false, message = $"Tên đăng nhập {username} đã tồn tại." });
        if (await _context.Users.AnyAsync(u => u.PhoneNumber == phone))
            return BadRequest(new { success = false, message = "Số điện thoại này đã có tài khoản." });
        if (email != null && await _context.Users.AnyAsync(u => u.Email == email))
            return BadRequest(new { success = false, message = "Email này đã có tài khoản." });
        var citizenLookup = CarRental.Api.Infrastructure.Security.SensitiveData.Lookup(citizenId);
        if (citizenLookup != null && await _context.Users.AnyAsync(u => u.CitizenIdLookup == citizenLookup))
            return BadRequest(new { success = false, message = "Số CCCD này đã có tài khoản." });

        var now = DateTime.UtcNow;
        var user = new User
        {
            Username = username,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
            FullName = fullName,
            PhoneNumber = phone,
            Email = email,
            Address = address,
            CitizenId = citizenId,
            Role = dto.Role,
            IsActive = true,
            CreatedAt = now
        };
        _context.Users.Add(user);
        await _context.SaveChangesAsync();
        AuditUser("CREATE_USER", user.Id, null, new { user.Username, user.FullName, Role = user.Role.ToString(), user.PhoneNumber, user.Email });
        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = $"Đã tạo tài khoản {user.Username} ({(user.Role == UserRole.Admin ? "quản trị viên" : "nhân viên")}).",
            data = new { user.Id, user.Username, Role = user.Role.ToString() }
        });
    }

    /// <summary>
    /// Khóa / mở khóa tài khoản (Admin), bắt buộc lý do. Không tự khoá mình, không khoá quản trị viên cuối cùng.
    /// </summary>
    public class CustomerRiskDto
    {
        public CustomerRiskLevel Level { get; set; }
        public string? Note { get; set; }
    }

    /// <summary>Đánh dấu khách cần lưu ý (1: cảnh báo nhân viên, 2: không nhận đơn mới) hoặc bỏ đánh dấu (0)</summary>
    [HttpPut("users/{id:int}/risk")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> SetCustomerRisk(int id, [FromBody] CustomerRiskDto dto)
    {
        var user = await _context.Users.FindAsync(id);
        if (user == null) return NotFound(new { success = false, message = "Không tìm thấy tài khoản." });
        if (user.Role != UserRole.Customer) return BadRequest(new { success = false, message = "Chỉ đánh dấu được tài khoản khách hàng." });
        if (!Enum.IsDefined(dto.Level)) return BadRequest(new { success = false, message = "Mức đánh dấu không hợp lệ." });
        var note = dto.Note?.Trim();
        if (dto.Level != CustomerRiskLevel.None && (note == null || note.Length < 10 || note.Length > 500))
            return BadRequest(new { success = false, message = "Ghi lý do đánh dấu (10 đến 500 ký tự), ví dụ đơn nào, chuyện gì." });
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var adminId)) return Unauthorized();

        var old = new { RiskLevel = user.RiskLevel.ToString(), user.RiskNote };
        user.RiskLevel = dto.Level;
        user.RiskNote = dto.Level == CustomerRiskLevel.None ? null : note;
        user.RiskFlaggedAt = dto.Level == CustomerRiskLevel.None ? null : DateTime.UtcNow;
        user.RiskFlaggedByUserId = dto.Level == CustomerRiskLevel.None ? null : adminId;
        user.UpdatedAt = DateTime.UtcNow;
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = adminId, Action = "SET_CUSTOMER_RISK", EntityName = "User", EntityId = user.Id,
            OldValues = System.Text.Json.JsonSerializer.Serialize(old),
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { user.Username, RiskLevel = user.RiskLevel.ToString(), user.RiskNote }),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        return Ok(new
        {
            success = true,
            message = dto.Level switch
            {
                CustomerRiskLevel.None => $"Đã bỏ đánh dấu khách {user.FullName}.",
                CustomerRiskLevel.Warning => $"Đã đánh dấu cần lưu ý: {user.FullName}. Nhân viên sẽ thấy ghi chú khi xử lý đơn của khách này.",
                _ => $"Đã chặn đặt xe mới: {user.FullName}. Đơn đang có vẫn xử lý bình thường."
            }
        });
    }

    [HttpPut("users/{id}/toggle-status")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ToggleUserStatus(int id, [FromBody] UserActionDto? dto)
    {
        var user = await _context.Users.FindAsync(id);
        if (user == null) return NotFound(new { success = false, message = "Không tìm thấy người dùng." });
        var me = CurrentAdminId();
        if (user.Id == me) return BadRequest(new { success = false, message = "Không tự khoá tài khoản của mình." });
        var reason = dto?.Reason?.Trim();
        if (reason == null || reason.Length < 10 || reason.Length > 500)
            return BadRequest(new { success = false, message = "Nhập lý do (10 đến 500 ký tự)." });
        if (user.IsActive && user.Role == UserRole.Admin
            && !await _context.Users.AnyAsync(u => u.Id != user.Id && u.Role == UserRole.Admin && u.IsActive))
            return BadRequest(new { success = false, message = "Đây là quản trị viên cuối cùng còn hoạt động, không khoá được." });

        var before = user.IsActive;
        user.IsActive = !user.IsActive;
        user.UpdatedAt = DateTime.UtcNow;
        AuditUser(user.IsActive ? "UNLOCK_USER" : "LOCK_USER", user.Id, new { IsActive = before }, new { user.Username, user.IsActive, reason });
        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = user.IsActive ? $"Đã mở khoá tài khoản {user.Username}." : $"Đã khoá tài khoản {user.Username}. Phiên đăng nhập của người này hết hiệu lực ngay.",
            data = new { user.Id, user.Username, user.IsActive }
        });
    }

    /// <summary>Đặt mật khẩu tạm cho nhân viên quên mật khẩu (Admin). Mọi phiên cũ hết hiệu lực.</summary>
    [HttpPut("users/{id}/reset-password")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ResetUserPassword(int id, [FromBody] ResetPasswordDto dto)
    {
        var user = await _context.Users.FindAsync(id);
        if (user == null) return NotFound(new { success = false, message = "Không tìm thấy người dùng." });
        if (user.Id == CurrentAdminId()) return BadRequest(new { success = false, message = "Đổi mật khẩu của chính bạn ở trang hồ sơ." });
        if (user.Role == UserRole.Customer) return BadRequest(new { success = false, message = "Khách hàng tự đổi mật khẩu trong hồ sơ." });
        var problem = PasswordProblem(dto.NewPassword);
        if (problem != null) return BadRequest(new { success = false, message = problem });
        var reason = dto.Reason?.Trim();
        if (reason == null || reason.Length < 10 || reason.Length > 500)
            return BadRequest(new { success = false, message = "Nhập lý do (10 đến 500 ký tự)." });

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.NewPassword);
        user.PasswordChangedAt = DateTime.UtcNow;
        user.FailedLoginCount = 0; user.LockoutUntil = null; // quản trị đặt lại mật khẩu thì mở khoá
        user.UpdatedAt = DateTime.UtcNow;
        AuditUser("RESET_USER_PASSWORD", user.Id, null, new { user.Username, reason });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã đặt mật khẩu tạm cho {user.Username}. Báo người này đăng nhập và đổi mật khẩu ngay." });
    }

    /// <summary>Đổi vai trò giữa nhân viên và quản trị viên (Admin). Phiên cũ của người đó hết hiệu lực.</summary>
    [HttpPut("users/{id}/role")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ChangeUserRole(int id, [FromBody] ChangeRoleDto dto)
    {
        var user = await _context.Users.FindAsync(id);
        if (user == null) return NotFound(new { success = false, message = "Không tìm thấy người dùng." });
        if (user.Id == CurrentAdminId()) return BadRequest(new { success = false, message = "Không tự đổi vai trò của mình." });
        if (user.Role is not (UserRole.Staff or UserRole.Admin) || dto.Role is not (UserRole.Staff or UserRole.Admin))
            return BadRequest(new { success = false, message = "Chỉ đổi giữa nhân viên và quản trị viên." });
        if (user.Role == dto.Role) return BadRequest(new { success = false, message = "Vai trò không đổi." });
        var reason = dto.Reason?.Trim();
        if (reason == null || reason.Length < 10 || reason.Length > 500)
            return BadRequest(new { success = false, message = "Nhập lý do (10 đến 500 ký tự)." });
        if (user.Role == UserRole.Admin && !await _context.Users.AnyAsync(u => u.Id != user.Id && u.Role == UserRole.Admin && u.IsActive))
            return BadRequest(new { success = false, message = "Đây là quản trị viên cuối cùng còn hoạt động, không hạ quyền được." });

        var before = user.Role;
        user.Role = dto.Role;
        user.UpdatedAt = DateTime.UtcNow;
        AuditUser("CHANGE_USER_ROLE", user.Id, new { Role = before.ToString() }, new { user.Username, Role = dto.Role.ToString(), reason });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"{user.Username} giờ là {(dto.Role == UserRole.Admin ? "quản trị viên" : "nhân viên")}. Người này cần đăng nhập lại." });
    }

    private int CurrentAdminId() =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : throw new UnauthorizedAccessException();

    private void AuditUser(string action, int userId, object? before, object after) => _context.AuditLogs.Add(new AuditLog
    {
        UserId = CurrentAdminId(),
        Action = action,
        EntityName = "User",
        EntityId = userId,
        OldValues = before == null ? null : System.Text.Json.JsonSerializer.Serialize(before),
        NewValues = System.Text.Json.JsonSerializer.Serialize(after),
        Timestamp = DateTime.UtcNow,
        IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString()
    });
}

public class UserActionDto
{
    public string? Reason { get; set; }
}

public class ResetPasswordDto
{
    public string? NewPassword { get; set; }
    public string? Reason { get; set; }
}

public class ChangeRoleDto
{
    public UserRole Role { get; set; }
    public string? Reason { get; set; }
}

public class CreateUserDto
{
    public string Username { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string? PhoneNumber { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }
    public string? CitizenId { get; set; }
    public string? DrivingLicenseNumber { get; set; }
    public UserRole Role { get; set; } = UserRole.Staff;
}

public class LoginRequest
{
    public string Username { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
}

public class RefundAccountDto
{
    public string? BankName { get; set; }
    public string? AccountNumber { get; set; }
    public string? AccountName { get; set; }
}

public class UpdateProfileDto
{
    public string? FullName { get; set; }
    public DateTime? DateOfBirth { get; set; }
    public string? Gender { get; set; }
    public string? Address { get; set; }
}

public class UpdatePhoneDto
{
    public string PhoneNumber { get; set; } = string.Empty;
}

public class UpdateEmailDto
{
    public string Email { get; set; } = string.Empty;
}

public class UpdateSocialDto
{
    public string? FacebookUrl { get; set; }
    public string? GoogleId { get; set; }
}

public class ReviewLicenseDto
{
    public bool Approve { get; set; }
    public string? Note { get; set; }
}

public class ChangePasswordDto
{
    public string CurrentPassword { get; set; } = string.Empty;
    public string NewPassword { get; set; } = string.Empty;
}

public class UpdateLicenseDto
{
    public string? DrivingLicenseNumber { get; set; }
    public string? DrivingLicenseName { get; set; }
    public DateTime? DrivingLicenseDob { get; set; }
    public string? DrivingLicenseClass { get; set; }
    public DateOnly? DrivingLicenseExpiry { get; set; }
    public string? DrivingLicenseFrontImageUrl { get; set; }
}

