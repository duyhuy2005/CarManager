using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

/// <summary>
/// Phụ lục Hợp đồng hợp tác (Bộ 05 Phụ lục tiêu chuẩn + Phụ lục sửa đổi giá/tỷ lệ chia theo Điều 11)
/// </summary>
[Table("PartnerContractAppendices")]
public class PartnerContractAppendix
{
    [Key]
    public int Id { get; set; }

    [Required]
    public int PartnerContractId { get; set; }
    [ForeignKey(nameof(PartnerContractId))]
    public PartnerContract? PartnerContract { get; set; }

    public int? VehicleId { get; set; }
    [ForeignKey(nameof(VehicleId))]
    public Vehicle? Vehicle { get; set; }

    [Required]
    [MaxLength(50)]
    public string AppendixCode { get; set; } = string.Empty; // Ví dụ: PL01-HDHT-202611-001

    [Required]
    public ContractAppendixType AppendixType { get; set; } = ContractAppendixType.VehicleHandover;

    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty; // Phụ lục 01 – Thông tin xe và biên bản bàn giao

    [Required]
    public string ContentSummary { get; set; } = string.Empty; // Nội dung chi tiết hoặc JSON cấu trúc bảng giá/biên bản

    // Dành cho Phụ lục sửa đổi tỷ lệ chia / bảng giá (Điều 11 & Mục 6)
    [Column(TypeName = "decimal(5,2)")]
    public decimal? PreviousCommissionRate { get; set; }

