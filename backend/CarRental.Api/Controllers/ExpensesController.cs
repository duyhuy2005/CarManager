using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;
using CarRental.Api.Services;

namespace CarRental.Api.Controllers;

/// <summary>
/// Sổ chi của cơ sở. Chỉ quản trị viên xem và ghi. Không sửa, không xoá:
/// ghi sai thì huỷ chứng từ kèm lý do rồi ghi lại. Chi trả chủ xe chỉ phát sinh từ bảng đối soát.
/// </summary>
[ApiController]
[Route("api/expenses")]
[Authorize(Roles = "Admin")]
public class ExpensesController : ControllerBase
{
    private readonly CarRentalDbContext _context;
    public ExpensesController(CarRentalDbContext context) => _context = context;

    private static readonly TimeSpan Vn = TimeSpan.FromHours(7);

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] DateTime? from, [FromQuery] DateTime? to, [FromQuery] ExpenseCategory? category,
        [FromQuery] int? vehicleId, [FromQuery] bool includeVoided = false)
    {
        var q = _context.OperatingExpenses.AsNoTracking().AsQueryable();
        if (from.HasValue) { var f = from.Value.Date - Vn; q = q.Where(e => e.ExpenseDate >= f); }
        if (to.HasValue) { var t = to.Value.Date.AddDays(1) - Vn; q = q.Where(e => e.ExpenseDate < t); }
        if (category.HasValue) q = q.Where(e => e.Category == category.Value);
        if (vehicleId.HasValue) q = q.Where(e => e.VehicleId == vehicleId.Value);
        if (!includeVoided) q = q.Where(e => e.VoidedAt == null);

        var total = await q.Where(e => e.VoidedAt == null).SumAsync(e => (decimal?)e.Amount) ?? 0;
        var rows = await q.OrderByDescending(e => e.ExpenseDate).ThenByDescending(e => e.Id).Take(2000)
            .Select(e => new
            {
                e.Id,
                e.ExpenseCode,
                Category = e.Category.ToString(),
                CategoryId = (int)e.Category,
                e.Amount,
                PaymentMethod = e.PaymentMethod.ToString(),
                e.ReferenceCode,
                e.Description,
                e.VehicleId,
                LicensePlate = e.Vehicle != null ? e.Vehicle.LicensePlate : null,
                e.PartnerSettlementId,
                SettlementCode = e.PartnerSettlement != null ? e.PartnerSettlement.SettlementCode : null,
                e.MaintenanceBlockId,
                e.ExpenseDate,
                RecordedBy = e.RecordedByUser != null ? e.RecordedByUser.FullName : null,
                e.VoidedAt,
                e.VoidReason
            })
            .ToListAsync();
        return Ok(new { success = true, total, count = rows.Count, data = rows });
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateExpenseDto dto)
    {
        if (!Enum.IsDefined(dto.Category) || dto.Category == ExpenseCategory.PartnerPayout)
            return BadRequest(new { success = false, message = "Loại chi không hợp lệ. Chi trả chủ xe ghi ở bước thanh toán bảng đối soát." });
        if (dto.Amount <= 0 || dto.Amount > 1_000_000_000)
            return BadRequest(new { success = false, message = "Số tiền phải lớn hơn 0 và không quá 1 tỷ đồng." });
        if (dto.PaymentMethod is not (PaymentMethod.Cash or PaymentMethod.BankTransferManual))
            return BadRequest(new { success = false, message = "Chọn hình thức chi: tiền mặt hoặc chuyển khoản." });
        var reference = dto.ReferenceCode?.Trim();
        var description = dto.Description?.Trim();
        if (reference == null || reference.Length < 3 || reference.Length > 100)
            return BadRequest(new { success = false, message = "Nhập số hoá đơn, UNC hoặc phiếu chi (3 đến 100 ký tự)." });
        if (description == null || description.Length < 5 || description.Length > 500)
            return BadRequest(new { success = false, message = "Nhập nội dung chi (5 đến 500 ký tự)." });
        var todayVn = DateTime.UtcNow.Add(Vn).Date;
        var dateVn = (dto.ExpenseDate ?? todayVn).Date;
        if (dateVn > todayVn || dateVn < todayVn.AddYears(-1))
            return BadRequest(new { success = false, message = "Ngày chi phải trong vòng một năm gần đây và không ở tương lai." });
        if (dto.VehicleId.HasValue && !await _context.Vehicles.AnyAsync(v => v.Id == dto.VehicleId.Value))
            return BadRequest(new { success = false, message = "Không tìm thấy xe." });
        if (await _context.OperatingExpenses.AnyAsync(e => e.ReferenceCode == reference && e.VoidedAt == null))
            return BadRequest(new { success = false, message = $"Chứng từ {reference} đã được ghi. Một hoá đơn chỉ ghi một lần." });

        var userId = CurrentUserId();
        // Ngày chi theo giờ Việt Nam; hôm nay thì lấy đúng giờ ghi
        var expenseUtc = dateVn == todayVn ? DateTime.UtcNow : dateVn.AddHours(12) - Vn;
        var row = await ExpenseLedger.AddAsync(_context, dto.Category, dto.Amount, dto.PaymentMethod, reference, description, userId, expenseUtc, dto.VehicleId);
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = userId,
            Action = "CREATE_EXPENSE",
            EntityName = "OperatingExpense",
            EntityId = dto.VehicleId ?? 0,
            NewValues = JsonSerializer.Serialize(new { row.ExpenseCode, Category = dto.Category.ToString(), dto.Amount, reference, description, dto.VehicleId, ExpenseDateVn = dateVn.ToString("yyyy-MM-dd") }),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã ghi khoản chi {row.ExpenseCode}: {dto.Amount:N0} đ.", data = new { row.Id, row.ExpenseCode } });
    }

    [HttpPost("{id}/void")]
    public async Task<IActionResult> Void(int id, [FromBody] VoidExpenseDto dto)
    {
        var row = await _context.OperatingExpenses.FirstOrDefaultAsync(e => e.Id == id);
        if (row == null) return NotFound(new { success = false, message = "Không tìm thấy khoản chi." });
        if (row.VoidedAt != null) return BadRequest(new { success = false, message = "Khoản chi này đã huỷ." });
        if (row.Category == ExpenseCategory.PartnerPayout)
            return BadRequest(new { success = false, message = "Khoản chi trả chủ xe gắn với bảng đối soát đã thanh toán, không huỷ được. Chênh lệch xử lý bằng điều chỉnh kỳ sau." });
        var reason = dto.Reason?.Trim();
        if (reason == null || reason.Length < 10 || reason.Length > 500)
            return BadRequest(new { success = false, message = "Nhập lý do huỷ (10 đến 500 ký tự)." });

        var userId = CurrentUserId();
        row.VoidedAt = DateTime.UtcNow;
        row.VoidedByUserId = userId;
        row.VoidReason = reason;
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = userId,
            Action = "VOID_EXPENSE",
            EntityName = "OperatingExpense",
            EntityId = row.Id,
            OldValues = JsonSerializer.Serialize(new { row.ExpenseCode, row.Amount, row.ReferenceCode, row.Description }),
            NewValues = JsonSerializer.Serialize(new { reason }),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã huỷ khoản chi {row.ExpenseCode}." });
    }

    private int CurrentUserId() =>
        int.TryParse(User.FindFirst(ClaimTypes.NameIdentifier)?.Value, out var id) && id > 0 ? id : throw new UnauthorizedAccessException();
}

public class CreateExpenseDto
{
    public ExpenseCategory Category { get; set; }
    public decimal Amount { get; set; }
    public PaymentMethod PaymentMethod { get; set; }
    public string? ReferenceCode { get; set; }
    public string? Description { get; set; }
    public int? VehicleId { get; set; }
    public DateTime? ExpenseDate { get; set; } // ngày chi theo giờ Việt Nam (yyyy-MM-dd)
}

public class VoidExpenseDto
{
    public string? Reason { get; set; }
}
