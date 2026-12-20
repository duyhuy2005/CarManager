using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

[Table("VehicleBlockedSchedules")]
public class VehicleBlockedSchedule
{
    [Key]
    public int Id { get; set; }

    [Required]
    public int VehicleId { get; set; }
    [ForeignKey(nameof(VehicleId))]
    public Vehicle? Vehicle { get; set; }

    [Required]
    public ScheduleBlockType BlockType { get; set; } = ScheduleBlockType.Maintenance;

    [Required]
    public DateTime StartTime { get; set; }

    [Required]
    public DateTime EndTime { get; set; }

    [Required]
    [MaxLength(200)]
    public string Reason { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string? Description { get; set; }

    [MaxLength(150)]
    public string? ServiceProvider { get; set; } // Gara thực hiện: vd "Gara Ô tô Mỹ Hào"

    [Column(TypeName = "decimal(18,2)")]
    public decimal EstimatedCost { get; set; } = 0;

    [Column(TypeName = "decimal(18,2)")]
    public decimal ActualCost { get; set; } = 0;

    public int? OdometerAtService { get; set; }

    [Required]
    public ScheduleBlockStatus Status { get; set; } = ScheduleBlockStatus.Scheduled;

    public int? CreatedByUserId { get; set; }
    [ForeignKey(nameof(CreatedByUserId))]
    public User? CreatedByUser { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedAt { get; set; }
}
