using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

[Table("VehicleHandoverRecords")]
public class VehicleHandoverRecord
{
    [Key]
    public int Id { get; set; }

    [Required]
    public int RentalId { get; set; }
    [ForeignKey(nameof(RentalId))]
    public Rental? Rental { get; set; }

    [Required]
    public HandoverType HandoverType { get; set; } = HandoverType.Delivery;

    [Required]
    public DateTime HandoverTime { get; set; }

    public int? StaffId { get; set; }
    [ForeignKey(nameof(StaffId))]
    public User? Staff { get; set; }

    [Required]
    [MaxLength(100)]
    public string RecipientName { get; set; } = string.Empty;

    [Required]
    [MaxLength(20)]
    public string RecipientPhone { get; set; } = string.Empty;

    public int OdometerKm { get; set; } // Số km thực tế trên công-tơ-mét

    public int FuelLevelPercent { get; set; } = 100; // Mức nhiên liệu % thực tế

    [MaxLength(1000)]
    public string VehicleConditionNote { get; set; } = string.Empty; // Vỏ xe, đèn, gương, lốp, nội thất

    [MaxLength(500)]
    public string? IncludedAccessories { get; set; } // Giấy tờ gốc/bản sao, lốp dự phòng, tẩu sạc, chìa khóa sơ cua...

    [MaxLength(500)]
    public string? StaffSignatureNote { get; set; }

    [MaxLength(500)]
    public string? CustomerSignatureNote { get; set; }

    // 5 ảnh chụp kiểm tra xe (trước khi giao hoặc khi nhận trả xe)
    [MaxLength(500)]
    public string? FrontImageUrl { get; set; } // Ảnh đầu xe

    [MaxLength(500)]
    public string? RearImageUrl { get; set; } // Ảnh đuôi xe

    [MaxLength(500)]
    public string? LeftSideImageUrl { get; set; } // Ảnh sườn trái

    [MaxLength(500)]
    public string? RightSideImageUrl { get; set; } // Ảnh sườn phải

    [MaxLength(500)]
    public string? DashboardImageUrl { get; set; } // Ảnh mặt đồng hồ (công tơ mét & nhiên liệu)

    // Chi tiết phạt và phụ phí khi nghiệm thu trả xe
    public int ExcessKm { get; set; } = 0; // Km vượt mức

    [Column(TypeName = "decimal(18,2)")]
    public decimal ExcessKmPenalty { get; set; } = 0;

    public int FuelShortagePercent { get; set; } = 0; // Nhiên liệu thiếu (%)

    [Column(TypeName = "decimal(18,2)")]
    public decimal FuelPenalty { get; set; } = 0;

    public int LateHours { get; set; } = 0; // Trễ giờ (tiếng)

    [Column(TypeName = "decimal(18,2)")]
    public decimal LatePenalty { get; set; } = 0;

    [Column(TypeName = "decimal(18,2)")]
    public decimal CleaningPenalty { get; set; } = 0; // Phí vệ sinh rửa xe

    [Column(TypeName = "decimal(18,2)")]
    public decimal DamagePenalty { get; set; } = 0; // Phí đền bù trầy xước/hư hỏng

    [Column(TypeName = "decimal(18,2)")]
    public decimal TotalPenalty { get; set; } = 0; // Tổng tiền phạt phụ phí

    public DateTime? CustomerConfirmedAt { get; set; } // Khách hàng xác nhận kiểm tra bàn giao

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
