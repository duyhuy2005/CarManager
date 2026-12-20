using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

[Table("PartnerRegistrations")]
public class PartnerRegistration
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(50)]
    public string RegistrationCode { get; set; } = string.Empty; // Mã hồ sơ: DKDT2026110001

    [MaxLength(50)]
    public string RegistrationSource { get; set; } = "Website"; // Nguồn đăng ký: Website, Trực tiếp tại cơ sở Mỹ Hào

    public bool ConfirmNoDisputeOrLien { get; set; } = true; // Cam kết xe không tranh chấp, không kê biên, không hạn chế quyền sử dụng

    public DateTime? RegistrationDocExpiry { get; set; } // Thời hạn giấy đăng ký (nếu có)
    public DateTime? InspectionExpiryDate { get; set; }  // Thời hạn đăng kiểm phương tiện
    public DateTime? InsuranceExpiryDate { get; set; }   // Thời hạn bảo hiểm TNDS / vật chất xe

    // === 1. THÔNG TIN CHỦ XE ===
    [Required]
    [MaxLength(100)]
    public string FullName { get; set; } = string.Empty;

    public DateTime? DateOfBirth { get; set; }

    [Required]
    // Lưu mã hoá AES-GCM (SensitiveData); cột dài hơn số gốc vì chứa chuỗi "enc1:..."
    [MaxLength(200)]
    public string CitizenId { get; set; } = string.Empty; // Số CCCD

    /// <summary>HMAC của số CCCD để kiểm tra trùng và tra cứu; CarRentalDbContext tự điền khi lưu</summary>
    [MaxLength(64)]
    [System.Text.Json.Serialization.JsonIgnore]
    public string? CitizenIdLookup { get; set; }

    public DateTime? CitizenIdIssueDate { get; set; }

    [MaxLength(100)]
    public string? CitizenIdIssuePlace { get; set; }

    [Required]
    [MaxLength(20)]
    public string PhoneNumber { get; set; } = string.Empty;

    [MaxLength(100)]
    public string? Email { get; set; }

    [MaxLength(255)]
    public string? PermanentAddress { get; set; } // Địa chỉ thường trú

    [MaxLength(255)]
    public string? ContactAddress { get; set; } // Địa chỉ liên hệ hiện tại

    [MaxLength(50)]
    public string? BankAccountNumber { get; set; }

    [MaxLength(100)]
    public string? BankName { get; set; }

    [MaxLength(100)]
    public string? BankBranch { get; set; }

    // === 2. THÔNG TIN PHƯƠNG TIỆN ĐĂNG KÝ ===
    [Required]
    [MaxLength(50)]
    public string Make { get; set; } = string.Empty; // Hãng xe (Toyota, Hyundai...)

    [Required]
    [MaxLength(50)]
    public string Model { get; set; } = string.Empty; // Dòng xe (Vios, Accent, CX-5...)

    [MaxLength(50)]
    public string? Variant { get; set; } // Phiên bản (1.5G, Premium...)

    [Required]
    [MaxLength(20)]
    public string LicensePlate { get; set; } = string.Empty; // Biển số xe

    [MaxLength(50)]
    public string? VinNumber { get; set; } // Số khung

    [MaxLength(50)]
    public string? EngineNumber { get; set; } // Số máy

    public int YearOfManufacture { get; set; } = DateTime.UtcNow.Year;

    [MaxLength(30)]
    public string? Color { get; set; }

    public int Seats { get; set; } = 5;

    [MaxLength(30)]
    public string Transmission { get; set; } = "Tự động";

    [MaxLength(30)]
    public string FuelType { get; set; } = "Xăng";

    public int CurrentOdometerKm { get; set; } = 0;

    [Column(TypeName = "decimal(18,2)")]
    public decimal ExpectedRentalPricePerDay { get; set; } = 0; // Giá thuê mong muốn/ngày

    [MaxLength(1000)]
    public string? VehicleDescription { get; set; }

    // === 3. ẢNH XE & GIẤY TỜ PHÁP LÝ (Lưu định danh bảo mật ngoài wwwroot) ===
    [MaxLength(500)]
    public string? FrontPhotoUrl { get; set; } // Ảnh đầu xe

    [MaxLength(500)]
    public string? RearPhotoUrl { get; set; } // Ảnh đuôi xe

    [MaxLength(500)]
    public string? LeftSidePhotoUrl { get; set; } // Ảnh thân trái

    [MaxLength(500)]
    public string? RightSidePhotoUrl { get; set; } // Ảnh thân phải

    [MaxLength(500)]
    public string? InteriorPhotoUrl { get; set; } // Ảnh nội thất

    [MaxLength(500)]
    public string? OdometerPhotoUrl { get; set; } // Ảnh đồng hồ ODO

    [MaxLength(500)]
    public string? EngineBayPhotoUrl { get; set; } // Ảnh khoang máy

    [MaxLength(500)]
    public string? RegistrationDocUrl { get; set; } // Giấy đăng ký xe (Cà-vẹt)

    [MaxLength(500)]
    public string? InspectionCertificateUrl { get; set; } // Giấy chứng nhận kiểm định

    [MaxLength(500)]
    public string? ProofOfOwnershipDocUrl { get; set; } // Giấy ủy quyền / chứng minh quyền khai thác

    [MaxLength(500)]
    public string? InsuranceDocUrl { get; set; } // Giấy tờ bảo hiểm TNDS/vật chất

    // === 4. MONG MUỐN HỢP TÁC & CAM KẾT ===
    [MaxLength(100)]
    public string? ExpectedCooperationDuration { get; set; } // Thời gian hợp tác dự kiến (vd: 1 năm, 6 tháng)

    [MaxLength(1000)]
    public string? SpecialRequests { get; set; } // Yêu cầu riêng của chủ xe

    [MaxLength(1000)]
    public string? Notes { get; set; }

    public bool AgreeTerms { get; set; } = true; // Xác nhận thông tin chính xác & đồng ý cho cơ sở liên hệ
    public bool AgreeDataProcessing { get; set; } = true; // Đồng ý xử lý dữ liệu cá nhân

    // === 5. TIẾN TRÌNH XỬ LÝ & PHÊ DUYỆT ===
    [Required]
    public PartnerRegistrationStatus Status { get; set; } = PartnerRegistrationStatus.Pending;

    public int? AssignedStaffId { get; set; }
    [ForeignKey(nameof(AssignedStaffId))]
    public User? AssignedStaff { get; set; }

    public int? ApprovedByAdminId { get; set; }
    [ForeignKey(nameof(ApprovedByAdminId))]
    public User? ApprovedByAdmin { get; set; }

    [MaxLength(500)]
    public string? RejectionReason { get; set; }

    [MaxLength(500)]
    public string? SupplementNotes { get; set; } // Ghi chú yêu cầu bổ sung

    [Column(TypeName = "decimal(5,2)")]
    public decimal? AgreedCommissionRate { get; set; } // Tỷ lệ hoa hồng thỏa thuận (% chủ xe hưởng)

    // Liên kết sau khi duyệt
    public int? PartnerId { get; set; }
    [ForeignKey(nameof(PartnerId))]
    public Partner? Partner { get; set; }

    public int? VehicleId { get; set; }
    [ForeignKey(nameof(VehicleId))]
    public Vehicle? Vehicle { get; set; }

    public int? PartnerContractId { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
    public DateTime? ApprovedAt { get; set; }
    public DateTime? RejectedAt { get; set; }

    // Navigation properties
    public ICollection<VehicleInspectionRecord> Inspections { get; set; } = new List<VehicleInspectionRecord>();
}
