using System.ComponentModel.DataAnnotations;

namespace CarRental.Api.Domain.Entities;

public enum EmailDelivery
{
    None = 0,    // tài khoản không có email
    Queued = 1,  // chờ gửi
    Sent = 2,
    Failed = 3   // hết số lần thử
}

/// <summary>
/// Thông báo gửi khách về đơn thuê: hiện trong tài khoản, kèm một thư email nếu khách có địa chỉ.
/// Được ghi cùng lần lưu với thay đổi nghiệp vụ, nên không có việc đơn đổi trạng thái mà khách không được báo.
/// </summary>
public class Notification
{
    public int Id { get; set; }

    public int UserId { get; set; }
    public User? User { get; set; }

    public int? RentalId { get; set; }
    public Rental? Rental { get; set; }

    /// <summary>Loại thông báo, như RENTAL_CONFIRMED, SETTLEMENT_SLIP; dùng để không gửi trùng lời nhắc</summary>
    [MaxLength(40)]
    public string Kind { get; set; } = string.Empty;

    [MaxLength(150)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string Body { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ReadAt { get; set; }

    public EmailDelivery EmailStatus { get; set; } = EmailDelivery.None;
    public int EmailAttempts { get; set; }
    public DateTime? EmailedAt { get; set; }

    [MaxLength(300)]
    public string? EmailError { get; set; }
}
