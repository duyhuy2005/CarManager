using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

[Table("VehicleDamages")]
public class VehicleDamage
{
    [Key]
    public int Id { get; set; }

    public int? RentalId { get; set; }
    [ForeignKey(nameof(RentalId))]
    public Rental? Rental { get; set; }

    [Required]
    public int VehicleId { get; set; }
    [ForeignKey(nameof(VehicleId))]
    public Vehicle? Vehicle { get; set; }

    public int? HandoverRecordId { get; set; }
    [ForeignKey(nameof(HandoverRecordId))]
    public VehicleHandoverRecord? HandoverRecord { get; set; }

    [Required]
    [MaxLength(500)]
    public string Description { get; set; } = string.Empty;

    [Required]
    public DamageSeverity SeverityLevel { get; set; } = DamageSeverity.Minor;

    [Column(TypeName = "decimal(18,2)")]
    public decimal EstimatedRepairCost { get; set; } = 0;

    [Column(TypeName = "decimal(18,2)")]
    public decimal ActualRepairCost { get; set; } = 0;

    /// <summary>
    /// Số tiền yêu cầu khách bồi thường (có thể cấn trừ vào tiền cọc)
    /// </summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal CompensationChargedToCustomer { get; set; } = 0;

    [Required]
    public DamageStatus Status { get; set; } = DamageStatus.Reported;

    /// <summary>Số báo giá gara hoặc phiếu đánh giá, bắt buộc với vết từ mức vừa trở lên</summary>
    [MaxLength(100)]
    public string? RepairQuoteRef { get; set; }

    [MaxLength(2000)]
    public string? SecurePhotoPathsJson { get; set; } // Danh sách ảnh chụp hiện trường trong Secure Storage

    public DateTime DiscoveredAt { get; set; } = DateTime.UtcNow;
    public DateTime? ResolvedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
