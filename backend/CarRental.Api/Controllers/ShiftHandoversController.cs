using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;

namespace CarRental.Api.Controllers;

/// <summary>
/// Bàn giao ca: nhân viên hết ca lập phiếu giao các đơn mình đang phụ trách cho người vào ca, kèm ghi chú việc dở.
/// Người nhận bấm Nhận ca thì các đơn chuyển sang người nhận; không nhận thì ghi lý do và quản trị được báo.
/// </summary>
[ApiController]
[Route("api/shift-handovers")]
[Authorize(Roles = "Admin,Staff")]
public class ShiftHandoversController : ControllerBase
{
    private static readonly RentalStatus[] OpenStatuses =
        { RentalStatus.PendingConfirmation, RentalStatus.Confirmed, RentalStatus.Deposited, RentalStatus.InProgress };

    private readonly CarRentalDbContext _context;

    public ShiftHandoversController(CarRentalDbContext context) => _context = context;

    private int Me()
    {
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id);
        return id;
    }

    private static DateTime VnToday() => DateTime.UtcNow.AddHours(7).Date;

    /// <summary>Tình hình chung của cơ sở lúc này và quỹ tiền mặt hôm nay của người giao</summary>
    private async Task<HandoverSummary> SummaryAsync(int me)
    {
        var now = DateTime.UtcNow;
        var fromUtc = VnToday().AddHours(-7);
        var toUtc = fromUtc.AddDays(1);
        var open = _context.Rentals.AsNoTracking().Where(r => OpenStatuses.Contains(r.Status));
        var cashTx = await _context.FinancialTransactions.AsNoTracking()
            .CountAsync(t => t.RecordedByStaffId == me && t.PaymentMethod == PaymentMethod.Cash
                             && t.TransactionTime >= fromUtc && t.TransactionTime < toUtc
                             && t.TransactionType != TransactionType.DepositDeduction);
        var today = VnToday();
        return new HandoverSummary
        {
            PendingConfirmation = await open.CountAsync(r => r.Status == RentalStatus.PendingConfirmation),
            Overdue = await open.CountAsync(r => r.Status == RentalStatus.InProgress && r.EndDate < now),
            PickupsToday = await open.CountAsync(r => (r.Status == RentalStatus.Confirmed || r.Status == RentalStatus.Deposited) && r.StartDate >= fromUtc && r.StartDate < toUtc),
            ReturnsToday = await open.CountAsync(r => r.Status == RentalStatus.InProgress && r.EndDate >= fromUtc && r.EndDate < toUtc),
            Unassigned = await open.CountAsync(r => r.AssignedStaffId == null),
            CashTransactionsToday = cashTx,
            CashClosed = await _context.CashShiftClosings.AnyAsync(c => c.StaffId == me && c.BusinessDate == today && c.Status != CashClosingStatus.Reopened)
        };
    }

    /// <summary>Dữ liệu để lập bàn giao: người nhận được chọn, đơn mình đang phụ trách, tình hình chung</summary>
    [HttpGet("preview")]
    public async Task<IActionResult> Preview()
    {
        var me = Me();
        var receivers = await _context.Users.AsNoTracking()
            .Where(u => u.IsActive && u.Id != me && (u.Role == UserRole.Staff || u.Role == UserRole.Admin))
            .OrderBy(u => u.Role).ThenBy(u => u.FullName)
            .Select(u => new { u.Id, u.FullName, Role = u.Role.ToString() })
            .ToListAsync();
        var rentals = await _context.Rentals.AsNoTracking()
            .Where(r => r.AssignedStaffId == me && OpenStatuses.Contains(r.Status))
            .OrderBy(r => r.Status == RentalStatus.InProgress ? r.EndDate : r.StartDate)
            .Select(r => new
            {
                r.Id, r.BookingCode, Status = r.Status.ToString(), r.StartDate, r.EndDate,
                CustomerName = r.Customer != null ? r.Customer.FullName : "",
                VehiclePlate = r.Vehicle != null ? r.Vehicle.LicensePlate : ""
            })
            .ToListAsync();
        var pending = await _context.ShiftHandovers.AsNoTracking()
            .Where(h => h.FromStaffId == me && h.Status == ShiftHandoverStatus.Pending)
            .Select(h => new { h.Id, h.HandoverCode, ToStaffName = h.ToStaff != null ? h.ToStaff.FullName : "" })
            .FirstOrDefaultAsync();
        var incoming = await _context.ShiftHandovers.CountAsync(h => h.ToStaffId == me && h.Status == ShiftHandoverStatus.Pending);
        return Ok(new { success = true, receivers, rentals, summary = await SummaryAsync(me), pendingFromMe = pending, incomingPending = incoming });
    }

    /// <summary>Lịch sử bàn giao: quản trị xem tất cả, nhân viên xem phiếu mình giao hoặc nhận</summary>
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] int days = 30)
    {
        days = Math.Clamp(days, 1, 180);
        var me = Me();
        var since = DateTime.UtcNow.AddDays(-days);
        var q = _context.ShiftHandovers.AsNoTracking().Where(h => h.CreatedAt >= since || h.Status == ShiftHandoverStatus.Pending);
        if (!User.IsInRole("Admin")) q = q.Where(h => h.FromStaffId == me || h.ToStaffId == me);
        var rows = await q.OrderByDescending(h => h.CreatedAt)
            .Select(h => new
            {
                h.Id, h.HandoverCode, h.FromStaffId, FromStaffName = h.FromStaff != null ? h.FromStaff.FullName : "",
                h.ToStaffId, ToStaffName = h.ToStaff != null ? h.ToStaff.FullName : "",
                h.Note, h.SummaryJson, h.CashClosed, Status = h.Status.ToString(), h.CreatedAt, h.RespondedAt, h.ResponseNote
            })
            .Take(200)
            .ToListAsync();
        // Đơn trong từng phiếu: truy vấn phẳng riêng (đơn thuê tách nhiều bảng, EF không dịch được truy vấn lồng)
        var hIds = rows.Select(h => h.Id).ToList();
        var items = await _context.ShiftHandoverItems.AsNoTracking()
            .Where(i => hIds.Contains(i.ShiftHandoverId))
            .OrderBy(i => i.Id)
            .Select(i => new { i.ShiftHandoverId, i.RentalId, i.StatusAtHandover, i.Note, i.Transferred })
            .ToListAsync();
        var rIds = items.Select(i => i.RentalId).Distinct().ToList();
        var rentals = await _context.Rentals.AsNoTracking()
            .Where(r => rIds.Contains(r.Id))
            .Select(r => new
            {
                r.Id, r.BookingCode, Status = r.Status.ToString(),
                CustomerName = r.Customer != null ? r.Customer.FullName : "",
                VehiclePlate = r.Vehicle != null ? r.Vehicle.LicensePlate : ""
            })
            .ToDictionaryAsync(r => r.Id);
        var data = rows.Select(h => new
        {
            h.Id, h.HandoverCode, h.FromStaffId, h.FromStaffName, h.ToStaffId, h.ToStaffName, h.Note,
            Summary = string.IsNullOrEmpty(h.SummaryJson) ? null : JsonSerializer.Deserialize<HandoverSummary>(h.SummaryJson),
            h.CashClosed, h.Status, h.CreatedAt, h.RespondedAt, h.ResponseNote,
            Items = items.Where(i => i.ShiftHandoverId == h.Id).Select(i =>
            {
                var r = rentals.GetValueOrDefault(i.RentalId);
                return new
                {
                    i.RentalId, BookingCode = r?.BookingCode ?? "", CustomerName = r?.CustomerName ?? "", VehiclePlate = r?.VehiclePlate ?? "",
                    i.StatusAtHandover, CurrentStatus = r?.Status ?? "", i.Note, i.Transferred
                };
            }).ToList()
        });
        return Ok(new { success = true, data });
    }

    public class CreateHandoverRequest
    {
        public int ToStaffId { get; set; }
        public string? Note { get; set; }
        public List<HandoverItemRequest> Items { get; set; } = new();
    }

    public class HandoverItemRequest
    {
        public int RentalId { get; set; }
        public string? Note { get; set; }
    }

    public class RespondRequest
    {
        public string? Note { get; set; }
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateHandoverRequest request)
    {
        var me = Me();
        var note = request.Note?.Trim() ?? "";
        if (note.Length < 10 || note.Length > 1000)
            return BadRequest(new { success = false, message = "Ghi chú bàn giao từ 10 đến 1000 ký tự: việc còn dở, chìa khoá và giấy tờ xe đang giữ, điều ca sau cần lưu ý." });
        if (request.ToStaffId == me)
            return BadRequest(new { success = false, message = "Không bàn giao ca cho chính mình." });
        var receiver = await _context.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == request.ToStaffId && u.IsActive && (u.Role == UserRole.Staff || u.Role == UserRole.Admin));
        if (receiver == null)
            return BadRequest(new { success = false, message = "Người nhận ca phải là nhân viên hoặc quản trị đang hoạt động." });
        if (await _context.ShiftHandovers.AnyAsync(h => h.FromStaffId == me && h.Status == ShiftHandoverStatus.Pending))
            return BadRequest(new { success = false, message = "Bạn đang có một bàn giao chờ nhận. Huỷ phiếu đó trước nếu muốn lập lại." });

        var items = (request.Items ?? new()).GroupBy(i => i.RentalId).Select(g => g.First()).ToList();
        if (items.Count > 200) return BadRequest(new { success = false, message = "Một lần bàn giao tối đa 200 đơn." });
        if (items.Any(i => i.Note?.Trim().Length > 500))
            return BadRequest(new { success = false, message = "Ghi chú từng đơn tối đa 500 ký tự." });
        var ids = items.Select(i => i.RentalId).ToList();
        var rentals = await _context.Rentals.AsNoTracking()
            .Where(r => ids.Contains(r.Id))
            .Select(r => new { r.Id, r.BookingCode, r.Status, r.AssignedStaffId })
            .ToListAsync();
        var invalid = ids.Where(id => !rentals.Any(r => r.Id == id && r.AssignedStaffId == me && OpenStatuses.Contains(r.Status))).ToList();
        if (invalid.Count > 0)
            return BadRequest(new { success = false, message = "Chỉ bàn giao đơn chưa đóng mà bạn đang phụ trách. Tải lại danh sách rồi thử lại." });

        var summary = await SummaryAsync(me);
        var vnNow = DateTime.UtcNow.AddHours(7);
        var handover = new ShiftHandover
        {
            HandoverCode = $"BG-{vnNow:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..6].ToUpper()}",
            FromStaffId = me,
            ToStaffId = receiver.Id,
            Note = note,
            SummaryJson = JsonSerializer.Serialize(summary),
            CashClosed = summary.CashClosed,
            Items = items.Select(i => new ShiftHandoverItem
            {
                RentalId = i.RentalId,
                StatusAtHandover = rentals.First(r => r.Id == i.RentalId).Status.ToString(),
                Note = string.IsNullOrWhiteSpace(i.Note) ? null : i.Note.Trim()
            }).ToList()
        };
        _context.ShiftHandovers.Add(handover);
        var fromName = User.FindFirstValue("FullName") ?? "Nhân viên";
        Notify(receiver.Id, "Có ca chờ bạn nhận", $"{fromName} bàn giao ca cho bạn: {items.Count} đơn đang phụ trách. Ghi chú: {note} Mở mục Bàn giao ca để nhận hoặc từ chối.", handover.HandoverCode);
        Audit(me, "CREATE_SHIFT_HANDOVER", 0, new { handover.HandoverCode, To = receiver.Id, Rentals = rentals.Select(r => r.BookingCode), summary.CashClosed });
        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // Hai lần bấm cùng lúc: chỉ mục lọc chặn phiếu chờ thứ hai
            return BadRequest(new { success = false, message = "Bạn đang có một bàn giao chờ nhận. Tải lại trang để xem." });
        }
        return Ok(new
        {
            success = true,
            id = handover.Id,
            message = $"Đã lập bàn giao {handover.HandoverCode} cho {receiver.FullName}. Các đơn vẫn do bạn phụ trách cho tới khi người nhận bấm Nhận ca."
                + (summary.CashTransactionsToday > 0 && !summary.CashClosed ? " Lưu ý: hôm nay bạn có thu chi tiền mặt mà chưa chốt quỹ." : "")
        });
    }

    [HttpPost("{id}/accept")]
    public async Task<IActionResult> Accept(int id, [FromBody] RespondRequest? request)
    {
        var me = Me();
        var h = await _context.ShiftHandovers.Include(x => x.Items).Include(x => x.FromStaff).FirstOrDefaultAsync(x => x.Id == id);
        if (h == null) return NotFound(new { success = false, message = "Không tìm thấy phiếu bàn giao." });
        if (h.ToStaffId != me) return StatusCode(403, new { success = false, message = "Chỉ người được giao mới nhận ca này." });
        if (h.Status != ShiftHandoverStatus.Pending) return BadRequest(new { success = false, message = "Phiếu này đã được xử lý." });
        var note = request?.Note?.Trim();
        if (note?.Length > 500) return BadRequest(new { success = false, message = "Ghi chú tối đa 500 ký tự." });

        var ids = h.Items.Select(i => i.RentalId).ToList();
        var rentals = await _context.Rentals.Where(r => ids.Contains(r.Id)).ToListAsync();
        var moved = new List<string>();
        foreach (var item in h.Items)
        {
            var r = rentals.FirstOrDefault(x => x.Id == item.RentalId);
            // Đơn đã đóng, hoặc đã được giao cho người khác trong lúc chờ: giữ nguyên
            if (r == null || r.AssignedStaffId != h.FromStaffId || !OpenStatuses.Contains(r.Status)) continue;
            r.AssignedStaffId = me;
            item.Transferred = true;
            moved.Add(r.BookingCode);
            _context.AuditLogs.Add(new AuditLog
            {
                UserId = me, Action = "ASSIGN_RENTAL", EntityName = "Rental", EntityId = r.Id,
                NewValues = JsonSerializer.Serialize(new { r.BookingCode, Status = r.Status.ToString(), Details = new { From = h.FromStaffId, To = me, Via = h.HandoverCode } }),
                IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(), Timestamp = DateTime.UtcNow
            });
        }
        h.Status = ShiftHandoverStatus.Accepted;
        h.RespondedAt = DateTime.UtcNow;
        h.ResponseNote = string.IsNullOrWhiteSpace(note) ? null : note;
        var meName = User.FindFirstValue("FullName") ?? "Người nhận";
        Notify(h.FromStaffId, "Ca của bạn đã được nhận", $"{meName} đã nhận ca, {moved.Count} đơn chuyển sang người nhận phụ trách.{(note != null ? " Ghi chú: " + note : "")}", h.HandoverCode);
        Audit(me, "ACCEPT_SHIFT_HANDOVER", h.Id, new { h.HandoverCode, From = h.FromStaffId, Moved = moved, Skipped = h.Items.Count - moved.Count });
        await _context.SaveChangesAsync();
        var skipped = h.Items.Count - moved.Count;
        return Ok(new
        {
            success = true,
            message = $"Đã nhận ca: {moved.Count} đơn chuyển sang bạn phụ trách."
                + (skipped > 0 ? $" {skipped} đơn không chuyển vì đã đóng hoặc đã đổi người phụ trách trong lúc chờ." : "")
        });
    }

    [HttpPost("{id}/reject")]
    public async Task<IActionResult> Reject(int id, [FromBody] RespondRequest? request)
    {
        var me = Me();
        var h = await _context.ShiftHandovers.FirstOrDefaultAsync(x => x.Id == id);
        if (h == null) return NotFound(new { success = false, message = "Không tìm thấy phiếu bàn giao." });
        if (h.ToStaffId != me) return StatusCode(403, new { success = false, message = "Chỉ người được giao mới từ chối được." });
        if (h.Status != ShiftHandoverStatus.Pending) return BadRequest(new { success = false, message = "Phiếu này đã được xử lý." });
        var note = request?.Note?.Trim() ?? "";
        if (note.Length < 10 || note.Length > 500)
            return BadRequest(new { success = false, message = "Ghi lý do không nhận ca (10 đến 500 ký tự), ví dụ thiếu chìa khoá hay giấy tờ xe." });
        h.Status = ShiftHandoverStatus.Rejected;
        h.RespondedAt = DateTime.UtcNow;
        h.ResponseNote = note;
        var meName = User.FindFirstValue("FullName") ?? "Người nhận";
        Notify(h.FromStaffId, "Ca của bạn chưa được nhận", $"{meName} không nhận ca. Lý do: {note} Các đơn vẫn do bạn phụ trách.", h.HandoverCode);
        // Quản trị được báo để xử lý chênh lệch giữa hai ca
        var admins = await _context.Users.AsNoTracking().Where(u => u.IsActive && u.Role == UserRole.Admin && u.Id != me && u.Id != h.FromStaffId).Select(u => u.Id).ToListAsync();
        foreach (var a in admins)
            Notify(a, "Bàn giao ca bị từ chối", $"Phiếu {h.HandoverCode}: {meName} không nhận ca. Lý do: {note}", h.HandoverCode);
        Audit(me, "REJECT_SHIFT_HANDOVER", h.Id, new { h.HandoverCode, From = h.FromStaffId, Reason = note });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã từ chối nhận ca. Người giao và quản trị được báo." });
    }

    [HttpPost("{id}/cancel")]
    public async Task<IActionResult> Cancel(int id)
    {
        var me = Me();
        var h = await _context.ShiftHandovers.FirstOrDefaultAsync(x => x.Id == id);
        if (h == null) return NotFound(new { success = false, message = "Không tìm thấy phiếu bàn giao." });
        if (h.FromStaffId != me) return StatusCode(403, new { success = false, message = "Chỉ người lập phiếu mới huỷ được." });
        if (h.Status != ShiftHandoverStatus.Pending) return BadRequest(new { success = false, message = "Chỉ huỷ được phiếu đang chờ nhận." });
        h.Status = ShiftHandoverStatus.Cancelled;
        var meName = User.FindFirstValue("FullName") ?? "Người giao";
        Notify(h.ToStaffId, "Bàn giao ca đã huỷ", $"{meName} đã huỷ phiếu bàn giao, bạn không cần nhận ca này.", h.HandoverCode);
        Audit(me, "CANCEL_SHIFT_HANDOVER", h.Id, new { h.HandoverCode });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã huỷ phiếu bàn giao." });
    }

    private void Notify(int userId, string title, string body, string code)
    {
        var t = $"{title} ({code})";
        _context.Notifications.Add(new Notification
        {
            UserId = userId,
            Kind = "STAFF_SHIFT_HANDOVER",
            Title = t.Length > 150 ? t[..150] : t,
            Body = body.Length > 1000 ? body[..1000] : body,
            CreatedAt = DateTime.UtcNow,
            EmailStatus = EmailDelivery.Queued
        });
    }

    private void Audit(int me, string action, int entityId, object details)
    {
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = me, Action = action, EntityName = "ShiftHandover", EntityId = entityId,
            NewValues = JsonSerializer.Serialize(details),
            IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(), Timestamp = DateTime.UtcNow
        });
    }

    public class HandoverSummary
    {
        public int PendingConfirmation { get; set; }
        public int Overdue { get; set; }
        public int PickupsToday { get; set; }
        public int ReturnsToday { get; set; }
        public int Unassigned { get; set; }
        public int CashTransactionsToday { get; set; }
        public bool CashClosed { get; set; }
    }
}