    [Column(TypeName = "decimal(5,2)")]
    public decimal? NewCommissionRate { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal? PreviousWeekdayRate { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal? NewWeekdayRate { get; set; }

    public DateTime EffectiveDate { get; set; } = DateTime.UtcNow;

    public bool IsConfirmedByBothParties { get; set; } = true;

    [MaxLength(500)]
    public string? OwnerConfirmationEvidence { get; set; } // Bằng chứng hai bên ký xác nhận phụ lục

    [MaxLength(500)]
    public string? DocumentUrl { get; set; }

    public int? CreatedByAdminId { get; set; }
    [ForeignKey(nameof(CreatedByAdminId))]
    public User? CreatedByAdmin { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>
/// Khoản khấu trừ chi phí có căn cứ và chứng từ bắt buộc trong bảng đối soát (Điều 6, Điều 8 & Mục 6)
/// </summary>
[Table("PartnerSettlementDeductions")]
public class PartnerSettlementDeduction
{
    [Key]
    public int Id { get; set; }

    [Required]
    public int SettlementId { get; set; }
    [ForeignKey(nameof(SettlementId))]
    public PartnerSettlement? Settlement { get; set; }

    public int? VehicleId { get; set; }
    [ForeignKey(nameof(VehicleId))]
    public Vehicle? Vehicle { get; set; }

    [Required]
    public DeductionCategory Category { get; set; } = DeductionCategory.PeriodicMaintenance;

    [Required]
    [MaxLength(255)]
    public string Description { get; set; } = string.Empty; // Nội dung khoản trừ

    [Required]
    [MaxLength(255)]
    public string ContractualBasis { get; set; } = string.Empty; // Căn cứ hợp đồng (vd: Điều 6.1 & Phụ lục 03 - Bảo dưỡng định kỳ)

    [Column(TypeName = "decimal(18,2)")]
    public decimal Amount { get; set; } // Số tiền khấu trừ (hoặc số âm nếu là bút toán cộng bù kỳ trước)

    [Required]
    [MaxLength(150)]
    public string VoucherReference { get; set; } = string.Empty; // Số hóa đơn / biên lai / chứng từ bắt buộc

    [MaxLength(500)]
    public string? VoucherDocumentUrl { get; set; } // Ảnh chụp hóa đơn/báo giá đính kèm

    public bool IsOwnerApproved { get; set; } = true;

    public int? CreatedByUserId { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>
/// Hồ sơ Sự cố, Tai nạn, Hư hỏng hoặc Vi phạm giao thông (Phạt nguội) trên xe đối tác (Điều 7)
/// </summary>
[Table("PartnerVehicleIncidents")]
public class PartnerVehicleIncident
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(50)]
    public string IncidentCode { get; set; } = string.Empty; // SC-202611-001

    [Required]
    public int PartnerId { get; set; }
    [ForeignKey(nameof(PartnerId))]
    public Partner? Partner { get; set; }

    [Required]
    public int VehicleId { get; set; }
    [ForeignKey(nameof(VehicleId))]
    public Vehicle? Vehicle { get; set; }

    public int? RentalId { get; set; } // Đơn thuê liên quan (để xác định ai điều khiển xe lúc vi phạm/tai nạn)
    [ForeignKey(nameof(RentalId))]
    public Rental? Rental { get; set; }

    [Required]
    public PartnerIncidentType IncidentType { get; set; } = PartnerIncidentType.TrafficAccident;

    public DateTime OccurredAt { get; set; } = DateTime.UtcNow;
    public DateTime? OwnerNotifiedAt { get; set; } // Bằng chứng đã thông báo cho chủ xe đúng hạn (Điều 7.1)

    [Required]
    [MaxLength(1000)]
    public string Summary { get; set; } = string.Empty;

    [MaxLength(100)]
    public string ResponsibleParty { get; set; } = "Khách thuê"; // Khách thuê | Bảo hiểm | Cơ sở | Chủ xe | Chưa xác định

    [Column(TypeName = "decimal(18,2)")]
    public decimal EstimatedTotalLoss { get; set; } = 0;

    [Column(TypeName = "decimal(18,2)")]
    public decimal InsuranceCoveredAmount { get; set; } = 0; // Phần bảo hiểm chi trả

    [Column(TypeName = "decimal(18,2)")]
    public decimal InsuranceDeductibleAmount { get; set; } = 0; // Khoản miễn thường bảo hiểm

    [Column(TypeName = "decimal(18,2)")]
    public decimal CustomerCompensatedAmount { get; set; } = 0; // Phần khách thuê bồi thường

    [Column(TypeName = "decimal(18,2)")]
    public decimal OwnerLiabilityAmount { get; set; } = 0; // Phần chủ xe chịu (chỉ khấu trừ khi có chứng từ hợp lệ)

    [MaxLength(500)]
    public string? EvidenceReference { get; set; } // Biên bản CSGT, giám định bảo hiểm, hình ảnh hiện trường

    [MaxLength(50)]
    public string Status { get; set; } = "Open"; // Open | Investigating | Resolved

    public int? CreatedByUserId { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>
/// Hồ sơ Khiếu nại, Thắc mắc & Giải quyết tranh chấp đối soát / hợp đồng (Điều 9 & Điều 12)
/// </summary>
[Table("PartnerDisputeRecords")]
public class PartnerDisputeRecord
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(50)]
    public string DisputeCode { get; set; } = string.Empty; // KN-202611-001

    [Required]
    public int PartnerId { get; set; }
    [ForeignKey(nameof(PartnerId))]
    public Partner? Partner { get; set; }

    public int? SettlementId { get; set; }
    [ForeignKey(nameof(SettlementId))]
    public PartnerSettlement? Settlement { get; set; }

    public int? PartnerContractId { get; set; }
    [ForeignKey(nameof(PartnerContractId))]
    public PartnerContract? PartnerContract { get; set; }

    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [Required]
    [MaxLength(1500)]
    public string OwnerReason { get; set; } = string.Empty; // Nội dung phản hồi/khiếu nại của chủ xe

    [Column(TypeName = "decimal(18,2)")]
    public decimal DisputedAmount { get; set; } = 0; // Số tiền đang tranh chấp tạm giữ (khoản không tranh chấp vẫn trả đúng hạn)

    [Required]
    public PartnerDisputeStatus Status { get; set; } = PartnerDisputeStatus.Open;

    [MaxLength(1500)]
    public string? FacilityResponse { get; set; } // Giải trình và tài liệu đối chiếu của cơ sở Mỹ Hào

    [MaxLength(1500)]
    public string? ResolutionMinutes { get; set; } // Biên bản thống nhất giữa hai bên (Điều 12.2)

    [Column(TypeName = "decimal(18,2)")]
    public decimal AgreedAdjustmentNextPeriod { get; set; } = 0; // Số tiền thống nhất điều chỉnh vào kỳ đối soát tiếp theo

    public DateTime ReportedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ResponseDeadlineAt { get; set; } // Hạn phản hồi xử lý
    public DateTime? ResolvedAt { get; set; }

    public int? HandledByAdminId { get; set; }
}
