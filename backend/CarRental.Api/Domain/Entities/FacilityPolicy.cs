using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CarRental.Api.Domain.Entities;

/// <summary>
/// Mức phụ phí và quy định nghiệm thu của cơ sở (một dòng duy nhất, Admin sửa ở mục Cài đặt).
/// Máy chủ tính phạt theo bảng này; số mặc định khớp Điều 3 hợp đồng thuê xe.
/// </summary>
[Table("FacilityPolicies")]
public class FacilityPolicy
{
    [Key]
    public int Id { get; set; } = 1;

    /// <summary>Định mức km mỗi ngày thuê (lũy kế theo số ngày)</summary>
    public int KmLimitPerDay { get; set; } = 350;
    [Column(TypeName = "decimal(18,2)")] public decimal ExcessKmRate { get; set; } = 3_000m;

    /// <summary>Dung tích bình quy ước để đổi % xăng thiếu ra số lít</summary>
    public int TankLitres { get; set; } = 50;
    [Column(TypeName = "decimal(18,2)")] public decimal FuelPricePerLitre { get; set; } = 25_000m;
    [Column(TypeName = "decimal(18,2)")] public decimal FuelServiceFee { get; set; } = 50_000m;

    [Column(TypeName = "decimal(18,2)")] public decimal LateFeePerHour { get; set; } = 70_000m;
    [Column(TypeName = "decimal(18,2)")] public decimal CleaningFeeMin { get; set; } = 70_000m;
    [Column(TypeName = "decimal(18,2)")] public decimal CleaningFeeMax { get; set; } = 150_000m;
    [Column(TypeName = "decimal(18,2)")] public decimal DeodorizeFee { get; set; } = 500_000m;

    /// <summary>Tổng bồi thường hư hỏng nhân viên được tự ghi; vượt mức này chỉ Admin ghi</summary>
    [Column(TypeName = "decimal(18,2)")] public decimal DamageStaffLimit { get; set; } = 2_000_000m;

    /// <summary>Chi phí bảo dưỡng nhân viên được tự chốt; vượt mức này chỉ Admin chốt</summary>
    [Column(TypeName = "decimal(18,2)")] public decimal MaintenanceStaffLimit { get; set; } = 5_000_000m;

    /// <summary>Số giờ khách được xem và xác nhận phiếu nghiệm thu; quá hạn không khiếu nại thì tự hoàn tất</summary>
    public int SettlementResponseHours { get; set; } = 48;
    /// <summary>Quá giờ nhận xe bao nhiêu giờ mới được huỷ đơn vì khách không đến</summary>
    public int NoShowGraceHours { get; set; } = 4;
    /// <summary>Xe quá hạn bao nhiêu giờ thì phải báo quản trị viên</summary>
    public int OverdueEscalationHours { get; set; } = 24;
    /// <summary>Xe đang quá hạn: nhân viên phải liên hệ khách ít nhất mỗi chừng này giờ</summary>
    public int OverdueContactEveryHours { get; set; } = 12;
    /// <summary>Đơn đã duyệt được giữ xe chờ cọc bao nhiêu giờ; quá hạn thì tự huỷ để trả lịch xe</summary>
    public int DepositHoldHours { get; set; } = 24;
    /// <summary>Khoảng nghỉ giữa hai chuyến của cùng một xe để nghiệm thu, rửa và kiểm tra xe</summary>
    public int TurnaroundHours { get; set; } = 2;

    // ===== Thông tin pháp lý của cơ sở, in lên hợp đồng (để trống thì hợp đồng in dòng chấm để điền tay) =====
    [MaxLength(150)] public string FacilityName { get; set; } = "Cơ sở cho thuê ô tô CarRental Mỹ Hào";
    [MaxLength(100)] public string? RepresentativeName { get; set; }
    [MaxLength(100)] public string? RepresentativeTitle { get; set; }
    [MaxLength(50)] public string? BusinessRegistration { get; set; }
    [MaxLength(255)] public string FacilityAddress { get; set; } = "Đường Nguyễn Văn Linh, phường Bần Yên Nhân, TX Mỹ Hào, Hưng Yên";
    [MaxLength(20)] public string? Hotline { get; set; }

    // ===== Tài khoản nhận cọc. Chưa khai báo đủ thì khách không chuyển khoản được, chỉ đóng cọc tại cơ sở =====
    /// <summary>Mã ngân hàng 6 số theo NAPAS (BIN), dùng để tạo mã VietQR</summary>
    [MaxLength(6)] public string? DepositBankBin { get; set; }
    [MaxLength(100)] public string? DepositBankName { get; set; }
    [MaxLength(19)] public string? DepositAccountNumber { get; set; }
    /// <summary>Tên chủ tài khoản viết hoa không dấu, đúng như ngân hàng in</summary>
    [MaxLength(50)] public string? DepositAccountName { get; set; }

