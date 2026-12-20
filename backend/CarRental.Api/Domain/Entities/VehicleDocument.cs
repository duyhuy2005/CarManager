using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace CarRental.Api.Domain.Entities;

public enum VehicleDocumentType
{
    Inspection = 1,      // Giấy chứng nhận kiểm định (đăng kiểm)
    CivilInsurance = 2,  // Bảo hiểm bắt buộc trách nhiệm dân sự
    HullInsurance = 3    // Bảo hiểm vật chất xe (tự nguyện)
}

/// <summary>
/// Giấy tờ có thời hạn của xe. Gia hạn là thêm bản ghi mới, bản cũ giữ lại làm lịch sử.
/// Bản đang dùng là bản chưa huỷ có hạn xa nhất. Nhập sai thì huỷ kèm lý do, không sửa đè.
/// </summary>
[Table("VehicleDocuments")]
public class VehicleDocument
{
    [Key]
    public int Id { get; set; }

    public int VehicleId { get; set; }
    [ForeignKey(nameof(VehicleId))]
    public Vehicle? Vehicle { get; set; }

    public VehicleDocumentType DocumentType { get; set; }

    [MaxLength(60)]
    public string? DocumentNumber { get; set; }

    /// <summary>Ngày cuối cùng giấy tờ còn hiệu lực, tính theo giờ Việt Nam</summary>
    public DateOnly ExpiryDate { get; set; }

    [MaxLength(500)]
    public string? ScanPath { get; set; }

    [MaxLength(80)]
    public string? ScanSha256 { get; set; }

    [MaxLength(300)]
    public string? Note { get; set; }

    public int? CreatedByUserId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>Lúc Admin đối chiếu bản scan và xác nhận. Chỉ giấy tờ đã xác nhận mới được tính hạn cho thuê.</summary>
    public DateTime? VerifiedAt { get; set; }
    public int? VerifiedByUserId { get; set; }

    public DateTime? VoidedAt { get; set; }

    [MaxLength(300)]
    public string? VoidReason { get; set; }
}
