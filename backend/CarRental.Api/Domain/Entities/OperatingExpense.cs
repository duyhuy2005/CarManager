using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

/// <summary>
/// Khoản tiền cơ sở chi ra: bảo dưỡng, sửa chữa, đăng kiểm, bảo hiểm, chi trả chủ xe ký gửi.
/// Không xoá, không sửa số tiền; ghi sai thì huỷ chứng từ (giữ lại dòng, có lý do) rồi ghi lại.
/// </summary>
[Table("OperatingExpenses")]
public class OperatingExpense
{
    [Key]
    public int Id { get; set; }

    [Required, MaxLength(50)]
    public string ExpenseCode { get; set; } = string.Empty; // CP-202612-XXXX

    public ExpenseCategory Category { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal Amount { get; set; }

    public PaymentMethod PaymentMethod { get; set; } = PaymentMethod.BankTransferManual;

    [Required, MaxLength(100)]
    public string ReferenceCode { get; set; } = string.Empty; // Số hoá đơn, UNC hoặc phiếu chi

    [Required, MaxLength(500)]
    public string Description { get; set; } = string.Empty;

    public int? VehicleId { get; set; }
    [ForeignKey(nameof(VehicleId))]
    public Vehicle? Vehicle { get; set; }

    public int? PartnerSettlementId { get; set; }
    [ForeignKey(nameof(PartnerSettlementId))]
    public PartnerSettlement? PartnerSettlement { get; set; }

    public int? MaintenanceBlockId { get; set; }

    public DateTime ExpenseDate { get; set; } // giờ UTC lúc chi tiền

    public int RecordedByUserId { get; set; }
    [ForeignKey(nameof(RecordedByUserId))]
    public User? RecordedByUser { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? VoidedAt { get; set; }
    public int? VoidedByUserId { get; set; }
    [MaxLength(500)]
    public string? VoidReason { get; set; }
}
