using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace CarRental.Api.Domain.Entities;

[Table("SecureDocuments")]
public class SecureDocument
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(50)]
    public string EntityType { get; set; } = string.Empty; // Contract, CitizenId, License, DamagePhoto, HandoverDoc

    public int EntityId { get; set; }

    [Required]
    [MaxLength(255)]
    public string OriginalFileName { get; set; } = string.Empty;

    [Required]
    [MaxLength(255)]
    public string StoredFileName { get; set; } = string.Empty; // Unique GUID file name

    /// <summary>
    /// Đường dẫn tương đối lưu ngoài thư mục wwwroot
    /// </summary>
    [Required]
    [MaxLength(500)]
    public string StorageRelativePath { get; set; } = string.Empty;

    [MaxLength(100)]
    public string ContentType { get; set; } = "application/octet-stream";

    public long FileSizeBytes { get; set; }

    public int? UploadedByUserId { get; set; }
    [ForeignKey(nameof(UploadedByUserId))]
    public User? UploadedByUser { get; set; }

    public DateTime UploadedAt { get; set; } = DateTime.UtcNow;
}

[Table("AuditLogs")]
public class AuditLog
{
    [Key]
    public int Id { get; set; }

    public int? UserId { get; set; }
    [ForeignKey(nameof(UserId))]
    public User? User { get; set; }

    [Required]
    [MaxLength(100)]
    public string Action { get; set; } = string.Empty; // CREATE_BOOKING, CONFIRM_RENTAL, HANDOVER, SETTLE, REJECT...

    [Required]
    [MaxLength(100)]
    public string EntityName { get; set; } = string.Empty; // Rental, Vehicle, Transaction, Contract...

    public int? EntityId { get; set; }

    public string? OldValues { get; set; } // JSON

    public string? NewValues { get; set; } // JSON

    [MaxLength(50)]
    public string? IpAddress { get; set; }

    public DateTime Timestamp { get; set; } = DateTime.UtcNow;
}
