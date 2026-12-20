using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

[Table("RentalContracts")]
public class RentalContract
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(50)]
    public string ContractCode { get; set; } = string.Empty; // Mã HĐ: vd HD-202611-001

    [Required]
    public int RentalId { get; set; }
    [ForeignKey(nameof(RentalId))]
    public Rental? Rental { get; set; }

    [Required]
    public int CustomerId { get; set; }
    [ForeignKey(nameof(CustomerId))]
    public User? Customer { get; set; }

    [Required]
    public int VehicleId { get; set; }
    [ForeignKey(nameof(VehicleId))]
    public Vehicle? Vehicle { get; set; }

    public int? CreatedByStaffId { get; set; }
    [ForeignKey(nameof(CreatedByStaffId))]
    public User? CreatedByStaff { get; set; }

    [Required]
    public string TermsAndConditions { get; set; } = string.Empty;

    [Required]
    public ContractStatus Status { get; set; } = ContractStatus.Draft;

    public DateTime? SignedAt { get; set; }

    [MaxLength(100)]
    public string? CustomerSignatureName { get; set; } // Tên người ký xác nhận điện tử

    public DateTime? CustomerSignedAt { get; set; } // Thời điểm ký hợp đồng điện tử

    [MaxLength(50)]
    public string? CustomerIpAddress { get; set; } // IP khi ký xác nhận

    public DateTime? PrintedAt { get; set; } // Thời điểm in hợp đồng giấy

    public int? PrintedByStaffId { get; set; } // Nhân viên in hợp đồng

    /// <summary>
    /// Đường dẫn file hợp đồng PDF trong Secure Storage ngoài wwwroot.
    /// Không bao giờ phơi URL trực tiếp cho public.
    /// </summary>
    [MaxLength(500)]
    public string? SecureDocumentPath { get; set; }

    [MaxLength(255)]
    public string? DocumentFileName { get; set; }

    /// <summary>Ảnh chụp nội dung lúc ký: giá, thời gian, thông tin bên B (không phụ thuộc hồ sơ khách sửa sau này)</summary>
    /// Lưu mã hoá vì có số CCCD, GPLX của khách; mã băm kiểm tra nguyên vẹn tính trên nội dung gốc
    public string? SignedSnapshotJson { get; set; }

    /// <summary>SHA-256 của ảnh chụp lúc ký, để chứng minh nội dung không bị sửa</summary>
    [MaxLength(80)]
    public string? SignatureSha256 { get; set; }

    /// <summary>Thời điểm hợp đồng đóng (đơn hoàn tất, huỷ hoặc bị từ chối)</summary>
    public DateTime? ClosedAt { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
}
