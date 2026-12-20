using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Infrastructure.Data;

namespace CarRental.Api.Controllers;

/// <summary>Thông báo của chính người đang đăng nhập</summary>
[ApiController]
[Route("api/[controller]")]
[Authorize]
public class NotificationsController : ControllerBase
{
    private readonly CarRentalDbContext _context;

    public NotificationsController(CarRentalDbContext context) => _context = context;

    private int Me => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] int take = 30)
    {
        var me = Me;
        take = Math.Clamp(take, 1, 100);
        var items = await _context.Notifications.AsNoTracking()
            .Where(n => n.UserId == me)
            .OrderByDescending(n => n.CreatedAt).Take(take)
            .Select(n => new { n.Id, n.RentalId, n.Kind, n.Title, n.Body, n.CreatedAt, n.ReadAt, EmailStatus = n.EmailStatus.ToString() })
            .ToListAsync();
        var unread = await _context.Notifications.CountAsync(n => n.UserId == me && n.ReadAt == null);
        return Ok(new { success = true, unread, data = items });
    }

    [HttpPost("{id:int}/read")]
    public async Task<IActionResult> Read(int id)
    {
        var n = await _context.Notifications.FirstOrDefaultAsync(x => x.Id == id && x.UserId == Me);
        if (n == null) return NotFound(new { success = false, message = "Không tìm thấy thông báo." });
        n.ReadAt ??= DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("read-all")]
    public async Task<IActionResult> ReadAll()
    {
        var me = Me;
        var now = DateTime.UtcNow;
        var count = await _context.Notifications.Where(n => n.UserId == me && n.ReadAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.ReadAt, now));
        return Ok(new { success = true, count });
    }
}
