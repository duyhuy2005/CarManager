using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Infrastructure.Data;

namespace CarRental.Api.Controllers;

/// <summary>Bảng phụ phí và hạn mức của cơ sở. Ai cũng xem được (mức phí công khai), chỉ Admin sửa.</summary>
[ApiController]
[Route("api/settings")]
public class SettingsController : ControllerBase
{
    private readonly CarRentalDbContext _context;
    public SettingsController(CarRentalDbContext context) => _context = context;

    [HttpGet("policy")]
    [AllowAnonymous]
    public async Task<IActionResult> GetPolicy()
    {
        var p = await FacilityPolicy.LoadAsync(_context);
        var isStaffSide = User.IsInRole("Admin") || User.IsInRole("Staff");
        return Ok(new
        {
            success = true,
            data = new
            {
                p.KmLimitPerDay, p.ExcessKmRate, p.TankLitres, p.FuelPricePerLitre, p.FuelServiceFee,
                p.LateFeePerHour, p.CleaningFeeMin, p.CleaningFeeMax, p.DeodorizeFee,
                // Hạn mức nội bộ chỉ hiện cho nhân viên
                DamageStaffLimit = isStaffSide ? p.DamageStaffLimit : (decimal?)null,
                MaintenanceStaffLimit = isStaffSide ? p.MaintenanceStaffLimit : (decimal?)null,
                // Mốc vận hành nội bộ: phải trả về đủ, nếu không lần lưu sau sẽ ghi đè bằng giá trị mặc định
                SettlementResponseHours = isStaffSide ? p.SettlementResponseHours : (int?)null,
                NoShowGraceHours = isStaffSide ? p.NoShowGraceHours : (int?)null,
                OverdueEscalationHours = isStaffSide ? p.OverdueEscalationHours : (int?)null,
                OverdueContactEveryHours = isStaffSide ? p.OverdueContactEveryHours : (int?)null,
                p.DepositHoldHours, p.TurnaroundHours,
                UpdatedAt = isStaffSide ? p.UpdatedAt : (DateTime?)null,
                p.FacilityName, p.RepresentativeName, p.RepresentativeTitle, p.BusinessRegistration, p.FacilityAddress, p.Hotline,
                // Tài khoản nhận cọc là thông tin công khai để khách chuyển khoản
                p.DepositBankBin, p.DepositBankName, p.DepositAccountNumber, p.DepositAccountName, p.HasDepositAccount
            }
        });
    }

    [HttpPut("policy")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> UpdatePolicy([FromBody] FacilityPolicy dto)
    {
        dto.Id = 1;
        dto.FacilityName ??= string.Empty;
        dto.FacilityAddress ??= string.Empty;
        var problem = dto.Problem();
        if (problem != null) return BadRequest(new { success = false, message = problem });

        var current = await _context.FacilityPolicies.FindAsync(1);
        var before = current == null ? null : System.Text.Json.JsonSerializer.Serialize(current);
        if (current == null)
        {
            current = new FacilityPolicy { Id = 1 };
            _context.FacilityPolicies.Add(current);
        }
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId);
        current.KmLimitPerDay = dto.KmLimitPerDay;
        current.ExcessKmRate = dto.ExcessKmRate;
        current.TankLitres = dto.TankLitres;
        current.FuelPricePerLitre = dto.FuelPricePerLitre;
        current.FuelServiceFee = dto.FuelServiceFee;
        current.LateFeePerHour = dto.LateFeePerHour;
        current.CleaningFeeMin = dto.CleaningFeeMin;
        current.CleaningFeeMax = dto.CleaningFeeMax;
        current.DeodorizeFee = dto.DeodorizeFee;
        current.DamageStaffLimit = dto.DamageStaffLimit;
        current.MaintenanceStaffLimit = dto.MaintenanceStaffLimit;
        current.SettlementResponseHours = dto.SettlementResponseHours;
        current.NoShowGraceHours = dto.NoShowGraceHours;
        current.OverdueEscalationHours = dto.OverdueEscalationHours;
        current.OverdueContactEveryHours = dto.OverdueContactEveryHours;
        current.DepositHoldHours = dto.DepositHoldHours;
        current.TurnaroundHours = dto.TurnaroundHours;
        static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
        current.FacilityName = dto.FacilityName.Trim();
        current.FacilityAddress = dto.FacilityAddress.Trim();
        current.RepresentativeName = Clean(dto.RepresentativeName);
        current.RepresentativeTitle = Clean(dto.RepresentativeTitle);
        current.BusinessRegistration = Clean(dto.BusinessRegistration);
        current.Hotline = Clean(dto.Hotline);
        current.DepositBankBin = Clean(dto.DepositBankBin);
        current.DepositBankName = Clean(dto.DepositBankName);
        current.DepositAccountNumber = Clean(dto.DepositAccountNumber);
        current.DepositAccountName = Clean(dto.DepositAccountName);
        current.UpdatedByUserId = userId > 0 ? userId : null;
        current.UpdatedAt = DateTime.UtcNow;
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = userId > 0 ? userId : null,
            Action = "UPDATE_FACILITY_POLICY",
            EntityName = "FacilityPolicy",
            EntityId = 1,
            OldValues = before,
            NewValues = System.Text.Json.JsonSerializer.Serialize(current),
            IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã lưu cài đặt. Hợp đồng ký từ bây giờ dùng mức mới; hợp đồng đã ký giữ nguyên mức phí lúc ký." });
    }
}
