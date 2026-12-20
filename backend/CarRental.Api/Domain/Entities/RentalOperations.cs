using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace CarRental.Api.Domain.Entities;

public enum FollowUpKind
{
    /// <summary>Nhân viên gọi, nhắn hoặc gặp khách (xe quá hạn, khách chưa đến, chờ quyết toán)</summary>
    Contact = 1,
    /// <summary>Báo quản trị viên: xe quá hạn lâu, nghi chiếm giữ xe</summary>
    Escalation = 2,
    /// <summary>Quản trị viên quyết định xử lý tiếp: thu hồi xe, báo công an, gia hạn hộ khách...</summary>
    Recovery = 3,
    /// <summary>Khách xin gia hạn từ trang của mình</summary>
    ExtensionRequest = 4,
    /// <summary>Phụ lục gia hạn đã chốt (giờ trả cũ, giờ trả mới, tiền thêm)</summary>
    Extension = 5,
    /// <summary>Hệ thống tự hoàn tất quyết toán khi khách quá hạn phản hồi</summary>
    AutoSettlement = 6,
    /// <summary>Kết quả xử lý khiếu nại phiếu nghiệm thu</summary>
    DisputeResolution = 7
}

/// <summary>
/// Nhật ký xử lý đơn bất thường: mỗi lần liên hệ khách, báo quản trị, quyết định thu hồi, gia hạn, khiếu nại.
/// Ghi thêm, không sửa, không xoá.
/// </summary>
public class RentalFollowUp
{
    [Key]
    public int Id { get; set; }

    public int RentalId { get; set; }
    [ForeignKey(nameof(RentalId))]
    public Rental? Rental { get; set; }

    public FollowUpKind Kind { get; set; }

    /// <summary>Điện thoại, Zalo, Tin nhắn, Trực tiếp, Email, Trang web</summary>
    [MaxLength(30)]
    public string? Channel { get; set; }

    /// <summary>Liên lạc được hay không: Reached, NoAnswer, Refused, Promised</summary>
    [MaxLength(30)]
    public string? Outcome { get; set; }

    [Required, MaxLength(1000)]
    public string Note { get; set; } = string.Empty;

    /// <summary>Khách hẹn trả xe hoặc hẹn liên hệ lại lúc nào</summary>
    public DateTime? PromisedAt { get; set; }

    /// <summary>Gia hạn: giờ trả cũ và mới, số tiền thêm</summary>
    public DateTime? OldEndDate { get; set; }
    public DateTime? NewEndDate { get; set; }
    [Column(TypeName = "decimal(18,2)")]
    public decimal? Amount { get; set; }

    /// <summary>Yêu cầu gia hạn của khách đã được xử lý (gia hạn hoặc từ chối)</summary>
    public DateTime? HandledAt { get; set; }

    public int? CreatedByUserId { get; set; }
    [ForeignKey(nameof(CreatedByUserId))]
    public User? CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public enum CashClosingStatus
{
    Submitted = 1,
    Confirmed = 2,
    Reopened = 3
}

/// <summary>
/// Chốt quỹ tiền mặt cuối ngày của từng nhân viên: số theo sổ, số thực đếm, chênh lệch.
/// Quản trị viên xác nhận đã nhận tiền; đã xác nhận thì giao dịch tiền mặt trong ngày đó bị khoá.
/// </summary>
public class CashShiftClosing
{
    [Key]
    public int Id { get; set; }

    public int StaffId { get; set; }
    [ForeignKey(nameof(StaffId))]
    public User? Staff { get; set; }

    /// <summary>Ngày làm việc theo giờ Việt Nam</summary>
    [Column(TypeName = "date")]
    public DateTime BusinessDate { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal ExpectedCash { get; set; }
    [Column(TypeName = "decimal(18,2)")]
    public decimal CountedCash { get; set; }
    [Column(TypeName = "decimal(18,2)")]
    public decimal Difference { get; set; }
    public int TransactionCount { get; set; }

    [MaxLength(500)]
    public string? Note { get; set; }

    public CashClosingStatus Status { get; set; } = CashClosingStatus.Submitted;
    public DateTime SubmittedAt { get; set; } = DateTime.UtcNow;

    public int? ReviewedByUserId { get; set; }
    [ForeignKey(nameof(ReviewedByUserId))]
    public User? ReviewedBy { get; set; }
    public DateTime? ReviewedAt { get; set; }
    [MaxLength(500)]
    public string? ReviewNote { get; set; }
}
