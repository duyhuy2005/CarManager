using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace CarRental.Api.Domain.Entities;

[Table("Partners")]
public class Partner
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(100)]
    public string FullName { get; set; } = string.Empty;

    [Required]
    [MaxLength(20)]
    public string PhoneNumber { get; set; } = string.Empty;

    [MaxLength(100)]
    public string? Email { get; set; }

    [MaxLength(255)]
    public string? Address { get; set; }

    // Lưu mã hoá AES-GCM (SensitiveData); cột dài hơn số gốc vì chứa chuỗi "enc1:..."
    [MaxLength(200)]
    public string? CitizenId { get; set; }

    /// <summary>HMAC của số CCCD để kiểm tra trùng và tra cứu; CarRentalDbContext tự điền khi lưu</summary>
    [MaxLength(64)]
    [System.Text.Json.Serialization.JsonIgnore]
    public string? CitizenIdLookup { get; set; }

    [MaxLength(50)]
    public string? BankAccountNumber { get; set; }

    [MaxLength(100)]
    public string? BankName { get; set; }

    [MaxLength(100)]
    public string? BankBranch { get; set; }

    /// <summary>
    /// Tỷ lệ chia sẻ doanh thu mặc định (ví dụ 70.00 nghĩa là 70% thuộc về chủ xe)
    /// </summary>
    [Column(TypeName = "decimal(5,2)")]
    public decimal RevenueSharePercentage { get; set; } = 70.00m;

    [MaxLength(1000)]
    public string? AgreementTerms { get; set; }

    public bool IsActive { get; set; } = true;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }

    // Navigation properties
    public ICollection<Vehicle> PartnerVehicles { get; set; } = new List<Vehicle>();
    public ICollection<PartnerContract> Contracts { get; set; } = new List<PartnerContract>();
    public ICollection<PartnerRegistration> Registrations { get; set; } = new List<PartnerRegistration>();
    public ICollection<PartnerSettlement> Settlements { get; set; } = new List<PartnerSettlement>();
}
