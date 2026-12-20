using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace CarRental.Api.Domain.Entities;

/// <summary>Đánh giá xe của khách: một đơn đã hoàn tất được đánh giá một lần</summary>
[Table("VehicleReviews")]
public class VehicleReview
{
    [Key]
    public int Id { get; set; }

    public int RentalId { get; set; }
    public Rental? Rental { get; set; }

    public int VehicleId { get; set; }
    public Vehicle? Vehicle { get; set; }

    public int CustomerId { get; set; }
    public User? Customer { get; set; }

    /// <summary>1 đến 5 sao</summary>
    public int Rating { get; set; }

    [MaxLength(500)]
    public string? Comment { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>Quản trị ẩn đánh giá vi phạm (lộ thông tin cá nhân, lời lẽ xúc phạm); không xoá để còn dấu vết</summary>
    public DateTime? HiddenAt { get; set; }
    public int? HiddenById { get; set; }
    [MaxLength(200)]
    public string? HiddenReason { get; set; }
}
