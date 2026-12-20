using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

[Table("Vehicles")]
public class Vehicle
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(20)]
    public string LicensePlate { get; set; } = string.Empty; // Biển số xe: vd 89A-123.45

    [Required]
    [MaxLength(50)]
    public string Make { get; set; } = string.Empty; // Toyota, Hyundai, Honda, Mazda, VinFast...

    [Required]
    [MaxLength(50)]
    public string Model { get; set; } = string.Empty; // Vios, Accent, City, CX-5, VF8...

    public int Year { get; set; }

    [MaxLength(30)]
    public string Color { get; set; } = string.Empty;

    public int Seats { get; set; } = 5; // 4, 5, 7 chỗ

    [MaxLength(30)]
    public string Transmission { get; set; } = "Tự động"; // Tự động / Số sàn

    [MaxLength(30)]
    public string FuelType { get; set; } = "Xăng"; // Xăng / Dầu / Điện

    public int CurrentOdometerKm { get; set; } // Số km hiện tại

    public int FuelLevelPercent { get; set; } = 100; // Mức nhiên liệu hiện tại (%)

    [Column(TypeName = "decimal(18,2)")]
    public decimal DailyRate { get; set; } // Đơn giá thuê theo ngày (VNĐ)

    [Column(TypeName = "decimal(18,2)")]
    public decimal RequiredDeposit { get; set; } // Tiền cọc bắt buộc (VNĐ)

    // Khấu hao đường thẳng, chỉ cho xe của cơ sở (xe ký gửi là tài sản của chủ xe).
    // Chưa nhập giá mua thì báo cáo lãi lỗ ghi "chưa tính khấu hao" cho xe đó.
    [Column(TypeName = "decimal(18,2)")]
    public decimal? PurchasePrice { get; set; } // Nguyên giá: giá mua cộng chi phí đưa vào sử dụng
    public DateTime? PurchaseDate { get; set; } // Ngày bắt đầu khấu hao
    public int UsefulLifeMonths { get; set; } = 96; // Thời gian khấu hao, mặc định 8 năm
    [Column(TypeName = "decimal(18,2)")]
    public decimal ResidualValue { get; set; } // Giá trị còn lại ước tính khi hết thời gian khấu hao

    [Required]
    public OwnershipType OwnershipType { get; set; } = OwnershipType.Company;

    public int? PartnerId { get; set; }
    [ForeignKey(nameof(PartnerId))]
    public Partner? Partner { get; set; }

    public int? PartnerContractId { get; set; }
    [ForeignKey(nameof(PartnerContractId))]
    public PartnerContract? ActiveContract { get; set; }

    /// <summary>
    /// TRẠNG THÁI VẬT LÝ HIỆN TẠI (Available, Rented, InMaintenance, UnderRepair, Decommissioned).
    /// BẮT BUỘC TÁCH BIỆT KHỎI LỊCH ĐẶT CHỖ TƯƠNG LAI.
    /// </summary>
    [Required]
    public VehiclePhysicalStatus PhysicalStatus { get; set; } = VehiclePhysicalStatus.Available;

    [MaxLength(500)]
    public string? ThumbnailUrl { get; set; }

    public string? ImageUrlsJson { get; set; } // Mảng ảnh {url, group, note, addedAt}; dữ liệu cũ là mảng đường dẫn

    [MaxLength(1000)]
    public string? FeaturesJson { get; set; } // JSON list các tính năng (Màn hình Android, Cam 360, Cảm biến, ETC...)

    [MaxLength(1000)]
    public string? Description { get; set; }

    public bool IsActive { get; set; } = true;

    // Không lưu điểm đánh giá hay số chuyến: số chuyến tính từ đơn đã hoàn tất khi cần (GET /api/vehicles/{id})

    [MaxLength(50)]
    public string? FuelConsumption { get; set; } = "7.0L/100km"; // Mức tiêu hao nhiên liệu

    [MaxLength(255)]
    public string? LocationAddress { get; set; } = "TX. Mỹ Hào, Hưng Yên"; // Vị trí xe

    public bool NoCollateralRequired { get; set; } = true; // Miễn thế chấp

    public bool HasFastDelivery { get; set; } = true; // Giao xe nhanh tận nơi

    public int DiscountPercent { get; set; } = 0; // % giảm giá khuyến mại

    [Column(TypeName = "decimal(18,2)")]
    public decimal? HourlyRate4h { get; set; } // Giá thuê 4 giờ

    [Column(TypeName = "decimal(18,2)")]
    public decimal? HourlyRate8h { get; set; } // Giá thuê 8 giờ

    public bool SupportsSelfDrive { get; set; } = true; // Hỗ trợ tự lái

    public bool SupportsWithDriver { get; set; } = false; // Hỗ trợ có tài xế

    [Timestamp]
    public byte[]? RowVersion { get; set; } // Concurrency control

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }

    // Navigation properties
    public ICollection<Rental> Rentals { get; set; } = new List<Rental>();
    public ICollection<VehicleBlockedSchedule> BlockedSchedules { get; set; } = new List<VehicleBlockedSchedule>();
    public ICollection<VehicleDamage> Damages { get; set; } = new List<VehicleDamage>();
}
