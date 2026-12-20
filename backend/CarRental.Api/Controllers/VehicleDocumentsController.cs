using System.Security.Claims;
using System.Security.Cryptography;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;
using CarRental.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CarRental.Api.Controllers;

/// <summary>Hồ sơ đăng kiểm và bảo hiểm của từng xe.</summary>
[ApiController]
[Route("api/vehicle-documents")]
[Authorize(Roles = "Admin,Staff")]
public class VehicleDocumentsController : ControllerBase
{
    private const long MaxScanBytes = 10_000_000;
    private readonly CarRentalDbContext _context;
    private readonly ISecureStorageService _storage;

    public VehicleDocumentsController(CarRentalDbContext context, ISecureStorageService storage)
    {
        _context = context;
        _storage = storage;
    }

    private static DateOnly TodayVn => DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));
    private int? UserId => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) && id > 0 ? id : null;

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var today = TodayVn;
        var rows = await _context.VehicleDocuments.AsNoTracking()
            .Where(d => d.Vehicle!.IsActive)
            .OrderByDescending(d => d.ExpiryDate)
            .Select(d => new
            {
                d.Id,
                d.VehicleId,
                DocumentType = d.DocumentType.ToString(),
                d.DocumentNumber,
                d.ExpiryDate,
                HasScan = d.ScanPath != null,
                d.Note,
                d.CreatedAt,
                d.VerifiedAt,
                d.VoidedAt,
                d.VoidReason
            })
            .ToListAsync();
        return Ok(new
        {
            success = true,
            data = rows.Select(d => new
            {
                d.Id,
                d.VehicleId,
                d.DocumentType,
                d.DocumentNumber,
                d.ExpiryDate,
                DaysLeft = d.ExpiryDate.DayNumber - today.DayNumber,
                d.HasScan,
                d.Note,
                d.CreatedAt,
                d.VerifiedAt,
                d.VoidedAt,
                d.VoidReason
            })
        });
    }

    [HttpPost]
    [RequestSizeLimit(12_000_000)]
    public async Task<IActionResult> Add([FromForm] AddVehicleDocumentRequest request)
    {
        if (!Enum.IsDefined(request.DocumentType)) return Fail("Chọn loại giấy tờ.");
        if (request.ExpiryDate == null) return Fail("Nhập ngày hết hạn ghi trên giấy tờ.");
        var today = TodayVn;
        if (request.ExpiryDate < today.AddYears(-5) || request.ExpiryDate > today.AddYears(5)) return Fail("Ngày hết hạn không hợp lý. Kiểm tra lại năm.");

        var vehicle = await _context.Vehicles.FirstOrDefaultAsync(v => v.Id == request.VehicleId && v.IsActive);
        if (vehicle == null) return NotFound(new { success = false, message = "Không tìm thấy xe." });
        if (await _context.VehicleDocuments.AnyAsync(d => d.VehicleId == vehicle.Id && d.DocumentType == request.DocumentType && d.ExpiryDate == request.ExpiryDate && d.VoidedAt == null))
        {
            return Fail("Giấy tờ này với cùng ngày hết hạn đã được lưu.");
        }

        // Nhân viên nhập giấy tờ mới phải kèm bản scan; bản ghi chỉ có hiệu lực cho thuê sau khi Admin đối chiếu và xác nhận
        var isAdmin = User.IsInRole("Admin");
        if (!isAdmin && request.Scan == null) return Fail("Nhân viên thêm giấy tờ phải kèm bản scan để quản trị viên đối chiếu.");
        var doc = new VehicleDocument
        {
            VehicleId = vehicle.Id,
            DocumentType = request.DocumentType,
            DocumentNumber = Trim(request.DocumentNumber, 60),
            ExpiryDate = request.ExpiryDate.Value,
            Note = Trim(request.Note, 300),
            CreatedByUserId = UserId,
            VerifiedAt = isAdmin ? DateTime.UtcNow : null,
            VerifiedByUserId = isAdmin ? UserId : null
        };
        if (request.Scan != null)
        {
            var error = await StoreScanAsync(doc, request.Scan);
            if (error != null) return Fail(error);
        }
        _context.VehicleDocuments.Add(doc);
        Audit("ADD_VEHICLE_DOCUMENT", vehicle.Id, new { vehicle.LicensePlate, Type = doc.DocumentType.ToString(), doc.DocumentNumber, doc.ExpiryDate, doc.ScanSha256 });
        await _context.SaveChangesAsync();

        var expired = doc.ExpiryDate < today;
        return Ok(new { success = true, message = expired ? "Đã lưu. Giấy tờ này đã hết hạn nên xe chưa được cho thuê." : isAdmin ? "Đã lưu giấy tờ xe." : "Đã lưu, chờ quản trị viên đối chiếu bản scan rồi mới tính hạn cho thuê.", data = new { doc.Id } });
    }

    /// <summary>Admin đối chiếu bản scan với số liệu đã nhập và xác nhận giấy tờ do nhân viên thêm</summary>
    [HttpPost("{id:int}/verify")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Verify(int id)
    {
        var doc = await _context.VehicleDocuments.FirstOrDefaultAsync(d => d.Id == id && d.VoidedAt == null);
        if (doc == null) return NotFound(new { success = false, message = "Không tìm thấy giấy tờ, hoặc đã huỷ." });
        if (doc.VerifiedAt != null) return Fail("Giấy tờ này đã được xác nhận.");
        if (doc.ScanPath == null) return Fail("Chưa có bản scan để đối chiếu.");
        doc.VerifiedAt = DateTime.UtcNow;
        doc.VerifiedByUserId = UserId;
        Audit("VERIFY_VEHICLE_DOCUMENT", doc.VehicleId, new { DocumentId = doc.Id, Type = doc.DocumentType.ToString(), doc.DocumentNumber, doc.ExpiryDate });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã xác nhận giấy tờ." });
    }

    /// <summary>Bổ sung bản scan cho giấy tờ chưa có. Đã có thì không ghi đè.</summary>
    [HttpPost("{id:int}/scan")]
    [RequestSizeLimit(12_000_000)]
    public async Task<IActionResult> AttachScan(int id, [FromForm] AttachVehicleScanRequest request)
    {
        var doc = await _context.VehicleDocuments.FirstOrDefaultAsync(d => d.Id == id && d.VoidedAt == null);
        if (doc == null) return NotFound(new { success = false, message = "Không tìm thấy giấy tờ." });
        if (doc.ScanPath != null) return Fail("Giấy tờ này đã có bản scan. Nếu scan sai, huỷ bản ghi rồi thêm lại.");
        if (request.Scan == null) return Fail("Chọn tệp scan.");
        var error = await StoreScanAsync(doc, request.Scan);
        if (error != null) return Fail(error);
        Audit("ATTACH_VEHICLE_DOCUMENT_SCAN", doc.VehicleId, new { DocumentId = doc.Id, doc.ScanSha256 });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã lưu bản scan." });
    }

    [HttpGet("{id:int}/scan")]
    public async Task<IActionResult> OpenScan(int id)
    {
        var doc = await _context.VehicleDocuments.AsNoTracking().FirstOrDefaultAsync(d => d.Id == id);
        if (doc?.ScanPath == null) return NotFound(new { success = false, message = "Giấy tờ này chưa có bản scan." });
        Audit("OPEN_VEHICLE_DOCUMENT_SCAN", doc.VehicleId, new { DocumentId = doc.Id });
        await _context.SaveChangesAsync();
        var (stream, contentType, _) = await _storage.GetFileStreamAsync(doc.ScanPath);
        if (stream == null) return NotFound(new { success = false, message = "Không tìm thấy tệp trong kho lưu trữ." });

        byte[] bytes;
        await using (stream)
        {
            using var ms = new MemoryStream();
            await stream.CopyToAsync(ms);
            bytes = ms.ToArray();
        }
        if (HashOf(bytes) != doc.ScanSha256)
        {
            return Conflict(new { success = false, message = "Tệp scan đã bị thay đổi so với lúc lưu. Không dùng bản này." });
        }
        return File(bytes, contentType);
    }

    /// <summary>Huỷ bản ghi nhập sai (chỉ Admin). Bản ghi vẫn giữ lại để tra cứu.</summary>
    [HttpPost("{id:int}/void")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> VoidDocument(int id, [FromBody] VoidVehicleDocumentRequest request)
    {
        var reason = Trim(request.Reason, 300);
        if (reason == null || reason.Length < 5) return Fail("Nhập lý do huỷ (ít nhất 5 ký tự).");
        var doc = await _context.VehicleDocuments.FirstOrDefaultAsync(d => d.Id == id && d.VoidedAt == null);
        if (doc == null) return NotFound(new { success = false, message = "Không tìm thấy giấy tờ, hoặc đã huỷ trước đó." });
        doc.VoidedAt = DateTime.UtcNow;
        doc.VoidReason = reason;
        Audit("VOID_VEHICLE_DOCUMENT", doc.VehicleId, new { DocumentId = doc.Id, Type = doc.DocumentType.ToString(), doc.ExpiryDate, Reason = reason });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã huỷ bản ghi." });
    }

    private BadRequestObjectResult Fail(string message) => BadRequest(new { success = false, message });

    private static string? Trim(string? value, int max)
    {
        var text = value?.Trim();
        return string.IsNullOrEmpty(text) ? null : text.Length > max ? text[..max] : text;
    }

    private static string HashOf(byte[] bytes) => "SHA-256:" + Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();

    private async Task<string?> StoreScanAsync(VehicleDocument doc, IFormFile file)
    {
        if (file.Length == 0) return "Tệp scan rỗng.";
        if (file.Length > MaxScanBytes) return "Tệp scan vượt quá 10 MB.";
        using var ms = new MemoryStream();
        await file.CopyToAsync(ms);
        var bytes = ms.ToArray();

        // Nhận dạng theo nội dung tệp, không tin phần mở rộng do trình duyệt gửi
        var ext = bytes.AsSpan().StartsWith("%PDF"u8) ? ".pdf"
            : bytes.AsSpan().StartsWith(new byte[] { 0xFF, 0xD8, 0xFF }) ? ".jpg"
            : bytes.AsSpan().StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47 }) ? ".png"
            : null;
        if (ext == null) return "Bản scan phải là PDF, JPG hoặc PNG.";

        ms.Position = 0;
        var (path, _, _) = await _storage.SaveFileAsync(ms, "scan" + ext, "vehicle-documents");
        doc.ScanPath = path;
        doc.ScanSha256 = HashOf(bytes);
        return null;
    }

    private void Audit(string action, int vehicleId, object values) => _context.AuditLogs.Add(new AuditLog
    {
        UserId = UserId,
        Action = action,
        EntityName = "Vehicle",
        EntityId = vehicleId,
        NewValues = System.Text.Json.JsonSerializer.Serialize(values),
        Timestamp = DateTime.UtcNow
    });
}

public class AddVehicleDocumentRequest
{
    public int VehicleId { get; set; }
    public VehicleDocumentType DocumentType { get; set; }
    public string? DocumentNumber { get; set; }
    public DateOnly? ExpiryDate { get; set; }
    public string? Note { get; set; }
    public IFormFile? Scan { get; set; }
}

public class AttachVehicleScanRequest
{
    public IFormFile? Scan { get; set; }
}

public class VoidVehicleDocumentRequest
{
    public string? Reason { get; set; }
}
