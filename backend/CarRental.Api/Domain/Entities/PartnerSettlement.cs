using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

[Table("PartnerSettlements")]
public class PartnerSettlement
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(50)]
    public string SettlementCode { get; set; } = string.Empty; // Mã đối soát: vd DS-202611-001

    [Required]
    public int PartnerId { get; set; }
    [ForeignKey(nameof(PartnerId))]
    public Partner? Partner { get; set; }

    [Required]
    public DateTime PeriodStartDate { get; set; }

    [Required]
    public DateTime PeriodEndDate { get; set; }

    /// <summary>
    /// Tổng doanh thu thuê làm căn cứ (CHỈ TÍNH TIỀN THUÊ XE, TUYỆT ĐỐI LOẠI TRỪ TIỀN CỌC)
    /// </summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal TotalRentalRevenue { get; set; }

    [Column(TypeName = "decimal(5,2)")]
    public decimal RevenueShareRate { get; set; } // Tỷ lệ hưởng: vd 70.00%

    [Column(TypeName = "decimal(18,2)")]
    public decimal SharedAmount { get; set; } // Tiền chia sẻ = TotalRentalRevenue * RevenueShareRate / 100

    [Column(TypeName = "decimal(18,2)")]
    public decimal Deductions { get; set; } // Chi phí khấu trừ hợp lệ có chứng từ

    [Column(TypeName = "decimal(18,2)")]
    public decimal AdvanceAmount { get; set; } = 0; // Đã tạm ứng cho chủ xe trong kỳ

    [Column(TypeName = "decimal(18,2)")]
    public decimal PriorAdjustmentAmount { get; set; } = 0; // Bút toán điều chỉnh từ kỳ trước đã khóa (+ cộng thêm / - trừ đi)

    [Column(TypeName = "decimal(18,2)")]
    public decimal DisputedHoldAmount { get; set; } = 0; // Khoản đang khiếu nại tạm treo chờ đối chiếu

    [Column(TypeName = "decimal(18,2)")]
    public decimal DamageCompensationAmount { get; set; } = 0; // Bồi thường hư hỏng thu của khách trên xe chủ xe, trả lại chủ xe

    [MaxLength(50)]
    public string? OwnerResponseChannel { get; set; } // Kênh chủ xe xác nhận: Zalo, điện thoại, trực tiếp, văn bản; hoặc QuaHan
    public DateTime? OwnerRespondedAt { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal NetPayableAmount { get; set; } // Còn phải thanh toán = SharedAmount - Deductions - AdvanceAmount + PriorAdjustmentAmount - DisputedHoldAmount

    [Required]
    public SettlementStatus Status { get; set; } = SettlementStatus.Draft;

    public bool IsLocked { get; set; } = false; // Đã chốt khóa sổ -> Không cho sửa trực tiếp, chỉ lập bút toán điều chỉnh kỳ sau

    public int? CreatedByUserId { get; set; } // Người lập bảng đối soát (Tách biệt quyền với người duyệt/chi trả)
    [ForeignKey(nameof(CreatedByUserId))]
    public User? CreatedByUser { get; set; }

    public int? ConfirmedByAdminId { get; set; } // Admin duyệt chốt đối soát
    [ForeignKey(nameof(ConfirmedByAdminId))]
    public User? ConfirmedByAdmin { get; set; }

    public DateTime? SentToOwnerAt { get; set; } // Thời điểm gửi bảng kê cho chủ xe kiểm tra
    public DateTime? FeedbackDeadlineAt { get; set; } // Hạn phản hồi (3-5 ngày làm việc)

    [MaxLength(500)]
    public string? OwnerConfirmationNote { get; set; } // Bằng chứng chủ xe xác nhận bảng đối soát

    public string? CalculationSnapshotJson { get; set; } // Ảnh chụp công thức và dữ liệu giao dịch tại thời điểm chốt

    [MaxLength(50)]
    public string PaymentMethodName { get; set; } = "Chuyển khoản ngân hàng"; // Chuyển khoản / Tiền mặt tại quầy

    [MaxLength(500)]
    public string? PaymentVoucherUrl { get; set; } // File ảnh UNC / Phiếu chi

    public DateTime? PaidAt { get; set; }

    public int? PaidByStaffId { get; set; }
    [ForeignKey(nameof(PaidByStaffId))]
    public User? PaidByStaff { get; set; }

    [MaxLength(100)]
    public string? PaymentReceiptReference { get; set; } // Mã giao dịch ngân hàng / chứng từ chi tiền

    [MaxLength(1000)]
    public string? Notes { get; set; }

    /// <summary>Phần âm (khấu trừ lớn hơn phần chủ xe được chia) kết chuyển sang kỳ sau, luôn &lt;= 0</summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal CarryForwardAmount { get; set; } = 0;

    /// <summary>Kỳ đối soát đã nhận khoản kết chuyển này (null = chưa kết chuyển)</summary>
    public int? CarryForwardAppliedInId { get; set; }

    public DateTime? CancelledAt { get; set; }

    [MaxLength(500)]
    public string? CancellationReason { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Navigation properties
    public ICollection<PartnerSettlementDetail> Details { get; set; } = new List<PartnerSettlementDetail>();
    public ICollection<PartnerSettlementDeduction> DeductionItems { get; set; } = new List<PartnerSettlementDeduction>();
    public ICollection<PartnerDisputeRecord> Disputes { get; set; } = new List<PartnerDisputeRecord>();
}

[Table("PartnerSettlementDetails")]
public class PartnerSettlementDetail
{
    [Key]
    public int Id { get; set; }

    [Required]
    public int SettlementId { get; set; }
    [ForeignKey(nameof(SettlementId))]
    public PartnerSettlement? Settlement { get; set; }

    [Required]
    public int RentalId { get; set; }
    [ForeignKey(nameof(RentalId))]
    public Rental? Rental { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal RentalRevenue { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal SharedAmount { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal DeductionAmount { get; set; } = 0;

    [Column(TypeName = "decimal(18,2)")]
    public decimal DamageCredit { get; set; } = 0; // Bồi thường hư hỏng của đơn này trả lại chủ xe

    [MaxLength(255)]
    public string? Notes { get; set; }
}