    [NotMapped]
    public bool HasDepositAccount => !string.IsNullOrWhiteSpace(DepositBankBin) && !string.IsNullOrWhiteSpace(DepositAccountNumber) && !string.IsNullOrWhiteSpace(DepositAccountName);

    public int? UpdatedByUserId { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public static async Task<FacilityPolicy> LoadAsync(CarRentalDbContext context) =>
        await context.FacilityPolicies.AsNoTracking().FirstOrDefaultAsync(p => p.Id == 1) ?? new FacilityPolicy();

    /// <summary>Lý do bảng giá không hợp lệ; null nếu hợp lệ</summary>
    public string? Problem()
    {
        if (KmLimitPerDay is < 50 or > 2000) return "Định mức km mỗi ngày từ 50 đến 2.000 km.";
        if (TankLitres is < 20 or > 150) return "Dung tích bình quy ước từ 20 đến 150 lít.";
        decimal[] money = { ExcessKmRate, FuelPricePerLitre, FuelServiceFee, LateFeePerHour, CleaningFeeMin, CleaningFeeMax, DeodorizeFee, DamageStaffLimit, MaintenanceStaffLimit };
        if (money.Any(m => m < 0 || m > 1_000_000_000)) return "Các mức tiền từ 0 đến 1 tỷ đồng.";
        if (SettlementResponseHours is < 12 or > 168) return "Hạn khách xác nhận phiếu nghiệm thu từ 12 đến 168 giờ.";
        if (NoShowGraceHours is < 1 or > 48) return "Thời gian chờ khách đến nhận xe từ 1 đến 48 giờ.";
        if (OverdueEscalationHours is < 2 or > 168) return "Mốc báo quản trị khi xe quá hạn từ 2 đến 168 giờ.";
        if (OverdueContactEveryHours is < 2 or > 48) return "Chu kỳ liên hệ khách khi xe quá hạn từ 2 đến 48 giờ.";
        if (DepositHoldHours is < 1 or > 168) return "Thời gian giữ xe chờ cọc từ 1 đến 168 giờ.";
        if (TurnaroundHours is < 0 or > 24) return "Khoảng nghỉ giữa hai chuyến từ 0 đến 24 giờ.";
        if (CleaningFeeMin > CleaningFeeMax) return "Phí vệ sinh tối thiểu không được lớn hơn tối đa.";
        if (string.IsNullOrWhiteSpace(FacilityName) || FacilityName.Length > 150) return "Tên cơ sở từ 1 đến 150 ký tự.";
        if (string.IsNullOrWhiteSpace(FacilityAddress) || FacilityAddress.Length > 255) return "Địa chỉ cơ sở từ 1 đến 255 ký tự.";
        if (RepresentativeName?.Length > 100 || RepresentativeTitle?.Length > 100 || BusinessRegistration?.Length > 50) return "Thông tin đại diện hoặc số đăng ký kinh doanh quá dài.";
        if (!string.IsNullOrWhiteSpace(Hotline) && !System.Text.RegularExpressions.Regex.IsMatch(Hotline, @"^[0-9 .+]{8,20}$")) return "Số điện thoại cơ sở chỉ gồm chữ số, dấu chấm, dấu cách, từ 8 đến 20 ký tự.";
        var bankParts = new[] { DepositBankBin, DepositAccountNumber, DepositAccountName }.Count(x => !string.IsNullOrWhiteSpace(x));
        if (bankParts is > 0 and < 3) return "Tài khoản nhận cọc cần đủ ngân hàng, số tài khoản và tên chủ tài khoản, hoặc để trống cả ba.";
        if (bankParts == 3)
        {
            if (!System.Text.RegularExpressions.Regex.IsMatch(DepositBankBin!, @"^\d{6}$")) return "Mã ngân hàng (BIN) gồm 6 chữ số.";
            if (!System.Text.RegularExpressions.Regex.IsMatch(DepositAccountNumber!, @"^\d{6,19}$")) return "Số tài khoản gồm 6 đến 19 chữ số, không có dấu chấm.";
            if (!System.Text.RegularExpressions.Regex.IsMatch(DepositAccountName!, @"^[A-Z0-9 ]{3,50}$")) return "Tên chủ tài khoản viết hoa không dấu, 3 đến 50 ký tự (ví dụ CONG TY TNHH ABC).";
        }
        return null;
    }
}
