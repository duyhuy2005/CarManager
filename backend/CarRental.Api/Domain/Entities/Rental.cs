using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

[Table("Rentals")]
public class Rental
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(30)]
    public string BookingCode { get; set; } = string.Empty; // Mã đơn: vd MHR-202611-001

    [Required]
    public int CustomerId { get; set; }
    [ForeignKey(nameof(CustomerId))]
    public User? Customer { get; set; }

    [Required]
    public int VehicleId { get; set; }
    [ForeignKey(nameof(VehicleId))]
    public Vehicle? Vehicle { get; set; }

    /// <summary>
    /// Thời điểm bắt đầu thuê (Tính vào lịch [Start, End))
    /// </summary>
    [Required]
    public DateTime StartDate { get; set; }

    /// <summary>
    /// Thời điểm kết thúc thuê (Không tính điểm cuối theo quy ước nửa mở [Start, End))
    /// </summary>
    [Required]
    public DateTime EndDate { get; set; }

    [Required]
    public DeliveryMethod DeliveryMethod { get; set; } = DeliveryMethod.SelfPickup;

    [MaxLength(255)]
    public string? DeliveryAddress { get; set; }

    [Column(TypeName = "decimal(6,2)")]
    public decimal DeliveryDistanceKm { get; set; } = 0; // Ước tính từ cơ sở Mỹ Hào, cảnh báo nếu > 20km

    [Column(TypeName = "decimal(18,2)")]
    public decimal DeliveryFee { get; set; } = 0;

    public int RentalDays { get; set; } = 1;

    [Column(TypeName = "decimal(18,2)")]
    public decimal DailyRateSnapshot { get; set; } // Đơn giá ngày tại thời điểm chốt đơn

    [Column(TypeName = "decimal(18,2)")]
    public decimal BaseRentalFee { get; set; } // Tiền thuê = RentalDays * DailyRateSnapshot (Doanh thu chính)

    /// <summary>
    /// Tiền đặt cọc bắt buộc.
    /// LƯU Ý NGHIỆP VỤ: KHOẢN PHẢI HOÀN/ĐỐI TRỪ, KHÔNG ĐƯỢC TÍNH VÀO DOANH THU.
    /// </summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal DepositAmount { get; set; }

    /// <summary>
    /// Tổng tiền thuê ban đầu dự kiến (BaseRentalFee + DeliveryFee)
    /// </summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal TotalAmount { get; set; }

    [MaxLength(30)]
    public string ServiceMode { get; set; } = "SelfDrive"; // SelfDrive (Tự lái) hoặc WithDriver (Có tài xế)

    public bool AddOnPassengerInsurance { get; set; } = false; // Bảo hiểm chuyến đi

    public bool AddOnChildSeat { get; set; } = false; // Ghế trẻ em

    public int AddOnExtendedDistanceKm { get; set; } = 0; // Gói tăng giới hạn km

    [Column(TypeName = "decimal(18,2)")]
    public decimal InsuranceFee { get; set; } = 0; // Phí bảo hiểm phụ trợ

    [Column(TypeName = "decimal(18,2)")]
    public decimal ExtraServiceFee { get; set; } = 0; // Ghế trẻ em, gói thêm km



    [Column(TypeName = "decimal(18,2)")]
    public decimal TotalPenaltyAmount { get; set; } = 0; // Tổng tiền phạt khi trả xe

    [Column(TypeName = "decimal(18,2)")]
    public decimal DepositRefundAmount { get; set; } = 0; // Số tiền cọc hoàn lại

    [Column(TypeName = "decimal(18,2)")]
    public decimal DepositDeductedAmount { get; set; } = 0; // Số tiền cọc bị trừ vào phí phạt

    public bool IsDepositRefunded { get; set; } = false; // Đã hoàn tất hoàn trả cọc

    // === FINANCIAL SNAPSHOTTING CHO XE ĐỐI TÁC (Bảo toàn lịch sử kế toán) ===
    public bool IsPartnerVehicle { get; set; } = false;

    public int? PartnerId { get; set; }
    [ForeignKey(nameof(PartnerId))]
    public Partner? Partner { get; set; }

    public int? PartnerContractId { get; set; }
    [ForeignKey(nameof(PartnerContractId))]
    public PartnerContract? PartnerContract { get; set; }

    /// <summary>
    /// Snapshot tỷ lệ hoa hồng chủ xe được hưởng (%) tại thời điểm phát sinh/chốt đơn
    /// </summary>
    [Column(TypeName = "decimal(5,2)")]
    public decimal? PartnerCommissionRateSnapshot { get; set; }

    /// <summary>
    /// Tiền chia sẻ cho chủ xe = BaseRentalFee * PartnerCommissionRateSnapshot / 100
    /// </summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal PartnerShareAmount { get; set; } = 0;

    /// <summary>
    /// Tiền cơ sở giữ lại = BaseRentalFee - PartnerShareAmount
    /// </summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal CompanyShareAmount { get; set; } = 0;

    /// <summary>
    /// Đã được gom vào kỳ đối soát quyết toán với chủ xe chưa
    /// </summary>
    public bool IsSettledWithPartner { get; set; } = false;

    [Required]
    public RentalStatus Status { get; set; } = RentalStatus.PendingConfirmation;

    [MaxLength(1000)]
    public string? CustomerNotes { get; set; }

    [MaxLength(1000)]
    public string? StaffNotes { get; set; }

    [MaxLength(500)]
    public string? RejectionReason { get; set; }

    /// <summary>Hạn đặt cọc của đơn đã duyệt; quá hạn mà khách chưa cọc, chưa báo chuyển khoản thì đơn tự huỷ</summary>
    public DateTime? DepositDueAt { get; set; }

    /// <summary>Khách chọn đóng cọc tiền mặt tại cơ sở. Chỉ để nhân viên biết mà chờ: chưa có tiền nên đơn vẫn tự huỷ khi quá hạn đặt cọc</summary>
    public DateTime? DepositCashRequestedAt { get; set; }

    /// <summary>Khách báo đã chuyển khoản cọc (chờ nhân viên đối chiếu sao kê rồi mới ghi nhận giao dịch cọc)</summary>
    public DateTime? DepositReportedAt { get; set; }

    [MaxLength(100)]
    public string? DepositReportReference { get; set; }

    /// <summary>Ảnh biên lai chuyển khoản cọc khách tải lên khi báo đã chuyển (lưu ngoài thư mục web)</summary>
    [MaxLength(300)]
    public string? DepositProofPath { get; set; }

    /// <summary>Khách báo đã trả tiền thuê, chờ nhân viên xác nhận. Tiền chỉ vào sổ khi nhân viên ghi nhận</summary>
    public DateTime? RentReportedAt { get; set; }

    /// <summary>Khách báo trả tiền thuê bằng tiền mặt (true) hay chuyển khoản (false)</summary>
    public bool RentReportedCash { get; set; } = false;

    /// <summary>Đơn đóng khi khách đã báo chuyển cọc nhưng nhân viên chưa đối chiếu sao kê: phải kiểm tra và hoàn tiền nếu đã nhận</summary>
    public bool DepositReconcilePending { get; set; } = false;

    /// <summary>Tỷ lệ phí huỷ (0–1) chốt tại thời điểm huỷ, dùng khi đối chiếu thấy tiền cọc</summary>
    [Column(TypeName = "decimal(5,4)")]
    public decimal CancelFeeRate { get; set; } = 0;

    /// <summary>Hạn khách xác nhận phiếu nghiệm thu; quá hạn mà không khiếu nại thì hệ thống tự hoàn tất theo phiếu</summary>
    public DateTime? SettlementDueAt { get; set; }

    /// <summary>Khách khiếu nại phiếu nghiệm thu: lúc nào, lý do, và kết quả xử lý</summary>
    public DateTime? SettlementDisputedAt { get; set; }
    [MaxLength(500)]
    public string? SettlementDisputeReason { get; set; }
    public DateTime? DisputeResolvedAt { get; set; }
    public int? DisputeResolvedByUserId { get; set; }
    [MaxLength(500)]
    public string? DisputeResolution { get; set; }

    /// <summary>Khách báo đã trả xe tại bãi</summary>
    public DateTime? ReturnNotifiedAt { get; set; }

    /// <summary>Xe quá hạn đã được báo quản trị viên</summary>
    public DateTime? OverdueEscalatedAt { get; set; }

    /// <summary>Nhân viên phụ trách đơn</summary>
    public int? AssignedStaffId { get; set; }
    [ForeignKey(nameof(AssignedStaffId))]
    public User? AssignedStaff { get; set; }

    [Timestamp]
    public byte[]? RowVersion { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ConfirmedAt { get; set; }
    public DateTime? DepositedAt { get; set; }
    public DateTime? StartedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public DateTime? CancelledAt { get; set; }

    // Navigation properties
    public RentalContract? Contract { get; set; }
    public ICollection<VehicleHandoverRecord> HandoverRecords { get; set; } = new List<VehicleHandoverRecord>();
    public ICollection<FinancialTransaction> Transactions { get; set; } = new List<FinancialTransaction>();
    public ICollection<VehicleDamage> Damages { get; set; } = new List<VehicleDamage>();
    public ICollection<RentalFollowUp> FollowUps { get; set; } = new List<RentalFollowUp>();
}
