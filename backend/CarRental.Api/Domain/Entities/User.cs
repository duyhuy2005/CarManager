using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

[Table("Users")]
public class User
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(50)]
    public string Username { get; set; } = string.Empty;

    [Required]
    [MaxLength(255)]
    public string PasswordHash { get; set; } = string.Empty;

    [Required]
    [MaxLength(100)]
    public string FullName { get; set; } = string.Empty;

    [Required]
    [MaxLength(20)]
    public string PhoneNumber { get; set; } = string.Empty;

    [MaxLength(100)]
    public string? Email { get; set; }

    [MaxLength(255)]
    public string? Address { get; set; }

    // Lưu mã hoá AES-GCM (SensitiveData); cột dài hơn số gốc vì chứa chuỗi "enc1:..."
    [MaxLength(200)]
    public string? CitizenId { get; set; } // CCCD

    /// <summary>HMAC của số CCCD để kiểm tra trùng và tra cứu; CarRentalDbContext tự điền khi lưu</summary>
    [MaxLength(64)]
    [System.Text.Json.Serialization.JsonIgnore]
    public string? CitizenIdLookup { get; set; }

    // Lưu mã hoá AES-GCM (SensitiveData); cột dài hơn số gốc vì chứa chuỗi "enc1:..."
    [MaxLength(200)]
    public string? DrivingLicenseNumber { get; set; } // Số GPLX

    /// <summary>HMAC của số GPLX để kiểm tra trùng và tra cứu; CarRentalDbContext tự điền khi lưu</summary>
    [MaxLength(64)]
    [System.Text.Json.Serialization.JsonIgnore]
    public string? DrivingLicenseNumberLookup { get; set; }

    [MaxLength(100)]
    public string? DrivingLicenseName { get; set; } // Họ tên trên GPLX

    public DateTime? DrivingLicenseDob { get; set; } // Ngày sinh trên GPLX

    [MaxLength(10)]
    public string? DrivingLicenseClass { get; set; } // Hạng GPLX: B, B1, B2, C1...

    public DateOnly? DrivingLicenseExpiry { get; set; } // Ngày hết hạn GPLX

    public DateTime? DateOfBirth { get; set; }

    [MaxLength(20)]
    public string? Gender { get; set; } // khách tự khai, không đặt sẵn

    [MaxLength(500)]
    public string? AvatarUrl { get; set; }

    public bool IsPhoneVerified { get; set; } = false;

    public bool IsEmailVerified { get; set; } = false;

    /// <summary>Lúc đổi mật khẩu gần nhất: token cấp trước thời điểm này không còn hiệu lực</summary>
    public DateTime? PasswordChangedAt { get; set; }

    /// <summary>Đăng xuất mọi thiết bị: token cấp trước mốc này hết hiệu lực</summary>
    public DateTime? SessionsRevokedAt { get; set; }

    /// <summary>Số lần nhập sai mật khẩu liền nhau; đủ AuthService.MaxFailedLogins thì khoá tạm</summary>
    public int FailedLoginCount { get; set; }

    /// <summary>Khoá đăng nhập đến thời điểm này (UTC); đặt lại mật khẩu qua email hoặc quản trị đặt lại thì mở</summary>
    public DateTime? LockoutUntil { get; set; }

    /// <summary>Lúc khách tích đồng ý điều khoản khi đăng ký (tài khoản cũ hoặc tạo qua Google: null)</summary>
    public DateTime? AcceptedTermsAt { get; set; }

    /// <summary>Nhân viên đối chiếu SĐT với khách khi giao xe (gọi thử hoặc xem máy)</summary>
    public DateTime? PhoneVerifiedAt { get; set; }
    public int? PhoneVerifiedById { get; set; }

    /// <summary>Tài khoản nhận hoàn cọc do khách khai (số tài khoản mã hoá trong CSDL)</summary>
    [MaxLength(100)]
    public string? RefundBankName { get; set; }
    [MaxLength(400)]
    public string? RefundAccountNumber { get; set; }
    [MaxLength(100)]
    public string? RefundAccountName { get; set; }

    /// <summary>Khách cần lưu ý: 0 bình thường, 1 cảnh báo khi đặt đơn, 2 không nhận đơn mới</summary>
    public CustomerRiskLevel RiskLevel { get; set; } = CustomerRiskLevel.None;
    [MaxLength(500)]
    public string? RiskNote { get; set; }
    public DateTime? RiskFlaggedAt { get; set; }
    public int? RiskFlaggedByUserId { get; set; }

    [MaxLength(255)]
    public string? FacebookUrl { get; set; }

    [MaxLength(100)]
    public string? GoogleId { get; set; }

    [MaxLength(500)]
    public string? DrivingLicenseFrontImageUrl { get; set; }

    public DrivingLicenseStatus DrivingLicenseStatus { get; set; } = DrivingLicenseStatus.None;

    [Required]
    public UserRole Role { get; set; } = UserRole.Customer;

    public bool IsActive { get; set; } = true;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }

    // Navigation properties
    public ICollection<Rental> CustomerRentals { get; set; } = new List<Rental>();
    public ICollection<RentalContract> HandledContracts { get; set; } = new List<RentalContract>();
    public ICollection<VehicleHandoverRecord> HandledHandovers { get; set; } = new List<VehicleHandoverRecord>();
    public ICollection<FinancialTransaction> RecordedTransactions { get; set; } = new List<FinancialTransaction>();
    public ICollection<UserFavoriteVehicle> FavoriteVehicles { get; set; } = new List<UserFavoriteVehicle>();
}
