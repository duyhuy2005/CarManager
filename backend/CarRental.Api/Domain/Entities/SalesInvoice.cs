using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

/// <summary>
/// Hoá đơn bán hàng lập trong hệ thống cho một đơn thuê đã hoàn tất. Đây là bản ghi nội bộ, đánh số liên tục,
/// dùng để xuất dữ liệu sang phần mềm hoá đơn điện tử; hệ thống chưa gửi trực tiếp tới cơ quan thuế.
/// Huỷ thì lập hoá đơn mới thay thế, không sửa hoá đơn cũ.
/// </summary>
public class SalesInvoice
{
    [Key]
    public int Id { get; set; }

    [Required, MaxLength(30)]
    public string InvoiceNo { get; set; } = string.Empty; // HD-2026-000001, liên tục theo năm

    public int RentalId { get; set; }
    [ForeignKey(nameof(RentalId))]
    public Rental? Rental { get; set; }

    public DateTime IssuedAt { get; set; } = DateTime.UtcNow;

    [Required, MaxLength(150)]
    public string BuyerName { get; set; } = string.Empty;
    [MaxLength(20)]
    public string? BuyerTaxCode { get; set; }
    [MaxLength(255)]
    public string? BuyerAddress { get; set; }
    [MaxLength(100)]
    public string? BuyerEmail { get; set; }

    [Required, MaxLength(500)]
    public string Description { get; set; } = string.Empty;

    [Column(TypeName = "decimal(18,2)")]
    public decimal AmountBeforeTax { get; set; }
    public int VatRate { get; set; } // phần trăm: 0, 5, 8, 10
    [Column(TypeName = "decimal(18,2)")]
    public decimal VatAmount { get; set; }
    [Column(TypeName = "decimal(18,2)")]
    public decimal TotalAmount { get; set; }

    public SalesInvoiceStatus Status { get; set; } = SalesInvoiceStatus.Issued;
    public DateTime? CancelledAt { get; set; }
    [MaxLength(300)]
    public string? CancelReason { get; set; }

    public int IssuedByUserId { get; set; }
    [ForeignKey(nameof(IssuedByUserId))]
    public User? IssuedByUser { get; set; }
}
