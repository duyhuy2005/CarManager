using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace CarRental.Api.Domain.Entities;

public enum UserTokenPurpose
{
    PasswordReset = 1,
    EmailVerification = 2
}

/// <summary>
/// Mã dùng một lần gửi qua email: đặt lại mật khẩu hoặc xác minh email.
/// Chỉ lưu băm SHA-256 của mã, nên đọc được CSDL cũng không dùng được mã.
/// </summary>
[Table("UserTokens")]
public class UserToken
{
    [Key]
    public int Id { get; set; }

    public int UserId { get; set; }
    [ForeignKey(nameof(UserId))]
    public User? User { get; set; }

    public UserTokenPurpose Purpose { get; set; }

    /// <summary>SHA-256 dạng hex của mã (kèm mã người dùng với mã 6 số)</summary>
    [Required, MaxLength(64)]
    public string TokenHash { get; set; } = string.Empty;

    /// <summary>Email nhận mã lúc cấp; đổi email thì mã cũ không còn dùng được</summary>
    [Required, MaxLength(100)]
    public string SentTo { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; }
    public DateTime? UsedAt { get; set; }

    /// <summary>Số lần nhập sai; quá 5 lần thì mã bị huỷ</summary>
    public int FailedAttempts { get; set; }
}
