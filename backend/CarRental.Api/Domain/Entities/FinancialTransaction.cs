using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

[Table("FinancialTransactions")]
public class FinancialTransaction
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(50)]
    public string TransactionCode { get; set; } = string.Empty; // Mã GD: vd TX-202611-001

    [Required]
    public int RentalId { get; set; }
    [ForeignKey(nameof(RentalId))]
    public Rental? Rental { get; set; }

    [Required]
    public TransactionType TransactionType { get; set; } // Phân loại: Tiền thuê, Tiền cọc, Hoàn cọc, v.v.

    /// <summary>
    /// Số tiền giao dịch (VNĐ)
    /// </summary>
    [Column(TypeName = "decimal(18,2)")]
    public decimal Amount { get; set; }

    [Required]
    public PaymentMethod PaymentMethod { get; set; } = PaymentMethod.Cash; // Tiền mặt hoặc Chuyển khoản ghi nhận thủ công

    [MaxLength(100)]
    public string? ReferenceCode { get; set; } // Mã tham chiếu ủy nhiệm chi / biên nhận viết tay

    [MaxLength(500)]
    public string? Notes { get; set; }

    public int? RecordedByStaffId { get; set; }
    [ForeignKey(nameof(RecordedByStaffId))]
    public User? RecordedByStaff { get; set; }

    public DateTime TransactionTime { get; set; } = DateTime.UtcNow;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>Huỷ giao dịch ghi sai: dòng vẫn giữ trong sổ nhưng không còn tính (bộ lọc chung bỏ qua dòng đã huỷ)</summary>
    public DateTime? VoidedAt { get; set; }
    public int? VoidedByUserId { get; set; }
    [MaxLength(500)]
    public string? VoidReason { get; set; }
}
