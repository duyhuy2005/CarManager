using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Infrastructure.Data;
using CarRental.Api.Services;

namespace CarRental.Api.Controllers;

[ApiController]
[Route("api/secure-documents")]
// Kho tệp bảo mật (CCCD, GPLX, hợp đồng scan): chỉ Admin mở trực tiếp, theo mã bản ghi, có ghi nhật ký.
// Nhân viên xem giấy tờ qua đúng hồ sơ được giao (đăng ký ký gửi, duyệt GPLX), không mở tệp tuỳ ý.
[Authorize(Roles = "Admin")]
public class SecureDocumentsController : ControllerBase
{
    private readonly CarRentalDbContext _context;
    private readonly ISecureStorageService _storageService;

    public SecureDocumentsController(CarRentalDbContext context, ISecureStorageService storageService)
    {
        _context = context;
        _storageService = storageService;
    }

    /// <summary>
    /// Xem tài liệu an toàn bằng Id bản ghi (Không để lộ đường dẫn vật lý trên server)
    /// </summary>
    [HttpGet("{id}/view")]
    public async Task<IActionResult> ViewDocument(int id)
    {
        var doc = await _context.SecureDocuments.FindAsync(id);
        if (doc == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy tài liệu yêu cầu." });
        }

        int.TryParse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value, out var userId);
        _context.AuditLogs.Add(new CarRental.Api.Domain.Entities.AuditLog
        {
            UserId = userId > 0 ? userId : null,
            Action = "OPEN_SECURE_DOCUMENT",
            EntityName = doc.EntityType,
            EntityId = doc.EntityId,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { DocumentId = doc.Id }),
            IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        var (stream, contentType, originalName) = await _storageService.GetFileStreamAsync(doc.StorageRelativePath);
        if (stream == null)
        {
            return NotFound(new { success = false, message = "Tệp tin vật lý không tồn tại trên hệ thống lưu trữ." });
        }

        return File(stream, contentType);
    }
}
