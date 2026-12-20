using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

[Table("VehicleInspectionRecords")]
public class VehicleInspectionRecord
{
    [Key]
    public int Id { get; set; }

    [Required]
    public int RegistrationId { get; set; }
    [ForeignKey(nameof(RegistrationId))]
    public PartnerRegistration? Registration { get; set; }

    [Required]
    public int InspectorStaffId { get; set; }
    [ForeignKey(nameof(InspectorStaffId))]
    public User? InspectorStaff { get; set; }

    public DateTime InspectionDate { get; set; } = DateTime.UtcNow;

    // Các tiêu chí đánh giá kỹ thuật thực tế tại cơ sở Mỹ Hào
    [MaxLength(255)]
    public string ExteriorStatus { get; set; } = "Bình thường, không móp méo lớn"; // Thân vỏ, sơn, kính chắn gió

    [MaxLength(255)]
    public string InteriorStatus { get; set; } = "Sạch sẽ, ghế da nguyên bản"; // Nội thất, ghế, taplo, trần

    [MaxLength(255)]
    public string TireStatus { get; set; } = "Gai lốp còn tốt > 70%, có lốp phụ"; // Lốp chính và phụ

    [MaxLength(255)]
    public string EngineAndTransmissionStatus { get; set; } = "Máy êm, không rò rỉ dung dịch"; // Động cơ, hộp số

    [MaxLength(255)]
    public string ElectricalAndLightingStatus { get; set; } = "Đèn, còi, gạt mưa hoạt động tốt"; // Đèn, còi, màn hình

    [MaxLength(255)]
    public string AirConditioningStatus { get; set; } = "Điều hòa mát sâu"; // Hệ thống làm lạnh

    [MaxLength(255)]
    public string SafetyEquipmentStatus { get; set; } = "Đầy đủ dây an toàn, bình chữa cháy mini"; // Thiết bị an toàn

    public int ActualOdometerKm { get; set; } = 0; // Số km ODO thực tế khi kiểm tra

    public int ActualFuelPercent { get; set; } = 100; // Mức nhiên liệu thực tế (%)

    [MaxLength(1000)]
    public string? ExistingScratchesAndDamages { get; set; } // Các vết xước, móp, hư hỏng đã tồn tại trước khi nhận xe (Điều 2 & Phụ lục 01)

    [MaxLength(500)]
    public string? IncludedAccessories { get; set; } = "Giấy đăng ký bản sao công chứng, Sổ đăng kiểm, Bảo hiểm TNDS, Lốp dự phòng, Bộ kích lốp"; // Phụ kiện bàn giao kèm theo

    [MaxLength(200)]
    public string? OwnerConfirmationNote { get; set; } // Bằng chứng xác nhận biên bản bàn giao của chủ xe

    [Required]
    public InspectionResult Result { get; set; } = InspectionResult.Passed;

    public bool IsPassed { get; set; } = true; // Kết luận đạt điều kiện đưa vào đội xe

    [MaxLength(1000)]
    public string OverallEvaluation { get; set; } = string.Empty; // Nhận xét tổng quát của nhân viên kiểm định

    [MaxLength(1000)]
    public string? Recommendations { get; set; } // Khuyến nghị bảo dưỡng/khắc phục trước khi cho thuê

    [MaxLength(2000)]
    public string? InspectionPhotosJson { get; set; } // JSON array đường dẫn ảnh chụp lúc kiểm tra

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
