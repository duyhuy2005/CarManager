using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace CarRental.Api.Domain.Entities;

public enum ShiftHandoverStatus
{
    Pending = 1,   // Người giao đã lập, chờ người nhận ca xác nhận
    Accepted = 2,  // Người nhận đã nhận: các đơn chuyển sang người nhận phụ trách
    Rejected = 3,  // Người nhận không nhận (thiếu chìa khoá, giấy tờ, sai số liệu...), có lý do; quản trị được báo
    Cancelled = 4  // Người giao huỷ khi chưa ai nhận
}

/// <summary>
/// Bàn giao ca giữa hai nhân viên: danh sách đơn đang phụ trách chuyển sang người nhận, kèm ghi chú việc dở,
/// tình hình chung lúc giao (đơn chờ duyệt, xe quá hạn, giao trả trong ngày) và trạng thái chốt quỹ tiền mặt.
/// Chỉ khi người nhận bấm Nhận ca thì người phụ trách các đơn mới đổi.
/// </summary>
public class ShiftHandover
{
    [Key]
    public int Id { get; set; }

    [Required, MaxLength(30)]
    public string HandoverCode { get; set; } = string.Empty;

    public int FromStaffId { get; set; }
    [ForeignKey(nameof(FromStaffId))]
    public User? FromStaff { get; set; }

    public int ToStaffId { get; set; }
    [ForeignKey(nameof(ToStaffId))]
    public User? ToStaff { get; set; }

    /// <summary>Việc dở, chìa khoá và giấy tờ xe đang giữ, lưu ý cho ca sau</summary>
    [Required, MaxLength(1000)]
    public string Note { get; set; } = string.Empty;

    /// <summary>Tình hình chung lúc giao (JSON nhỏ: số đơn chờ duyệt, xe quá hạn, giao/trả hôm nay, quỹ đã chốt chưa)</summary>
    [MaxLength(2000)]
    public string? SummaryJson { get; set; }

    /// <summary>Người giao đã chốt quỹ tiền mặt ngày làm việc lúc lập bàn giao</summary>
    public bool CashClosed { get; set; }

    public ShiftHandoverStatus Status { get; set; } = ShiftHandoverStatus.Pending;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? RespondedAt { get; set; }

    /// <summary>Ghi chú của người nhận; bắt buộc khi không nhận</summary>
    [MaxLength(500)]
    public string? ResponseNote { get; set; }

    public ICollection<ShiftHandoverItem> Items { get; set; } = new List<ShiftHandoverItem>();
}

/// <summary>Một đơn thuê trong bàn giao ca</summary>
public class ShiftHandoverItem
{
    [Key]
    public int Id { get; set; }

    public int ShiftHandoverId { get; set; }
    [ForeignKey(nameof(ShiftHandoverId))]
    public ShiftHandover? ShiftHandover { get; set; }

    public int RentalId { get; set; }
    [ForeignKey(nameof(RentalId))]
    public Rental? Rental { get; set; }

    /// <summary>Trạng thái đơn lúc giao, để đối chiếu nếu đơn thay đổi trước khi người nhận nhận ca</summary>
    [Required, MaxLength(30)]
    public string StatusAtHandover { get; set; } = string.Empty;

    /// <summary>Việc còn dở của riêng đơn này</summary>
    [MaxLength(500)]
    public string? Note { get; set; }

    /// <summary>Đã chuyển người phụ trách sang người nhận khi nhận ca (false: đơn đã đóng hoặc đã đổi người trước đó)</summary>
    public bool Transferred { get; set; }
}
