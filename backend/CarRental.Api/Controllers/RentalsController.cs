using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;
using CarRental.Api.Services;

namespace CarRental.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class RentalsController : ControllerBase
{
    private readonly CarRentalDbContext _context;
    private readonly IScheduleConflictValidator _conflictValidator;

    private readonly ISecureStorageService _storage;

    public RentalsController(CarRentalDbContext context, IScheduleConflictValidator conflictValidator, ISecureStorageService storage)
    {
        _context = context;
        _conflictValidator = conflictValidator;
        _storage = storage;
    }

    internal static string? DetectImageExtension(byte[] bytes)
    {
        var span = bytes.AsSpan();
        if (span.StartsWith(new byte[] { 0xFF, 0xD8, 0xFF })) return ".jpg";
        if (span.StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47 })) return ".png";
        if (bytes.Length > 12 && span[..4].SequenceEqual("RIFF"u8) && span.Slice(8, 4).SequenceEqual("WEBP"u8)) return ".webp";
        return null;
    }

    private const long MaxHandoverPhotoBytes = 10 * 1024 * 1024;
    private static string HandoverPhotoFolder(int rentalId) => $"handover-photos/{rentalId}";

    /// <summary>Ảnh biên bản chỉ nhận đường dẫn tệp đã tải lên cho chính đơn này, không nhận ảnh nhúng hay link ngoài</summary>
    /// <summary>Đủ 5 ảnh (đầu, đuôi, hai sườn, taplo) và đều là ảnh tải lên cho đúng đơn này</summary>
    private static bool HasAllHandoverPhotos(int rentalId, params string?[] photos) =>
        photos.All(u => !string.IsNullOrWhiteSpace(u) && IsOwnHandoverPhoto(u, rentalId));

    private static string NormalizeName(string? name) =>
        string.Join(' ', (name ?? "").Trim().ToLowerInvariant().Split(' ', StringSplitOptions.RemoveEmptyEntries));

    /// <summary>
    /// Khách ký biên bản giấy tại quầy: nhân viên phải đánh dấu và gõ đúng họ tên khách trên hồ sơ.
    /// Trả về lý do từ chối, hoặc null nếu hợp lệ.
    /// </summary>
    private static string? OnSiteSignatureProblem(Rental rental, bool agreed, string? signerName)
    {
        if (!agreed) return "Chỉ hoàn tất tại quầy khi khách đã ký biên bản giấy. Nếu khách không có mặt, gửi biên bản để khách xác nhận trên ứng dụng.";
        if (NormalizeName(signerName) != NormalizeName(rental.Customer?.FullName))
            return "Họ tên người ký phải trùng họ tên khách trên hồ sơ thuê.";
        return null;
    }

    private string StaffDisplayName() => User.FindFirstValue("FullName") ?? User.FindFirstValue(ClaimTypes.Name) ?? "nhân viên";

    private static bool IsOwnHandoverPhoto(string? value, int rentalId) =>
        string.IsNullOrWhiteSpace(value) ||
        (value.StartsWith(HandoverPhotoFolder(rentalId) + "/", StringComparison.Ordinal) && !value.Contains("..") && value.Length <= 200);

    /// <summary>
    /// Nhân viên tải một ảnh biên bản (đầu, đuôi, hai sườn, taplo) lên kho tệp. Trả về đường dẫn để gửi kèm biên bản.
    /// </summary>
    [HttpPost("{id}/handover-photo")]
    [Authorize(Roles = "Admin,Staff")]
    [RequestSizeLimit(12_000_000)]
    public async Task<IActionResult> UploadHandoverPhoto(int id, IFormFile? file)
    {
        var rental = await _context.Rentals.AsNoTracking().FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.Status != RentalStatus.Deposited && rental.Status != RentalStatus.InProgress)
        {
            return BadRequest(new { success = false, message = "Chỉ tải ảnh biên bản cho đơn đang chờ giao hoặc đang thuê." });
        }
        if (file == null || file.Length == 0) return BadRequest(new { success = false, message = "Chưa chọn ảnh." });
        if (file.Length > MaxHandoverPhotoBytes) return BadRequest(new { success = false, message = "Ảnh vượt quá 10 MB." });

        using var ms = new MemoryStream();
        await file.CopyToAsync(ms);
        var bytes = ms.ToArray();
        // Nhận dạng theo nội dung tệp, không tin phần mở rộng do trình duyệt gửi
        var ext = DetectImageExtension(bytes);
        if (ext == null) return BadRequest(new { success = false, message = "Ảnh phải là JPG, PNG hoặc WEBP." });

        ms.Position = 0;
        var (path, _, size) = await _storage.SaveFileAsync(ms, "photo" + ext, HandoverPhotoFolder(id));
        return Ok(new { success = true, path, size });
    }

    public class HandoverSampleDto
    {
        public string? Url { get; set; }
    }

    /// <summary>Dùng ảnh trong hồ sơ của đúng chiếc xe làm ảnh mẫu cho biên bản. Tệp nằm trong thư mục "mau" để mọi nơi hiện ảnh đều ghi rõ là ảnh mẫu.</summary>
    [HttpPost("{id}/handover-photo-sample")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> UseHandoverSample(int id, [FromBody] HandoverSampleDto dto)
    {
        var rental = await _context.Rentals.AsNoTracking().Include(r => r.Vehicle).FirstOrDefaultAsync(r => r.Id == id);
        if (rental?.Vehicle == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.Status != RentalStatus.Deposited && rental.Status != RentalStatus.InProgress)
            return BadRequest(new { success = false, message = "Chỉ thêm ảnh biên bản cho đơn đang chờ giao hoặc đang thuê." });
        var prefix = VehiclesController.PhotoUrlPrefix;
        var photo = VehiclesController.PhotosOf(rental.Vehicle).FirstOrDefault(p => p.Url == dto.Url && p.Url.StartsWith(prefix, StringComparison.Ordinal));
        if (photo == null) return BadRequest(new { success = false, message = "Ảnh này không có trong hồ sơ của xe." });
        var (stream, _, _) = await _storage.GetFileStreamAsync($"{VehiclesController.PhotoFolder}/{photo.Url[prefix.Length..]}");
        if (stream == null) return NotFound(new { success = false, message = "Không còn tệp ảnh này." });
        await using (stream)
        {
            var (path, _, _) = await _storage.SaveFileAsync(stream, "photo" + Path.GetExtension(photo.Url), HandoverPhotoFolder(id) + "/mau");
            return Ok(new { success = true, path });
        }
    }

    /// <summary>Khách đánh giá xe sau chuyến đã hoàn tất; mỗi đơn một lần</summary>
    [HttpPost("{id}/review")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> ReviewRental(int id, [FromBody] ReviewRentalRequest request)
    {
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId);
        var rental = await _context.Rentals.AsNoTracking().FirstOrDefaultAsync(r => r.Id == id && r.CustomerId == userId);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.Status != RentalStatus.Completed) return BadRequest(new { success = false, message = "Chỉ đánh giá được chuyến đã hoàn tất." });
        if (request.Rating is < 1 or > 5) return BadRequest(new { success = false, message = "Chọn từ 1 đến 5 sao." });
        var comment = request.Comment?.Trim();
        if (comment?.Length > 500) return BadRequest(new { success = false, message = "Nhận xét tối đa 500 ký tự." });
        if (await _context.VehicleReviews.AnyAsync(v => v.RentalId == id)) return BadRequest(new { success = false, message = "Chuyến này đã được đánh giá." });
        _context.VehicleReviews.Add(new VehicleReview
        {
            RentalId = id, VehicleId = rental.VehicleId, CustomerId = userId, Rating = request.Rating,
            Comment = string.IsNullOrEmpty(comment) ? null : comment, CreatedAt = DateTime.UtcNow
        });
        try { await _context.SaveChangesAsync(); }
        catch (DbUpdateException) { return BadRequest(new { success = false, message = "Chuyến này đã được đánh giá." }); }
        return Ok(new { success = true, message = "Cảm ơn bạn đã đánh giá." });
    }

    /// <summary>Hoá đơn bán hàng đã xuất cho đơn: khách của đơn hoặc nhân viên xem để in hay lưu PDF</summary>
    [HttpGet("{id}/invoice")]
    [Authorize]
    public async Task<IActionResult> GetRentalInvoice(int id)
    {
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId);
        var rental = await _context.Rentals.AsNoTracking().Include(r => r.Vehicle).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null || (User.IsInRole("Customer") && rental.CustomerId != userId)) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        var inv = await _context.SalesInvoices.AsNoTracking().Where(i => i.RentalId == id && i.Status == SalesInvoiceStatus.Issued).OrderByDescending(i => i.IssuedAt).FirstOrDefaultAsync();
        if (inv == null) return NotFound(new { success = false, message = "Đơn này chưa được xuất hoá đơn. Liên hệ cơ sở nếu bạn cần hoá đơn." });
        var f = await FacilityPolicy.LoadAsync(_context);
        return Ok(new
        {
            success = true,
            data = new
            {
                inv.InvoiceNo, inv.IssuedAt, inv.BuyerName, inv.BuyerTaxCode, inv.BuyerAddress, inv.BuyerEmail, inv.Description,
                inv.AmountBeforeTax, inv.VatRate, inv.VatAmount, inv.TotalAmount,
                rental.BookingCode, Vehicle = rental.Vehicle != null ? $"{rental.Vehicle.Make} {rental.Vehicle.Model} {rental.Vehicle.LicensePlate}" : null,
                Seller = new { Name = f.FacilityName, Address = f.FacilityAddress, f.BusinessRegistration, f.Hotline }
            }
        });
    }

    private static string DepositProofFolder(int rentalId) => $"deposit-proofs/{rentalId}";

    /// <summary>Khách chọn đóng cọc tiền mặt tại cơ sở: báo nhân viên, không tạo giao dịch và không gia hạn giữ xe</summary>
    [HttpPost("{id}/deposit-cash-request")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> RequestCashDeposit(int id)
    {
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId);
        var rental = await _context.Rentals.Include(r => r.Transactions).Include(r => r.Contract).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null || rental.CustomerId != userId) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.Status != RentalStatus.Confirmed || rental.Transactions.Any(t => t.TransactionType == TransactionType.DepositPayment))
            return BadRequest(new { success = false, message = "Đơn này không còn chờ đặt cọc." });
        if (rental.Contract?.SignedAt == null)
            return BadRequest(new { success = false, message = "Ký hợp đồng trước khi đặt cọc." });
        if (rental.DepositReportedAt != null)
            return BadRequest(new { success = false, message = "Bạn đã báo chuyển khoản cọc, cơ sở đang đối chiếu sao kê." });
        if (rental.DepositDueAt is DateTime due && due < DateTime.UtcNow)
            return BadRequest(new { success = false, message = "Đã quá hạn đặt cọc của đơn này." });
        if (rental.DepositCashRequestedAt == null)
        {
            rental.DepositCashRequestedAt = DateTime.UtcNow;
            var before = rental.DepositDueAt is DateTime d ? $" trước {Notifier.Vn(d)}" : "";
            Audit("REQUEST_CASH_DEPOSIT", rental, new { rental.DepositAmount });
            await Notifier.AddStaffAsync(_context, rental, "DEPOSIT_CASH_REQUESTED", "Khách đặt cọc tiền mặt",
                $"Khách sẽ mang {rental.DepositAmount:N0} đ tiền cọc đến cơ sở{before}. Nhận đủ tiền rồi ghi nhận cọc trong đơn.");
            await _context.SaveChangesAsync();
        }
        return Ok(new { success = true, message = "Đã báo cơ sở. Mang tiền cọc đến trước hạn giữ xe, nhân viên ghi nhận là xong." });
    }

    /// <summary>Khách tải ảnh biên lai chuyển khoản cọc của đơn mình (trước khi báo đã chuyển)</summary>
    [HttpPost("{id}/deposit-proof")]
    [Authorize(Roles = "Customer")]
    [RequestSizeLimit(12_000_000)]
    public async Task<IActionResult> UploadDepositProof(int id, IFormFile? file)
    {
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId);
        var rental = await _context.Rentals.Include(r => r.Transactions).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null || rental.CustomerId != userId) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.Status != RentalStatus.Confirmed || rental.DepositReportedAt != null || rental.Transactions.Any(t => t.TransactionType == TransactionType.DepositPayment))
            return BadRequest(new { success = false, message = "Đơn này không còn chờ báo chuyển cọc." });
        if (file == null || file.Length == 0) return BadRequest(new { success = false, message = "Chưa chọn ảnh." });
        if (file.Length > MaxHandoverPhotoBytes) return BadRequest(new { success = false, message = "Ảnh vượt quá 10 MB." });
        using var ms = new MemoryStream();
        await file.CopyToAsync(ms);
        var ext = DetectImageExtension(ms.ToArray());
        if (ext == null) return BadRequest(new { success = false, message = "Ảnh phải là JPG, PNG hoặc WEBP." });
        ms.Position = 0;
        var (path, _, _) = await _storage.SaveFileAsync(ms, "proof" + ext, DepositProofFolder(id));
        rental.DepositProofPath = path;
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã tải ảnh biên lai." });
    }

    /// <summary>Xem ảnh biên lai cọc: đúng khách của đơn hoặc nhân viên</summary>
    [HttpGet("{id}/deposit-proof")]
    [Authorize]
    public async Task<IActionResult> GetDepositProof(int id)
    {
        var rental = await _context.Rentals.AsNoTracking().FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null || rental.DepositProofPath == null) return NotFound();
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId);
        if (User.IsInRole("Customer") && rental.CustomerId != userId) return NotFound();
        if (!rental.DepositProofPath.StartsWith(DepositProofFolder(id) + "/") || rental.DepositProofPath.Contains("..")) return NotFound();
        var (stream, contentType, _) = await _storage.GetFileStreamAsync(rental.DepositProofPath);
        if (stream == null) return NotFound();
        Response.Headers.CacheControl = "private, no-store";
        return File(stream, contentType);
    }

    private static string[] DamagePhotos(VehicleDamage damage)
    {
        if (string.IsNullOrWhiteSpace(damage.SecurePhotoPathsJson)) return Array.Empty<string>();
        try { return System.Text.Json.JsonSerializer.Deserialize<string[]>(damage.SecurePhotoPathsJson) ?? Array.Empty<string>(); }
        catch (System.Text.Json.JsonException) { return Array.Empty<string>(); }
    }

    /// <summary>Xem ảnh biên bản: nhân viên, hoặc đúng khách của đơn. Chỉ trả ảnh đang gắn trong biên bản hoặc vết hỏng của đơn.</summary>
    [HttpGet("{id}/handover-photo")]
    [Authorize]
    public async Task<IActionResult> GetHandoverPhoto(int id, [FromQuery] string path)
    {
        var rental = await _context.Rentals.AsNoTracking().Include(r => r.HandoverRecords).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound();
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId);
        if (User.IsInRole("Customer") && rental.CustomerId != userId) return Forbid();
        var attached = rental.HandoverRecords.SelectMany(h => new[] { h.FrontImageUrl, h.RearImageUrl, h.LeftSideImageUrl, h.RightSideImageUrl, h.DashboardImageUrl });
        // Nhân viên xem được ảnh vừa tải (chưa gửi kèm biên bản); khách chỉ xem ảnh đã gắn vào biên bản
        var damages = await _context.VehicleDamages.AsNoTracking().Where(d => d.RentalId == id && d.HandoverRecordId != null).ToListAsync();
        var allowed = attached.Contains(path) || damages.Any(d => DamagePhotos(d).Contains(path)) || (!User.IsInRole("Customer") && IsOwnHandoverPhoto(path, id) && !string.IsNullOrWhiteSpace(path));
        if (!allowed) return NotFound();
        var (stream, contentType, _) = await _storage.GetFileStreamAsync(path);
        if (stream == null) return NotFound();
        Response.Headers.CacheControl = "private, max-age=86400";
        return File(stream, contentType);
    }

    [HttpGet]
    public async Task<IActionResult> GetRentals([FromQuery] RentalStatus? status)
    {
        var role = User.FindFirstValue(ClaimTypes.Role);
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(userIdStr, out var currentUserId);
        // Khách chỉ thấy số liệu của chính đơn mình: không thấy ghi chú nội bộ, chia doanh thu với chủ xe, biên bản của khách trước
        var isCustomer = role == UserRole.Customer.ToString();

        var query = _context.Rentals
            .AsNoTracking()
            .Include(r => r.Vehicle)
            .Include(r => r.Customer)
            .Include(r => r.Contract)
            .Include(r => r.HandoverRecords)
            .AsQueryable();

        // Khách hàng CHỈ ĐƯỢC XEM ĐƠN CỦA CHÍNH MÌNH (Bảo mật bắt buộc)
        if (role == UserRole.Customer.ToString())
        {
            query = query.Where(r => r.CustomerId == currentUserId);
        }

        if (status.HasValue)
        {
            query = query.Where(r => r.Status == status.Value);
        }

        var list = await query
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new
            {
                r.Id,
                r.BookingCode,
                r.CustomerId,
                CustomerName = r.Customer != null ? r.Customer.FullName : "",
                CustomerPhone = r.Customer != null ? r.Customer.PhoneNumber : "",
                CustomerPhoneVerified = r.Customer != null && r.Customer.IsPhoneVerified,
                MyReviewRating = _context.VehicleReviews.Where(v => v.RentalId == r.Id).Select(v => (int?)v.Rating).FirstOrDefault(),
                HasInvoice = _context.SalesInvoices.Any(i => i.RentalId == r.Id && i.Status == SalesInvoiceStatus.Issued),
                // Khách cần lưu ý: chỉ nhân viên, quản trị thấy
                CustomerRiskLevel = !isCustomer && r.Customer != null ? (int)r.Customer.RiskLevel : 0,
                CustomerRiskNote = !isCustomer && r.Customer != null ? r.Customer.RiskNote : null,
                r.VehicleId,
                VehicleName = r.Vehicle != null ? $"{r.Vehicle.Make} {r.Vehicle.Model} ({r.Vehicle.LicensePlate})" : "",
                VehiclePlate = r.Vehicle != null ? r.Vehicle.LicensePlate : "",
                VehicleThumbnail = r.Vehicle != null ? r.Vehicle.ThumbnailUrl : "",
                // Số liệu để biên bản giao xe tự điền đúng: km hiện tại của xe, lần nhận xe gần nhất và phụ kiện lần giao trước
                VehicleOdometerKm = r.Vehicle != null ? r.Vehicle.CurrentOdometerKm : 0,
                VehicleFuelLevelPercent = r.Vehicle != null ? r.Vehicle.FuelLevelPercent : 0,
                LastVehicleReturn = _context.VehicleHandoverRecords
                    .Where(h => !isCustomer && h.Rental!.VehicleId == r.VehicleId && h.RentalId != r.Id && h.Rental.StartDate < r.StartDate && h.HandoverType == HandoverType.Return)
                    .OrderByDescending(h => h.HandoverTime)
                    .Select(h => new { h.HandoverTime, h.OdometerKm, h.FuelLevelPercent, h.VehicleConditionNote, BookingCode = h.Rental!.BookingCode })
                    .FirstOrDefault(),
                LastVehicleAccessories = _context.VehicleHandoverRecords
                    .Where(h => !isCustomer && h.Rental!.VehicleId == r.VehicleId && h.RentalId != r.Id && h.Rental.StartDate < r.StartDate && h.HandoverType == HandoverType.Delivery && h.IncludedAccessories != null && h.IncludedAccessories != "")
                    .OrderByDescending(h => h.HandoverTime)
                    .Select(h => h.IncludedAccessories)
                    .FirstOrDefault(),
                r.StartDate,
                r.EndDate,
                DeliveryMethod = r.DeliveryMethod.ToString(),
                r.DeliveryAddress,
                r.DeliveryDistanceKm,
                r.DeliveryFee,
                r.RentalDays,
                r.DailyRateSnapshot,
                r.BaseRentalFee,
                r.DepositAmount,
                r.DepositDueAt,
                r.DepositCashRequestedAt,
                r.RentReportedAt,
                r.RentReportedCash,
                r.DepositReportedAt,
                r.DepositReportReference,
                HasDepositProof = r.DepositProofPath != null,
                // Tài khoản nhận hoàn cọc khách khai: chỉ nhân viên thấy, để chuyển trả cọc
                CustomerRefundBankName = !isCustomer && r.Customer != null ? r.Customer.RefundBankName : null,
                CustomerRefundAccountNumber = !isCustomer && r.Customer != null ? r.Customer.RefundAccountNumber : null,
                CustomerRefundAccountName = !isCustomer && r.Customer != null ? r.Customer.RefundAccountName : null,
                r.TotalPenaltyAmount,
                r.DepositDeductedAmount,
                r.DepositRefundAmount,
                r.IsDepositRefunded,
                r.DepositReconcilePending,
                r.TotalAmount,
                Status = r.Status.ToString(),
                r.IsPartnerVehicle,
                PartnerId = isCustomer ? null : r.PartnerId,
                PartnerCommissionRateSnapshot = isCustomer ? null : r.PartnerCommissionRateSnapshot,
                PartnerShareAmount = isCustomer ? (decimal?)null : r.PartnerShareAmount,
                CompanyShareAmount = isCustomer ? (decimal?)null : r.CompanyShareAmount,
                IsSettledWithPartner = isCustomer ? (bool?)null : r.IsSettledWithPartner,
                r.CustomerNotes,
                StaffNotes = isCustomer ? null : r.StaffNotes,
                r.InsuranceFee,
                r.ExtraServiceFee,
                r.AddOnPassengerInsurance,
                r.AddOnChildSeat,
                r.AddOnExtendedDistanceKm,
                // Tình trạng tiền: chỉ true khi nhân viên đã ghi nhận giao dịch thật.
                // Tổng tiền thuê đã thu tính ở truy vấn riêng bên dưới: cộng trong truy vấn lớn làm SQL xin bộ nhớ quá mức và phải chờ.
                DepositPaid = r.Transactions.Any(t => t.TransactionType == TransactionType.DepositPayment),
                RentPaidAmount = 0m,
                RentPaid = false,
                RefundPaid = r.Transactions.Any(t => t.TransactionType == TransactionType.DepositRefund),
                ExtraPaid = r.Transactions.Any(t => t.TransactionType == TransactionType.ExtraFeePayment),
                r.SettlementDisputedAt,
                r.SettlementDisputeReason,
                r.DisputeResolvedAt,
                r.DisputeResolution,
                r.SettlementDueAt,
                OverdueEscalatedAt = isCustomer ? null : r.OverdueEscalatedAt,
                AssignedStaffId = isCustomer ? null : r.AssignedStaffId,
                AssignedStaffName = isCustomer || r.AssignedStaff == null ? null : r.AssignedStaff.FullName,
                LastContactAt = (DateTime?)null,
                ExtensionRequestedTo = (DateTime?)null,
                r.CreatedAt,
                r.ConfirmedAt,
                Contract = r.Contract == null ? null : new
                {
                    r.Contract.Id,
                    r.Contract.ContractCode,
                    Status = r.Contract.Status.ToString(),
                    r.Contract.SignedAt,
                    r.Contract.CustomerSignatureName,
                    r.Contract.CustomerSignedAt,
                    r.Contract.DocumentFileName
                },
                r.ReturnNotifiedAt,
                Handovers = r.HandoverRecords.OrderBy(h => h.Id).Select(h => new
                {
                    h.Id,
                    Type = h.HandoverType.ToString(),
                    h.HandoverTime,
                    h.RecipientName,
                    h.RecipientPhone,
                    h.OdometerKm,
                    h.FuelLevelPercent,
                    h.VehicleConditionNote,
                    h.IncludedAccessories,
                    h.StaffSignatureNote,
                    h.CustomerSignatureNote,
                    h.FrontImageUrl,
                    h.RearImageUrl,
                    h.LeftSideImageUrl,
                    h.RightSideImageUrl,
                    h.DashboardImageUrl,
                    h.CustomerConfirmedAt,
                    Penalty = h.HandoverType == HandoverType.Return ? new { h.ExcessKm, h.ExcessKmPenalty, h.FuelShortagePercent, h.FuelPenalty, h.LateHours, h.LatePenalty, h.CleaningPenalty, h.DamagePenalty, h.TotalPenalty } : null,
                    h.CreatedAt
                }).ToList()
            })
            .ToListAsync();

        var ids = list.Select(x => x.Id).ToList();
        var lastContact = isCustomer ? new Dictionary<int, DateTime>() : await _context.RentalFollowUps.AsNoTracking()
            .Where(f => f.Kind == FollowUpKind.Contact && ids.Contains(f.RentalId))
            .GroupBy(f => f.RentalId)
            .Select(g => new { RentalId = g.Key, At = g.Max(f => f.CreatedAt) })
            .ToDictionaryAsync(x => x.RentalId, x => x.At);
        var extensionAsk = await _context.RentalFollowUps.AsNoTracking()
            .Where(f => f.Kind == FollowUpKind.ExtensionRequest && f.HandledAt == null && ids.Contains(f.RentalId))
            .GroupBy(f => f.RentalId)
            .Select(g => new { RentalId = g.Key, To = g.Max(f => f.NewEndDate) })
            .ToDictionaryAsync(x => x.RentalId, x => x.To);
        var paidByRental = await _context.FinancialTransactions.AsNoTracking()
            .Where(t => t.TransactionType == TransactionType.RentalPayment && ids.Contains(t.RentalId))
            .GroupBy(t => t.RentalId)
            .Select(g => new { RentalId = g.Key, Paid = g.Sum(t => t.Amount) })
            .ToDictionaryAsync(x => x.RentalId, x => x.Paid);
        var data = list.Select(x =>
        {
            var paid = paidByRental.GetValueOrDefault(x.Id);
            return x with
            {
                RentPaidAmount = paid,
                RentPaid = paid > 0 && paid >= x.TotalAmount,
                LastContactAt = lastContact.TryGetValue(x.Id, out var c) ? c : (DateTime?)null,
                ExtensionRequestedTo = extensionAsk.GetValueOrDefault(x.Id)
            };
        }).ToList();

        return Ok(new { success = true, total = data.Count, data });
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> GetRentalById(int id)
    {
        var role = User.FindFirstValue(ClaimTypes.Role);
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(userIdStr, out var currentUserId);

        var r = await _context.Rentals
            .AsNoTracking()
            .Include(x => x.Vehicle)
            .Include(x => x.Customer)
            .Include(x => x.Contract)
            .Include(x => x.HandoverRecords)
            .Include(x => x.Transactions)
            .Include(x => x.Damages)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (r == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê xe." });
        }
        var myReviewRating = await _context.VehicleReviews.Where(v => v.RentalId == r.Id).Select(v => (int?)v.Rating).FirstOrDefaultAsync();
        var hasInvoice = await _context.SalesInvoices.AnyAsync(i => i.RentalId == r.Id && i.Status == SalesInvoiceStatus.Issued);

        // Kiểm tra quyền sở hữu đơn thuê
        var isCustomer = role == UserRole.Customer.ToString();
        if (isCustomer && r.CustomerId != currentUserId)
        {
            return Forbid();
        }

        var assignedName = r.AssignedStaffId == null || isCustomer ? null
            : await _context.Users.AsNoTracking().Where(u => u.Id == r.AssignedStaffId).Select(u => u.FullName).FirstOrDefaultAsync();
        var lastContactAt = isCustomer ? null : await _context.RentalFollowUps.AsNoTracking()
            .Where(f => f.RentalId == r.Id && f.Kind == FollowUpKind.Contact).MaxAsync(f => (DateTime?)f.CreatedAt);
        var extensionRequestedTo = await _context.RentalFollowUps.AsNoTracking()
            .Where(f => f.RentalId == r.Id && f.Kind == FollowUpKind.ExtensionRequest && f.HandledAt == null).MaxAsync(f => f.NewEndDate);

        var handoversList = r.HandoverRecords.OrderBy(h => h.Id).Select(h => new
        {
            h.Id,
            Type = h.HandoverType.ToString(),
            h.HandoverTime,
            h.RecipientName,
            h.RecipientPhone,
            h.OdometerKm,
            h.FuelLevelPercent,
            h.VehicleConditionNote,
            h.IncludedAccessories,
            h.StaffSignatureNote,
            h.CustomerSignatureNote,
            h.FrontImageUrl,
            h.RearImageUrl,
            h.LeftSideImageUrl,
            h.RightSideImageUrl,
            h.DashboardImageUrl,
            h.CustomerConfirmedAt,
            Penalty = h.HandoverType == HandoverType.Return ? new { h.ExcessKm, h.ExcessKmPenalty, h.FuelShortagePercent, h.FuelPenalty, h.LateHours, h.LatePenalty, h.CleaningPenalty, h.DamagePenalty, h.TotalPenalty } : null,
            h.CreatedAt
        }).ToList();

        return Ok(new
        {
            success = true,
            data = new
            {
                r.Id,
                r.BookingCode,
                r.CustomerId,
                CustomerPhoneVerified = r.Customer != null && r.Customer.IsPhoneVerified,
                MyReviewRating = myReviewRating,
                HasInvoice = hasInvoice,
                Customer = new
                {
                    r.Customer?.Id,
                    r.Customer?.FullName,
                    r.Customer?.PhoneNumber,
                    r.Customer?.Email,
                    r.Customer?.CitizenId,
                    r.Customer?.DrivingLicenseNumber,
                    r.Customer?.DrivingLicenseStatus,
                    HasLicensePhoto = !string.IsNullOrEmpty(r.Customer?.DrivingLicenseFrontImageUrl)
                },
                r.VehicleId,
                Vehicle = new
                {
                    r.Vehicle?.Id,
                    r.Vehicle?.LicensePlate,
                    r.Vehicle?.Make,
                    r.Vehicle?.Model,
                    r.Vehicle?.Seats,
                    r.Vehicle?.Transmission,
                    r.Vehicle?.FuelType,
                    r.Vehicle?.ThumbnailUrl,
                    r.Vehicle?.ImageUrlsJson,
                    r.Vehicle?.CurrentOdometerKm,
                    r.Vehicle?.FuelLevelPercent,
                    r.Vehicle?.DailyRate,
                    r.Vehicle?.RequiredDeposit,
                    PhysicalStatus = r.Vehicle?.PhysicalStatus.ToString()
                },
                r.StartDate,
                r.EndDate,
                DeliveryMethod = r.DeliveryMethod.ToString(),
                r.DeliveryAddress,
                r.DeliveryDistanceKm,
                r.DeliveryFee,
                r.RentalDays,
                r.DailyRateSnapshot,
                r.BaseRentalFee,
                r.DepositAmount,
                r.DepositDueAt,
                r.DepositCashRequestedAt,
                r.RentReportedAt,
                r.RentReportedCash,
                r.DepositReportedAt,
                r.DepositReportReference,
                HasDepositProof = r.DepositProofPath != null,
                // Tài khoản nhận hoàn cọc khách khai: chỉ nhân viên thấy, để chuyển trả cọc
                CustomerRefundBankName = !isCustomer && r.Customer != null ? r.Customer.RefundBankName : null,
                CustomerRefundAccountNumber = !isCustomer && r.Customer != null ? r.Customer.RefundAccountNumber : null,
                CustomerRefundAccountName = !isCustomer && r.Customer != null ? r.Customer.RefundAccountName : null,
                r.TotalPenaltyAmount,
                r.DepositDeductedAmount,
                r.DepositRefundAmount,
                r.IsDepositRefunded,
                r.DepositReconcilePending,
                r.TotalAmount,
                Status = r.Status.ToString(),
                r.IsPartnerVehicle,
                PartnerId = isCustomer ? null : r.PartnerId,
                PartnerCommissionRateSnapshot = isCustomer ? null : r.PartnerCommissionRateSnapshot,
                PartnerShareAmount = isCustomer ? (decimal?)null : r.PartnerShareAmount,
                CompanyShareAmount = isCustomer ? (decimal?)null : r.CompanyShareAmount,
                IsSettledWithPartner = isCustomer ? (bool?)null : r.IsSettledWithPartner,
                r.CustomerNotes,
                StaffNotes = isCustomer ? null : r.StaffNotes,
                r.InsuranceFee,
                r.ExtraServiceFee,
                r.AddOnPassengerInsurance,
                r.AddOnChildSeat,
                r.AddOnExtendedDistanceKm,
                DepositPaid = r.Transactions.Any(t => t.TransactionType == TransactionType.DepositPayment),
                RentPaidAmount = r.Transactions.Where(t => t.TransactionType == TransactionType.RentalPayment).Sum(t => (decimal?)t.Amount) ?? 0,
                RentPaid = r.Transactions.Any(t => t.TransactionType == TransactionType.RentalPayment)
                    && (r.Transactions.Where(t => t.TransactionType == TransactionType.RentalPayment).Sum(t => (decimal?)t.Amount) ?? 0) >= r.TotalAmount,
                RefundPaid = r.Transactions.Any(t => t.TransactionType == TransactionType.DepositRefund),
                ExtraPaid = r.Transactions.Any(t => t.TransactionType == TransactionType.ExtraFeePayment),
                r.SettlementDisputedAt,
                r.SettlementDisputeReason,
                r.DisputeResolvedAt,
                r.DisputeResolution,
                r.SettlementDueAt,
                OverdueEscalatedAt = isCustomer ? null : r.OverdueEscalatedAt,
                AssignedStaffId = isCustomer ? null : r.AssignedStaffId,
                AssignedStaffName = assignedName,
                LastContactAt = lastContactAt,
                ExtensionRequestedTo = extensionRequestedTo,
                r.RejectionReason,
                r.CreatedAt,
                r.ConfirmedAt,
                r.DepositedAt,
                r.StartedAt,
                r.CompletedAt,
                r.CancelledAt,
                r.ReturnNotifiedAt,
                Contract = r.Contract == null ? null : new
                {
                    r.Contract.Id,
                    r.Contract.ContractCode,
                    Status = r.Contract.Status.ToString(),
                    r.Contract.SignedAt,
                    r.Contract.DocumentFileName
                },
                Transactions = r.Transactions.Select(t => new
                {
                    t.Id,
                    t.TransactionCode,
                    Type = t.TransactionType.ToString(),
                    t.Amount,
                    PaymentMethod = t.PaymentMethod.ToString(),
                    t.ReferenceCode,
                    Notes = isCustomer ? null : t.Notes,
                    t.TransactionTime
                }),
                // Khách cần thấy từng vết, ảnh và số tiền trước khi đồng ý phiếu nghiệm thu
                Damages = r.Damages.Where(d => d.HandoverRecordId != null).OrderBy(d => d.Id).Select(d => new
                {
                    d.Id,
                    d.Description,
                    Cost = d.CompensationChargedToCustomer,
                    d.RepairQuoteRef,
                    Photos = DamagePhotos(d)
                }),
                Handovers = handoversList
            }
        });
    }

    /// <summary>
    /// Khách hàng gửi yêu cầu đặt xe mới.
    /// Có kiểm tra xung đột lịch và bảo vệ concurrency chống đặt đè.
    /// </summary>
    [HttpPost]
    public async Task<IActionResult> CreateRental([FromBody] CreateRentalRequest request)
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var currentUserId))
        {
            return Unauthorized();
        }
        // Đơn thuê đứng tên khách; tài khoản nhân viên/Admin không tự giữ xe dưới tên mình
        if (!User.IsInRole(UserRole.Customer.ToString()))
        {
            return StatusCode(403, new { success = false, message = "Chỉ tài khoản khách hàng mới đặt được xe." });
        }
        // Khách bị quản trị chặn (gây hư hỏng không bồi thường, bỏ cọc...): không nhận đơn mới. Không nêu lý do nội bộ cho khách.
        var riskLevel = await _context.Users.Where(u => u.Id == currentUserId).Select(u => u.RiskLevel).FirstOrDefaultAsync();
        if (riskLevel == CustomerRiskLevel.Blocked)
        {
            return StatusCode(403, new { success = false, message = "Tài khoản tạm thời chưa đặt xe trực tuyến được. Vui lòng liên hệ cơ sở để được hỗ trợ." });
        }

        if (request.StartDate >= request.EndDate)
        {
            return BadRequest(new { success = false, message = "Thời điểm nhận xe phải trước thời điểm trả xe." });
        }

        if (request.StartDate < DateTime.UtcNow.AddMinutes(-30))
        {
            return BadRequest(new { success = false, message = "Thời điểm bắt đầu không thể ở quá khứ." });
        }

        // Giới hạn thời gian thuê và đặt trước
        var rentHours = (request.EndDate - request.StartDate).TotalHours;
        if (rentHours < RentalRules.MinHours)
        {
            return BadRequest(new { success = false, message = $"Thời gian thuê tối thiểu {RentalRules.MinHours} giờ." });
        }
        if (rentHours > RentalRules.MaxDays * 24)
        {
            return BadRequest(new { success = false, message = $"Mỗi đơn thuê tối đa {RentalRules.MaxDays} ngày. Thuê dài hơn vui lòng liên hệ cơ sở." });
        }
        if (request.StartDate > DateTime.UtcNow.AddDays(RentalRules.MaxAdvanceDays))
        {
            return BadRequest(new { success = false, message = $"Chỉ nhận đặt xe trước tối đa {RentalRules.MaxAdvanceDays} ngày." });
        }

        // Giao tận nơi: bắt buộc địa chỉ, khoảng cách trong phạm vi phục vụ; máy chủ làm tròn km lên để tính phí
        var deliveryAddress = request.DeliveryAddress?.Trim();
        var deliveryKm = 0m;
        if (request.DeliveryMethod == DeliveryMethod.DoorDelivery)
        {
            if (string.IsNullOrWhiteSpace(deliveryAddress) || deliveryAddress.Length < 10 || deliveryAddress.Length > 255)
            {
                return BadRequest(new { success = false, message = "Giao xe tận nơi cần địa chỉ nhận xe cụ thể (10 đến 255 ký tự)." });
            }
            if (request.DeliveryDistanceKm <= 0 || request.DeliveryDistanceKm > RentalRules.MaxDeliveryKm)
            {
                return BadRequest(new { success = false, message = $"Cơ sở chỉ giao xe trong bán kính {RentalRules.MaxDeliveryKm} km." });
            }
            deliveryKm = Math.Ceiling(request.DeliveryDistanceKm);
        }
        else
        {
            deliveryAddress = null;
        }

        if (!RentalRules.KmPackages.ContainsKey(request.AddOnExtendedDistanceKm))
        {
            return BadRequest(new { success = false, message = "Gói thêm quãng đường không hợp lệ." });
        }

        var customer = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == currentUserId);
        if (customer == null || !customer.IsActive)
        {
            return StatusCode(403, new { success = false, message = "Tài khoản đã bị khoá nên không đặt được xe." });
        }
        // Xe tự lái: người thuê phải đủ 18 tuổi, GPLX không bị từ chối và còn hạn đến lúc trả xe (nếu đã khai).
        // Ngày sinh trên GPLX đứng trước ngày sinh tự khai trong hồ sơ.
        var dob = customer.DrivingLicenseDob ?? customer.DateOfBirth;
        if (dob != null && dob.Value.AddYears(18) > request.StartDate)
        {
            return BadRequest(new { success = false, message = "Người thuê xe tự lái phải đủ 18 tuổi." });
        }
        if (customer.DrivingLicenseStatus == AuthController.LicenseRejected)
        {
            return BadRequest(new { success = false, message = "GPLX của bạn bị cơ sở từ chối. Cập nhật thông tin và ảnh GPLX trong hồ sơ trước khi đặt xe." });
        }
        if (customer.DrivingLicenseExpiry != null && customer.DrivingLicenseExpiry.Value.ToDateTime(TimeOnly.MaxValue) < request.EndDate.AddHours(7))
        {
            return BadRequest(new { success = false, message = $"GPLX của bạn hết hạn ngày {customer.DrivingLicenseExpiry:dd/MM/yyyy}, trước ngày trả xe." });
        }

        // Chống gửi tràn yêu cầu: không trùng giờ với đơn khác của chính mình, tối đa số đơn chờ duyệt
        var ownOverlap = await _context.Rentals.AnyAsync(r => r.CustomerId == currentUserId
            && RentalRules.OpenStatuses.Contains(r.Status)
            && r.StartDate < request.EndDate && request.StartDate < r.EndDate);
        if (ownOverlap)
        {
            return Conflict(new { success = false, message = "Bạn đã có một đơn thuê khác trùng khung giờ này. Huỷ đơn cũ hoặc chọn giờ khác." });
        }
        // Đơn đang giữ lịch xe mà chưa có tiền cọc thật (chờ duyệt, hoặc đã duyệt và chỉ mới báo chuyển khoản)
        var pendingCount = await _context.Rentals.CountAsync(r => r.CustomerId == currentUserId
            && (r.Status == RentalStatus.PendingConfirmation
                || (r.Status == RentalStatus.Confirmed && !r.Transactions.Any(t => t.TransactionType == TransactionType.DepositPayment))));
        if (pendingCount >= RentalRules.MaxPendingPerCustomer)
        {
            return Conflict(new { success = false, message = $"Bạn đang có {pendingCount} đơn chưa đặt cọc. Hoàn tất cọc hoặc huỷ bớt trước khi đặt thêm." });
        }

        var vehicle = await _context.Vehicles.FindAsync(request.VehicleId);
        if (vehicle == null || !vehicle.IsActive)
        {
            return BadRequest(new { success = false, message = "Xe không tồn tại hoặc đã ngừng khai thác." });
        }

        // BẮT ĐẦU TRANSACTION ĐỂ BẢO VỆ CONCURRENCY KHI ĐẶT XE (Tuân thủ SqlServerRetryingExecutionStrategy)
        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync<IActionResult>(async () =>
        {
            _context.ChangeTracker.Clear();
            using var transaction = await _context.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead);
            try
            {
                await LockVehicleAsync(request.VehicleId);
                // Kiểm tra xung đột lịch với các đơn đã giữ và các lịch bảo dưỡng
                var (isConflict, conflictReason) = await _conflictValidator.CheckConflictAsync(
                    request.VehicleId,
                    request.StartDate,
                    request.EndDate);

                if (isConflict)
                {
                    return Conflict(new
                    {
                        success = false,
                        message = conflictReason ?? "Xe đã có lịch đặt hoặc bảo dưỡng trong khoảng thời gian này. Vui lòng chọn xe khác hoặc thay đổi thời gian."
                    });
                }

                // Tính số ngày thuê (làm tròn lên theo quy ước ngày hoặc tối thiểu 1 ngày)
                var totalHours = (request.EndDate - request.StartDate).TotalHours;
                var rentalDays = (int)Math.Ceiling(totalHours / 24.0);
                if (rentalDays < 1) rentalDays = 1;

                var baseRentalFee = rentalDays * vehicle.DailyRate;
                // Bảng giá dịch vụ do máy chủ giữ; trình duyệt chỉ gửi lựa chọn
                var deliveryFee = RentalRules.DeliveryFee(request.DeliveryMethod, deliveryKm);
                var insuranceFee = request.AddOnPassengerInsurance ? RentalRules.PassengerInsurancePerDay * rentalDays : 0m;
                var extraServiceFee = (request.AddOnChildSeat ? RentalRules.ChildSeatPerDay * rentalDays : 0m)
                    + RentalRules.KmPackages[request.AddOnExtendedDistanceKm];

                var totalAmount = baseRentalFee + deliveryFee + insuranceFee + extraServiceFee;
                var bookingCode = $"MHR-{DateTime.UtcNow:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..8].ToUpper()}";

                // Financial Snapshotting cho xe đối tác
                var isPartner = vehicle.OwnershipType == OwnershipType.Partner;
                int? partnerId = isPartner ? vehicle.PartnerId : null;
                int? partnerContractId = isPartner ? vehicle.PartnerContractId : null;
                decimal? partnerCommissionRate = null;
                decimal partnerShareAmount = 0m;
                decimal companyShareAmount = baseRentalFee;

                if (isPartner)
                {
                    // Xe ký gửi chỉ được cho thuê khi có hợp đồng đang hiệu lực bao trọn thời gian thuê
                    var contract = await _context.PartnerContracts
                        .Where(c => (c.VehicleId == vehicle.Id || c.Id == partnerContractId) && c.Status == PartnerContractStatus.Active)
                        .OrderByDescending(c => c.EndDate)
                        .FirstOrDefaultAsync();

                    if (contract == null)
                    {
                        return BadRequest(new { success = false, message = "Xe ký gửi này hiện không có hợp đồng hợp tác đang hiệu lực nên chưa nhận đặt." });
                    }

                    if (request.StartDate < contract.StartDate || request.EndDate > contract.EndDate.AddDays(1))
                    {
                        return BadRequest(new
                        {
                            success = false,
                            message = $"Hợp đồng ký gửi của xe này có hiệu lực từ {contract.StartDate.AddHours(7):dd/MM/yyyy} đến {contract.EndDate.AddHours(7):dd/MM/yyyy}. Thời gian thuê phải nằm trong khoảng đó."
                        });
                    }

                    partnerContractId = contract.Id;
                    partnerCommissionRate = contract.CommissionRate;

                    partnerShareAmount = Math.Round(baseRentalFee * (partnerCommissionRate.Value / 100.00m), 2);
                    companyShareAmount = baseRentalFee - partnerShareAmount;
                }

                var rental = new Rental
                {
                    BookingCode = bookingCode,
                    CustomerId = currentUserId,
                    VehicleId = vehicle.Id,
                    StartDate = request.StartDate,
                    EndDate = request.EndDate,
                    DeliveryMethod = request.DeliveryMethod,
                    DeliveryAddress = deliveryAddress,
                    DeliveryDistanceKm = deliveryKm,
                    DeliveryFee = deliveryFee,
                    ServiceMode = "SelfDrive",
                    AddOnPassengerInsurance = request.AddOnPassengerInsurance,
                    AddOnChildSeat = request.AddOnChildSeat,
                    AddOnExtendedDistanceKm = request.AddOnExtendedDistanceKm,
                    InsuranceFee = insuranceFee,
                    ExtraServiceFee = extraServiceFee,
                    RentalDays = rentalDays,
                    DailyRateSnapshot = vehicle.DailyRate,
                    BaseRentalFee = baseRentalFee,
                    DepositAmount = vehicle.RequiredDeposit, // Tiền cọc quy định
                    TotalAmount = totalAmount,
                    IsPartnerVehicle = isPartner,
                    PartnerId = partnerId,
                    PartnerContractId = partnerContractId,
                    PartnerCommissionRateSnapshot = partnerCommissionRate,
                    PartnerShareAmount = partnerShareAmount,
                    CompanyShareAmount = companyShareAmount,
                    IsSettledWithPartner = false,
                    Status = RentalStatus.PendingConfirmation,
                    CustomerNotes = string.IsNullOrWhiteSpace(request.CustomerNotes) ? null : request.CustomerNotes.Trim()[..Math.Min(request.CustomerNotes.Trim().Length, 500)],
                    CreatedAt = DateTime.UtcNow
                };

                _context.Rentals.Add(rental);
                await _context.SaveChangesAsync();
                Audit("CREATE_RENTAL", rental, new { rental.VehicleId, rental.StartDate, rental.EndDate, rental.TotalAmount, rental.DepositAmount });
                await Notifier.AddStaffAsync(_context, rental, "NEW_BOOKING", "Đơn đặt xe mới chờ duyệt",
                    $"Nhận xe {Notifier.Vn(rental.StartDate)}, trả {Notifier.Vn(rental.EndDate)}, tổng {rental.TotalAmount:N0} đ. Duyệt hoặc từ chối trong mục Đơn thuê xe."
                        + (riskLevel == CustomerRiskLevel.Warning ? " Lưu ý: khách này đang bị đánh dấu cần lưu ý, xem ghi chú trước khi duyệt." : ""));
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                return Ok(new
                {
                    success = true,
                    message = "Gửi yêu cầu đặt xe thành công! Nhân viên cơ sở Mỹ Hào sẽ liên hệ xác nhận trong ít phút.",
                    bookingCode = rental.BookingCode,
                    rentalId = rental.Id
                });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                Console.Error.WriteLine($"[CreateRental] {ex}");
                return StatusCode(500, new { success = false, message = "Chưa tạo được đơn đặt xe do sự cố hệ thống. Vui lòng thử lại sau ít phút." });
            }
        });
    }

    /// <summary>
    /// Nhân viên xác nhận đơn đặt xe -> Chuyển trạng thái sang Confirmed (CHÍNH THỨC GIỮ LỊCH XE)
    /// </summary>
    [HttpPost("{id}/confirm")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> ConfirmRental(int id, [FromBody] ConfirmRentalRequest? request)
    {
        var vehicleId = await _context.Rentals.Where(r => r.Id == id).Select(r => (int?)r.VehicleId).FirstOrDefaultAsync();
        if (vehicleId == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        }

        // Hai nhân viên duyệt hai đơn trùng giờ cùng lúc: khoá theo xe để người sau thấy đơn người trước vừa duyệt
        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync<IActionResult>(async () =>
        {
            _context.ChangeTracker.Clear();
            await using var tx = await _context.Database.BeginTransactionAsync();
            await LockVehicleAsync(vehicleId.Value);
            var result = await ConfirmRentalCore(id, request);
            if (result is OkObjectResult) await tx.CommitAsync(); else await tx.RollbackAsync();
            return result;
        });
    }

    private async Task<IActionResult> ConfirmRentalCore(int id, ConfirmRentalRequest? request)
    {
        var rental = await _context.Rentals.FindAsync(id);
        if (rental == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        }

        if (rental.Status != RentalStatus.PendingConfirmation)
        {
            return BadRequest(new { success = false, message = "Chỉ có thể xác nhận đơn đang ở trạng thái chờ duyệt." });
        }
        if ((request?.StaffNotes?.Length ?? 0) > 1000)
        {
            return BadRequest(new { success = false, message = "Ghi chú nội bộ tối đa 1.000 ký tự." });
        }
        var customer = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == rental.CustomerId);
        if (customer == null || !customer.IsActive)
        {
            return BadRequest(new { success = false, message = "Tài khoản khách đã bị khoá. Từ chối đơn và ghi lý do." });
        }
        if (customer.DrivingLicenseStatus == AuthController.LicenseRejected)
        {
            return BadRequest(new { success = false, message = "GPLX của khách đã bị từ chối. Khách cập nhật GPLX hợp lệ trước khi duyệt đơn." });
        }
        var licenceIssue = AuthController.LicenceProblem(customer, rental.EndDate);
        if (licenceIssue != null)
        {
            return BadRequest(new { success = false, message = licenceIssue });
        }

        // Kiểm tra lại xung đột trước khi chính thức chốt
        var (isConflict, conflictReason) = await _conflictValidator.CheckConflictAsync(
            rental.VehicleId,
            rental.StartDate,
            rental.EndDate,
            excludeRentalId: rental.Id);

        if (isConflict)
        {
            return Conflict(new { success = false, message = conflictReason });
        }

        // Xe ký gửi: hợp đồng có thể bị tạm ngừng/chấm dứt sau lúc khách đặt, nên kiểm lại khi duyệt
        var vehicleForCheck = await _context.Vehicles.AsNoTracking().FirstOrDefaultAsync(v => v.Id == rental.VehicleId);
        if (vehicleForCheck?.OwnershipType == OwnershipType.Partner)
        {
            var contractOk = await _context.PartnerContracts.AnyAsync(c =>
                (c.VehicleId == rental.VehicleId || c.Id == rental.PartnerContractId)
                && c.Status == PartnerContractStatus.Active
                && c.StartDate <= rental.StartDate
                && c.EndDate.AddDays(1) >= rental.EndDate);
            if (!contractOk)
            {
                return BadRequest(new { success = false, message = "Hợp đồng ký gửi của xe này không còn hiệu lực cho thời gian thuê (đã tạm ngừng, chấm dứt hoặc hết hạn). Không duyệt được; hãy từ chối đơn và báo khách chọn xe khác." });
            }
        }

        rental.Status = RentalStatus.Confirmed;
        rental.ConfirmedAt = DateTime.UtcNow;
        rental.DepositDueAt = await NewDepositDueAsync(rental);
        // Nhân viên duyệt đơn chưa có người phụ trách thì nhận luôn đơn đó: thông báo sau này về đúng người,
        // bộ lọc "Tôi phụ trách" có dữ liệu. Quản trị duyệt thì để trống cho nhân viên nhận.
        if (rental.AssignedStaffId == null && User.IsInRole("Staff"))
        {
            var me = CurrentUserIdOrZero();
            if (me > 0) rental.AssignedStaffId = me;
        }
        if (!string.IsNullOrWhiteSpace(request?.StaffNotes))
        {
            rental.StaffNotes = request.StaffNotes;
        }

        Notifier.Add(_context, rental, "RENTAL_CONFIRMED", "Đơn thuê đã được duyệt",
            $"Cơ sở đã duyệt đơn thuê xe nhận lúc {Notifier.Vn(rental.StartDate)}. Bước tiếp theo: ký hợp đồng điện tử và đặt cọc {rental.DepositAmount:N0} đ trên trang Chuyến của tôi trước {Notifier.Vn(rental.DepositDueAt.Value)}. Quá hạn này đơn tự huỷ và xe mở lại cho khách khác.");
        Audit("CONFIRM_RENTAL", rental);
        await _context.SaveChangesAsync();

        return Ok(new { success = true, message = "Đã duyệt đơn thuê thành công! Đơn chuyển sang trạng thái Chờ cọc (chờ khách hàng ký số hợp đồng và thanh toán tiền cọc)." });
    }

    /// <summary>
    /// Nhân viên từ chối đơn thuê
    /// </summary>
    [HttpPost("{id}/reject")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> RejectRental(int id, [FromBody] RejectRentalRequest request)
    {
        var rental = await _context.Rentals.FindAsync(id);
        if (rental == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        }

        if (rental.Status != RentalStatus.PendingConfirmation && rental.Status != RentalStatus.Confirmed)
        {
            return BadRequest(new { success = false, message = "Chỉ từ chối được đơn đang chờ duyệt hoặc đã duyệt nhưng chưa nhận cọc. Đơn đã cọc thì dùng Huỷ đơn để hoàn cọc theo chính sách." });
        }
        var rejectReason = request?.Reason?.Trim() ?? "";
        if (rejectReason.Length is < 5 or > 500)
        {
            return BadRequest(new { success = false, message = "Ghi lý do từ chối để báo cho khách (5 đến 500 ký tự)." });
        }
        request!.Reason = rejectReason;

        await CloseContractAsync(rental.Id, ContractStatus.Terminated);
        var claimed = rental.DepositReportedAt != null;
        if (claimed)
        {
            rental.DepositReconcilePending = true;
            rental.CancelFeeRate = 0; // cơ sở từ chối: hoàn đủ nếu tiền đã về
        }
        rental.Status = RentalStatus.Rejected;
        rental.RejectionReason = request.Reason;
        rental.CancelledAt = DateTime.UtcNow;

        Notifier.Add(_context, rental, "RENTAL_REJECTED", "Đơn thuê không được duyệt",
            $"Cơ sở không duyệt được đơn thuê. Lý do: {request.Reason}" + (claimed ? " Khoản cọc bạn đã báo chuyển sẽ được đối chiếu và hoàn đủ nếu tiền đã về." : ""));
        Audit("REJECT_RENTAL", rental, new { request.Reason });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã từ chối đơn đặt xe." + (claimed ? " Khách đã báo chuyển cọc: cần đối chiếu sao kê và hoàn lại nếu tiền đã về." : "") });
    }

    /// <summary>
    /// Khách hàng hoặc Nhân viên hủy đơn thuê xe (khi chưa nhận xe)
    /// </summary>
    [HttpPost("{id}/cancel")]
    public async Task<IActionResult> CancelRental(int id, [FromBody] CancelRentalRequest? request)
    {
        var role = User.FindFirstValue(ClaimTypes.Role);
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(userIdStr, out var currentUserId);

        var rental = await _context.Rentals.FindAsync(id);
        if (rental == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        }

        if (role == UserRole.Customer.ToString() && rental.CustomerId != currentUserId)
        {
            return Forbid();
        }

        if (rental.Status != RentalStatus.PendingConfirmation && rental.Status != RentalStatus.Confirmed && rental.Status != RentalStatus.Deposited)
        {
            return BadRequest(new { success = false, message = "Chỉ huỷ được đơn chưa nhận xe (chờ duyệt, đã duyệt hoặc đã cọc)." });
        }

        var isStaff = role != UserRole.Customer.ToString();
        var cancelReason = request?.Reason?.Trim();
        if ((cancelReason?.Length ?? 0) > 500)
        {
            return BadRequest(new { success = false, message = "Lý do huỷ tối đa 500 ký tự." });
        }
        if (isStaff && (cancelReason?.Length ?? 0) < 10)
        {
            return BadRequest(new { success = false, message = "Nhân viên huỷ đơn phải ghi lý do (ít nhất 10 ký tự) để báo khách và lưu hồ sơ." });
        }
        // Huỷ do lỗi cơ sở là miễn toàn bộ phí huỷ cho khách: quyết định về tiền nên chỉ quản trị viên được chọn
        if (request?.FacilityFault == true && !User.IsInRole("Admin"))
        {
            return StatusCode(403, new { success = false, message = "Huỷ do lỗi cơ sở (hoàn đủ cọc) cần quản trị viên thực hiện. Báo quản trị viên kèm lý do." });
        }
        var policyNote = "";
        var noShow = isStaff && rental.Status == RentalStatus.Deposited && DateTime.UtcNow > rental.StartDate && request?.FacilityFault != true;
        if (noShow)
        {
            var ops = await FacilityPolicy.LoadAsync(_context);
            if (DateTime.UtcNow < rental.StartDate.AddHours(ops.NoShowGraceHours))
                return BadRequest(new { success = false, message = $"Khách mới trễ chưa đến {ops.NoShowGraceHours} giờ. Liên hệ khách và chờ đến {rental.StartDate.AddHours(ops.NoShowGraceHours + 7):HH:mm dd/MM} mới huỷ vì khách không đến." });
            var contacted = await _context.RentalFollowUps.AnyAsync(f => f.RentalId == id && f.Kind == FollowUpKind.Contact && f.CreatedAt >= rental.StartDate.AddHours(-2));
            if (!contacted)
                return BadRequest(new { success = false, message = "Ghi ít nhất một lần liên hệ khách (gọi, nhắn Zalo...) kể từ giờ hẹn nhận xe trước khi huỷ vì khách không đến." });
        }
        if (rental.Status == RentalStatus.Deposited)
        {
            await _context.Entry(rental).Collection(r => r.Transactions).LoadAsync();
            var policy = CancellationPolicy(rental, isStaff && request?.FacilityFault == true);
            var now = DateTime.UtcNow;
            string Code(string kind) => $"TX-{kind}-{now:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..8].ToUpper()}";
            if (policy.Fee > 0)
            {
                _context.FinancialTransactions.Add(new FinancialTransaction
                {
                    TransactionCode = Code("CXL"),
                    RentalId = rental.Id,
                    TransactionType = TransactionType.DepositDeduction,
                    Amount = policy.Fee,
                    PaymentMethod = PaymentMethod.BankTransferManual,
                    Notes = $"Phí huỷ đơn: {policy.Rule}",
                    RecordedByStaffId = isStaff ? currentUserId : null,
                    TransactionTime = now
                });
            }
            // Phí huỷ là đối trừ trên cọc cơ sở đang giữ, ghi ngay. Tiền hoàn chỉ ghi khi nhân viên đã chuyển trả thật
            // (nút "Đã hoàn cọc" kèm mã giao dịch), nên ở đây chỉ chốt số phải hoàn.
            rental.DepositDeductedAmount = policy.Fee;
            rental.DepositRefundAmount = policy.Refund;
            rental.IsDepositRefunded = policy.Refund <= 0;
            policyNote = policy.Refund > 0
                ? $" Phí huỷ {policy.Fee:N0} đ. Cơ sở sẽ hoàn {policy.Refund:N0} đ tiền cọc vào tài khoản của bạn ({policy.Rule})."
                : $" Phí huỷ {policy.Fee:N0} đ ({policy.Rule}).";
        }
        else if (rental.DepositReportedAt != null)
        {
            // Khách đã báo chuyển khoản nhưng chưa đối chiếu: không được coi là "chưa nhận cọc"
            var (rate, rule) = CancellationRate(rental, isStaff && request?.FacilityFault == true);
            rental.DepositReconcilePending = true;
            rental.CancelFeeRate = rate;
            policyNote = $" Khoản cọc khách đã báo chuyển đang chờ đối chiếu sao kê; nếu tiền đã về sẽ hoàn {rental.DepositAmount - Math.Round(rental.DepositAmount * rate, 0):N0} đ ({rule}).";
        }

        await CloseContractAsync(rental.Id, ContractStatus.Terminated);
        rental.Status = RentalStatus.Cancelled;
        rental.CancelledAt = DateTime.UtcNow;
        if (!string.IsNullOrWhiteSpace(request?.Reason))
        {
            rental.CustomerNotes = (rental.CustomerNotes != null ? rental.CustomerNotes + " | Lý do hủy: " : "Lý do hủy: ") + request.Reason;
        }

        if (isStaff)
            Notifier.Add(_context, rental, noShow ? "NO_SHOW_CANCELLED" : "RENTAL_CANCELLED", noShow ? "Đơn bị huỷ do không đến nhận xe" : "Đơn thuê đã bị huỷ",
                (noShow ? $"Quá giờ nhận xe {Notifier.Vn(rental.StartDate)} mà bạn không đến và cơ sở không liên lạc được, nên đơn bị huỷ theo hợp đồng." : $"Cơ sở đã huỷ đơn thuê. Lý do: {cancelReason}")
                + (rental.DepositRefundAmount > 0 ? $" Số cọc được hoàn: {rental.DepositRefundAmount:N0} đ." : ""));
        if (!isStaff)
            await Notifier.AddStaffAsync(_context, rental, "CUSTOMER_CANCELLED", "Khách huỷ đơn",
                (string.IsNullOrWhiteSpace(request?.Reason) ? "Khách không ghi lý do." : $"Lý do: {request!.Reason}.")
                + (rental.DepositRefundAmount > 0 ? $" Cần hoàn cọc {rental.DepositRefundAmount:N0} đ." : ""));
        Audit(noShow ? "CANCEL_NO_SHOW" : "CANCEL_RENTAL", rental, new { Reason = cancelReason, FacilityFault = request?.FacilityFault == true, ByStaff = isStaff, NoShow = noShow, rental.DepositDeductedAmount, rental.DepositRefundAmount });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã huỷ đơn thuê xe." + policyNote });
    }

    /// <summary>Xem trước phí huỷ và số cọc được hoàn nếu huỷ đơn ngay bây giờ</summary>
    [HttpGet("{id}/cancel-preview")]
    public async Task<IActionResult> CancelPreview(int id, [FromQuery] bool facilityFault = false)
    {
        var role = User.FindFirstValue(ClaimTypes.Role);
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var currentUserId);
        var rental = await _context.Rentals.Include(r => r.Transactions).AsNoTracking().FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (role == UserRole.Customer.ToString() && rental.CustomerId != currentUserId) return Forbid();
        var p = CancellationPolicy(rental, role != UserRole.Customer.ToString() && facilityFault);
        if (p.Held <= 0 && rental.DepositReportedAt != null)
        {
            var (rate, rule) = CancellationRate(rental, role != UserRole.Customer.ToString() && facilityFault);
            var fee = Math.Round(rental.DepositAmount * rate, 0);
            return Ok(new { success = true, awaitingReconcile = true, heldDeposit = rental.DepositAmount, fee, refund = rental.DepositAmount - fee, rule });
        }
        return Ok(new { success = true, awaitingReconcile = false, heldDeposit = p.Held, fee = p.Fee, refund = p.Refund, rule = p.Rule });
    }

    /// <summary>
    /// Đối chiếu khoản cọc khách đã báo chuyển của đơn đã huỷ/từ chối.
    /// Thấy tiền: ghi nhận cọc, giữ phí theo tỷ lệ chốt lúc huỷ và hoàn phần còn lại. Không thấy tiền: đóng đối chiếu kèm ghi chú.
    /// </summary>
    public class RejectDepositReportDto
    {
        public string? Reason { get; set; }
    }

    /// <summary>
    /// Nhân viên đối chiếu sao kê không thấy tiền cọc khách báo đã chuyển: gỡ báo cáo, báo khách.
    /// Đơn trở lại hàng chờ cọc với hạn đặt cọc mới, quá hạn mà vẫn chưa có cọc thì tự huỷ.
    /// </summary>
    [Authorize(Roles = "Admin,Staff")]
    [HttpPost("{id}/reject-deposit-report")]
    public async Task<IActionResult> RejectDepositReport(int id, [FromBody] RejectDepositReportDto dto)
    {
        var reason = dto.Reason?.Trim();
        if (reason == null || reason.Length < 10 || reason.Length > 300)
            return BadRequest(new { success = false, message = "Ghi lý do (10 đến 300 ký tự), ví dụ sao kê ngày nào không thấy khoản chuyển." });
        var rental = await _context.Rentals.Include(r => r.Transactions).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.DepositReportedAt == null || rental.Status != RentalStatus.Confirmed
            || rental.Transactions.Any(t => t.TransactionType == TransactionType.DepositPayment))
            return BadRequest(new { success = false, message = "Đơn này không có báo chuyển cọc đang chờ đối chiếu." });
        Audit("REJECT_DEPOSIT_REPORT", rental, new { rental.DepositReportedAt, rental.DepositReportReference, Reason = reason });
        rental.DepositReportedAt = null;
        rental.DepositReportReference = null;
        rental.DepositProofPath = null;
        rental.DepositDueAt = await NewDepositDueAsync(rental);
        Notifier.Add(_context, rental, "DEPOSIT_REPORT_REJECTED", "Cơ sở chưa nhận được tiền cọc",
            $"Đối chiếu sao kê chưa thấy khoản chuyển cọc {rental.DepositAmount:N0} đ: {reason} Kiểm tra lại giao dịch rồi báo lại, hoặc nộp cọc tại cơ sở trước {Notifier.Vn(rental.DepositDueAt.Value)}. Quá hạn này mà chưa có cọc thì đơn tự huỷ.");
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã gỡ báo chuyển cọc và báo cho khách." });
    }

    [HttpPost("{id}/reconcile-deposit")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> ReconcileDeposit(int id, [FromBody] ReconcileDepositRequest request)
    {
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var staffId);
        var rental = await _context.Rentals.Include(r => r.Transactions).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (!rental.DepositReconcilePending)
        {
            return BadRequest(new { success = false, message = "Đơn này không có khoản cọc nào chờ đối chiếu." });
        }

        var reference = request.Reference?.Trim();
        if (string.IsNullOrWhiteSpace(reference))
        {
            return BadRequest(new { success = false, message = request.Received
                ? "Nhập mã giao dịch hoàn tiền (hoặc mã sao kê nếu không phải hoàn) để lưu chứng từ."
                : "Ghi rõ đã kiểm tra sao kê nào mà không thấy khoản chuyển." });
        }
        if (reference.Length > 100)
        {
            return BadRequest(new { success = false, message = "Mã tham chiếu hoặc ghi chú tối đa 100 ký tự." });
        }

        var now = DateTime.UtcNow;
        string resultMessage;
        if (request.Received)
        {
            var fee = Math.Round(rental.DepositAmount * rental.CancelFeeRate, 0);
            var refund = rental.DepositAmount - fee;
            void Add(string kind, TransactionType type, decimal amount, string? refCode, string notes)
            {
                if (amount <= 0) return;
                _context.FinancialTransactions.Add(new FinancialTransaction
                {
                    TransactionCode = $"TX-{kind}-{now:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..8].ToUpper()}",
                    RentalId = rental.Id,
                    TransactionType = type,
                    Amount = amount,
                    PaymentMethod = PaymentMethod.BankTransferManual,
                    ReferenceCode = refCode,
                    Notes = notes,
                    RecordedByStaffId = staffId > 0 ? staffId : null,
                    TransactionTime = now
                });
            }
            Add("DEP", TransactionType.DepositPayment, rental.DepositAmount, rental.DepositReportReference, "Đối chiếu sao kê sau khi đơn đóng: có khoản cọc khách đã báo.");
            Add("CXL", TransactionType.DepositDeduction, fee, null, $"Phí huỷ đơn {rental.CancelFeeRate * 100:0}% cọc theo chính sách.");
            Add("REF", TransactionType.DepositRefund, refund, reference, "Hoàn cọc sau đối chiếu.");
            rental.DepositDeductedAmount = fee;
            rental.DepositRefundAmount = refund;
            rental.IsDepositRefunded = true;
            resultMessage = $"Đã ghi nhận cọc {rental.DepositAmount:N0} đ, giữ phí {fee:N0} đ, hoàn khách {refund:N0} đ.";
        }
        else
        {
            resultMessage = "Đã đóng đối chiếu: không thấy khoản chuyển trên sao kê.";
        }

        rental.DepositReconcilePending = false;
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = staffId > 0 ? staffId : null,
            Action = "RECONCILE_DEPOSIT",
            EntityName = "Rental",
            EntityId = rental.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { rental.BookingCode, request.Received, reference }),
            Timestamp = now
        });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = resultMessage });
    }

    /// <summary>Nội dung để hiển thị và in hợp đồng: bản chụp lúc ký nếu có, kèm hồ sơ hiện tại của chính khách thuê.</summary>
    [HttpGet("{id}/contract-content")]
    public async Task<IActionResult> GetContractContent(int id)
    {
        var role = User.FindFirstValue(ClaimTypes.Role);
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var currentUserId);
        var rental = await _context.Rentals.AsNoTracking()
            .Include(r => r.Customer).Include(r => r.Contract)
            .FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (role == UserRole.Customer.ToString() && rental.CustomerId != currentUserId) return Forbid();

        var json = rental.Contract?.SignedSnapshotJson;
        var fees = ContractTerms.FeesFor(rental.Contract, await FacilityPolicy.LoadAsync(_context));
        // Phụ lục gia hạn: bản hợp đồng đã ký giữ nguyên (còn khớp chữ ký), mỗi lần gia hạn là một phụ lục riêng
        var appendices = await _context.RentalFollowUps.AsNoTracking()
            .Where(f => f.RentalId == id && f.Kind == FollowUpKind.Extension)
            .OrderBy(f => f.CreatedAt)
            .Select(f => new { f.CreatedAt, f.OldEndDate, f.NewEndDate, f.Amount, f.Channel, f.Note, By = f.CreatedBy != null ? f.CreatedBy.FullName : null })
            .ToListAsync();
        return Ok(new
        {
            success = true,
            appendices,
            fees,
            legalBases = ContractTerms.LegalBasesFor(rental.Contract),
            contractCode = rental.Contract?.ContractCode,
            signedAt = rental.Contract?.CustomerSignedAt ?? rental.Contract?.SignedAt,
            signatureSha256 = rental.Contract?.SignatureSha256,
            intact = json == null ? (bool?)null : Sha256Of(json) == rental.Contract!.SignatureSha256,
            snapshot = json == null ? (System.Text.Json.JsonElement?)null : System.Text.Json.JsonSerializer.Deserialize<System.Text.Json.JsonElement>(json),
            customer = new
            {
                rental.Customer?.FullName,
                rental.Customer?.PhoneNumber,
                rental.Customer?.CitizenId,
                rental.Customer?.DrivingLicenseNumber,
                rental.Customer?.Address,
                rental.Customer?.DrivingLicenseStatus,
                HasLicensePhoto = !string.IsNullOrEmpty(rental.Customer?.DrivingLicenseFrontImageUrl)
            }
        });
    }

    /// <summary>Bảng phụ phí áp dụng cho riêng đơn này: theo hợp đồng đã ký, chưa ký thì theo cài đặt hiện tại</summary>
    [HttpGet("{id}/fees")]
    public async Task<IActionResult> GetRentalFees(int id)
    {
        var rental = await _context.Rentals.AsNoTracking().Include(r => r.Contract).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null || (User.IsInRole("Customer") && rental.CustomerId != CurrentUserIdOrZero()))
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        return Ok(new { success = true, data = ContractTerms.FeesFor(rental.Contract, await FacilityPolicy.LoadAsync(_context)) });
    }

    /// <summary>
    /// Ghi nhận cọc đảm bảo (Bước 7 trong quy trình thuê xe)
    /// Hỗ trợ cả Khách hàng thanh toán cọc sau khi ký HĐ và Nhân viên/Admin ghi nhận
    /// </summary>
    [HttpPost("{id}/record-deposit")]
    [Authorize]
    public async Task<IActionResult> RecordDeposit(int id, [FromBody] RecordDepositRequest request)
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(userIdStr, out var currentUserId);
        var userRole = User.FindFirstValue(ClaimTypes.Role) ?? "";

        var rental = await _context.Rentals
            .Include(r => r.Vehicle)
            .Include(r => r.Customer)
            .Include(r => r.HandoverRecords)
            .Include(r => r.Transactions)
            .Include(r => r.Contract)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (rental == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        }

        if (userRole == "Customer" && rental.CustomerId != currentUserId)
        {
            return Forbid();
        }

        // Bắt buộc hợp đồng phải được khách hàng ký điện tử trước khi ghi nhận tiền cọc
        if (rental.Contract == null || rental.Contract.SignedAt == null)
        {
            return BadRequest(new { 
                success = false, 
                message = "Hợp đồng chưa được khách hàng ký điện tử. Khách hàng bắt buộc phải ký điện tử hợp đồng thuê xe trước khi thanh toán tiền đặt cọc." 
            });
        }

        if (rental.Status != RentalStatus.Confirmed)
        {
            return BadRequest(new { success = false, message = "Chỉ ghi nhận cọc cho đơn đã được duyệt và chưa đặt cọc." });
        }

        if (rental.Transactions.Any(t => t.TransactionType == TransactionType.DepositPayment))
        {
            return BadRequest(new { success = false, message = "Đơn này đã có giao dịch tiền cọc, không ghi nhận lần hai." });
        }

        // Khách chỉ BÁO đã chuyển khoản; tiền cọc chỉ thành giao dịch khi nhân viên đối chiếu sao kê và xác nhận.
        if (userRole == UserRole.Customer.ToString())
        {
            if (rental.DepositProofPath == null)
            {
                return BadRequest(new { success = false, message = "Tải ảnh biên lai chuyển khoản (ảnh chụp màn hình giao dịch) trước khi báo đã chuyển." });
            }
            if (rental.DepositReportedAt != null)
            {
                return BadRequest(new { success = false, message = $"Bạn đã báo chuyển cọc lúc {rental.DepositReportedAt.Value.AddHours(7):HH:mm dd/MM/yyyy}. Nhân viên đang đối chiếu sao kê." });
            }
            rental.DepositReportedAt = DateTime.UtcNow;
            rental.DepositReportReference = string.IsNullOrWhiteSpace(request.ReferenceCode) ? $"COC {rental.BookingCode}" : request.ReferenceCode.Trim()[..Math.Min(100, request.ReferenceCode.Trim().Length)];
            Audit("REPORT_DEPOSIT", rental, new { rental.DepositAmount, Reference = rental.DepositReportReference });
            var from = rental.Customer?.RefundAccountNumber is { Length: >= 4 } no ? $" từ tài khoản {rental.Customer.RefundBankName} đuôi {no[^4..]}" : "";
            await Notifier.AddStaffAsync(_context, rental, "DEPOSIT_REPORTED", "Khách báo đã chuyển cọc",
                $"Khách báo chuyển {rental.DepositAmount:N0} đ{from}, nội dung \"{rental.DepositReportReference}\". Kiểm tra sao kê rồi xác nhận đã nhận hoặc báo khách là chưa nhận được.");
            await _context.SaveChangesAsync();
            return Ok(new
            {
                success = true,
                message = "Đã gửi thông báo chuyển khoản cọc. Nhân viên sẽ đối chiếu sao kê và xác nhận trong giờ mở cửa.",
                transactionCode = (string?)null
            });
        }

        // Nhân viên/Admin: số tiền cọc phải đúng số quy định của đơn, không nhận số tự khai.
        if (request.Amount > 0 && request.Amount != rental.DepositAmount)
        {
            return BadRequest(new { success = false, message = $"Số tiền cọc phải đúng {rental.DepositAmount:N0} đ theo đơn thuê." });
        }
        if (!Enum.IsDefined(request.PaymentMethod))
        {
            return BadRequest(new { success = false, message = "Hình thức thanh toán không hợp lệ." });
        }
        request.ReferenceCode = request.ReferenceCode?.Trim();
        request.Notes = request.Notes?.Trim();
        if ((request.ReferenceCode?.Length ?? 0) > 100 || (request.Notes?.Length ?? 0) > 500)
        {
            return BadRequest(new { success = false, message = "Mã giao dịch tối đa 100 ký tự, ghi chú 500 ký tự." });
        }
        if (request.PaymentMethod == PaymentMethod.BankTransferManual && string.IsNullOrEmpty(request.ReferenceCode))
        {
            return BadRequest(new { success = false, message = "Chuyển khoản cần mã giao dịch trên sao kê ngân hàng để đối soát." });
        }
        if (request.PaymentMethod == PaymentMethod.Cash && string.IsNullOrEmpty(request.ReferenceCode)) request.ReferenceCode = "TIEN MAT";
        if (request.PaymentMethod == PaymentMethod.Cash && await CashDayClosedAsync(CurrentUserIdOrZero(), DateTime.UtcNow))
        {
            return BadRequest(new { success = false, message = CashClosedMessage });
        }

        var tx = new FinancialTransaction
        {
            TransactionCode = $"TX-DEP-{DateTime.UtcNow:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..8].ToUpper()}",
            RentalId = rental.Id,
            TransactionType = TransactionType.DepositPayment,
            Amount = rental.DepositAmount,
            PaymentMethod = request.PaymentMethod,
            ReferenceCode = request.ReferenceCode ?? rental.DepositReportReference ?? $"PAY-DEP-{rental.BookingCode}",
            Notes = request.Notes ?? (rental.DepositReportedAt != null
                ? $"Nhân viên đối chiếu sao kê, xác nhận khoản chuyển cọc khách báo lúc {rental.DepositReportedAt.Value.AddHours(7):HH:mm dd/MM/yyyy}."
                : "Nhân viên ghi nhận tiền cọc nộp tại quầy trước khi giao xe."),
            RecordedByStaffId = currentUserId > 0 ? currentUserId : null,
            TransactionTime = DateTime.UtcNow
        };

        rental.Status = RentalStatus.Deposited;
        rental.DepositedAt = DateTime.UtcNow;

        _context.FinancialTransactions.Add(tx);
        Notifier.Add(_context, rental, "DEPOSIT_RECEIVED", "Đã nhận tiền cọc",
            $"Cơ sở đã nhận cọc {tx.Amount:N0} đ. Xe được giữ cho bạn, nhận xe lúc {Notifier.Vn(rental.StartDate)}.");
        Audit("RECORD_DEPOSIT", rental, new { tx.Amount, tx.TransactionCode, Method = tx.PaymentMethod.ToString() });
        await _context.SaveChangesAsync();

        return Ok(new { 
            success = true, 
            message = "Đã ghi nhận tiền cọc. Đơn chuyển sang Đã đặt cọc, chờ lập biên bản giao xe.", 
            transactionCode = tx.TransactionCode 
        });
    }

    /// <summary>
    /// Bàn giao xe cho khách hàng (Giao xe / Delivery Handover)
    /// Cung cấp thông tin hiện trạng xe: ảnh 5 góc, Odometer, mức nhiên liệu còn lại, phụ kiện
    /// </summary>
    [HttpPost("{id}/handover-delivery")]
    [Authorize]
    public async Task<IActionResult> HandoverDelivery(int id, [FromBody] HandoverDeliveryRequest request)
    {
        var staffIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(staffIdStr, out var staffId);
        if (User.FindFirstValue(ClaimTypes.Role) == UserRole.Customer.ToString())
        {
            return Forbid();
        }

        var rental = await _context.Rentals
            .Include(r => r.Vehicle)
            .Include(r => r.Customer)
            .Include(r => r.Contract)
            .Include(r => r.HandoverRecords)
            .Include(r => r.Transactions)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (rental == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        }

        if (rental.Status != RentalStatus.Deposited)
        {
            return BadRequest(new { success = false, message = "Chỉ lập biên bản giao xe cho đơn đã được xác nhận tiền cọc." });
        }
        if (await _context.Rentals.AnyAsync(r => r.VehicleId == rental.VehicleId && r.Id != rental.Id && r.Status == RentalStatus.InProgress))
        {
            return BadRequest(new { success = false, message = "Xe này đang có khách khác giữ, chưa nhận lại nên chưa giao được." });
        }
        if (rental.Vehicle != null && rental.Vehicle.PhysicalStatus != VehiclePhysicalStatus.Available)
        {
            return BadRequest(new { success = false, message = "Xe chưa ở trạng thái Sẵn sàng (đang bảo dưỡng, sửa chữa, chủ xe giữ hoặc ngừng khai thác) nên chưa giao được." });
        }
        var documentProblem = await _conflictValidator.DocumentProblemAsync(rental.VehicleId, rental.EndDate > DateTime.UtcNow ? rental.EndDate : DateTime.UtcNow);
        if (documentProblem != null)
        {
            return BadRequest(new { success = false, message = documentProblem + " Cập nhật ở mục Giấy tờ xe trước khi giao." });
        }

        // Kiểm tra điều kiện cho thuê xe tự lái theo Điều 78 Luật Đường bộ 2024:
        if (rental.ServiceMode == "SelfDrive" && (string.IsNullOrWhiteSpace(rental.Customer?.DrivingLicenseNumber) || rental.Customer?.DrivingLicenseStatus != AuthController.LicenseVerified))
        {
            return BadRequest(new
            {
                success = false,
                message = "Chặn bàn giao xe tự lái (Điều 78 Luật Đường bộ 2024): Không được giao phương tiện để tự lái cho người thuê chưa có hoặc chưa xác minh Giấy phép lái xe hợp lệ phù hợp với loại xe thuê!"
            });
        }
        var licenceProblem = rental.ServiceMode == "SelfDrive" && rental.Customer != null ? AuthController.LicenceProblem(rental.Customer, rental.EndDate) : null;
        if (licenceProblem != null)
        {
            return BadRequest(new { success = false, message = licenceProblem });
        }

        if (rental.Customer is { IsActive: false })
        {
            return BadRequest(new { success = false, message = "Tài khoản khách đã bị khoá nên không giao xe." });
        }

        // Biên bản đã gửi khách thì khoá: chỉ được giao tại chỗ đúng theo biên bản đó, hoặc Admin điều chỉnh có lý do
        var handover = rental.HandoverRecords.FirstOrDefault(h => h.HandoverType == HandoverType.Delivery);
        var correctionReason = request.CorrectionReason?.Trim();
        var isCorrection = handover != null && !string.IsNullOrEmpty(correctionReason);
        if (handover == null || isCorrection)
        {
            // Số liệu biên bản phải do nhân viên đọc và nhập, máy chủ không tự điền số nào
            var currentKm = rental.Vehicle?.CurrentOdometerKm ?? 0;
            if (request.OdometerKm is null || request.OdometerKm < currentKm || request.OdometerKm > currentKm + 500)
            {
                return BadRequest(new { success = false, message = $"Nhập số km trên đồng hồ, từ {currentKm:N0} đến {currentKm + 500:N0} km. Nếu số km của xe đang sai, quản trị viên sửa ở mục Đội xe trước." });
            }
            if (request.FuelLevelPercent is null or < 0 or > 100)
            {
                return BadRequest(new { success = false, message = "Nhập mức nhiên liệu từ 0 đến 100%." });
            }
            var note = request.VehicleConditionNote?.Trim() ?? "";
            if (note.Length is < 10 or > 900)
            {
                return BadRequest(new { success = false, message = "Ghi tình trạng xe thực tế (10 đến 900 ký tự), kể cả vết xước cũ nếu có." });
            }
            if ((request.IncludedAccessories?.Length ?? 0) > 900 || (request.RecipientName?.Length ?? 0) > 100 || (request.RecipientPhone?.Length ?? 0) > 20)
            {
                return BadRequest(new { success = false, message = "Phụ kiện tối đa 900 ký tự, tên người nhận 100 ký tự, số điện thoại 20 ký tự." });
            }
            if (!HasAllHandoverPhotos(rental.Id, request.FrontImageUrl, request.RearImageUrl, request.LeftSideImageUrl, request.RightSideImageUrl, request.DashboardImageUrl))
            {
                return BadRequest(new { success = false, message = "Cần đủ 5 ảnh (đầu xe, đuôi xe, hai sườn, taplo có số km và kim xăng) tải lên cho đúng đơn này." });
            }
        }
        if (handover != null && !isCorrection && !request.AutoActivate)
        {
            return BadRequest(new { success = false, message = "Biên bản giao xe đã gửi khách nên không sửa được. Cần sửa thì nhờ Admin điều chỉnh và ghi lý do." });
        }
        if (isCorrection && !User.IsInRole("Admin"))
        {
            return StatusCode(403, new { success = false, message = "Chỉ Admin được điều chỉnh biên bản đã gửi khách." });
        }
        var oldSnapshot = handover == null ? null : HandoverSnapshot(handover);
        var updateRecord = handover == null || isCorrection;
        if (handover == null)
        {
            handover = new VehicleHandoverRecord
            {
                RentalId = rental.Id,
                HandoverType = HandoverType.Delivery,
                HandoverTime = DateTime.UtcNow,
                CreatedAt = DateTime.UtcNow
            };
            _context.VehicleHandoverRecords.Add(handover);
        }

        if (updateRecord)
        {
        handover.StaffId = staffId > 0 ? staffId : handover.StaffId;
        handover.RecipientName = !string.IsNullOrWhiteSpace(request.RecipientName) ? request.RecipientName : (rental.Customer?.FullName ?? "Khách hàng");
        handover.RecipientPhone = !string.IsNullOrWhiteSpace(request.RecipientPhone) ? request.RecipientPhone : (rental.Customer?.PhoneNumber ?? "");
        handover.OdometerKm = request.OdometerKm!.Value;
        handover.FuelLevelPercent = request.FuelLevelPercent!.Value;
        handover.VehicleConditionNote = request.VehicleConditionNote!.Trim();
        handover.IncludedAccessories = string.IsNullOrWhiteSpace(request.IncludedAccessories) ? null : request.IncludedAccessories.Trim();
        handover.StaffSignatureNote = $"Nhân viên {StaffDisplayName()} lập biên bản giao xe kèm 5 ảnh lúc {DateTime.UtcNow.AddHours(7):HH:mm dd/MM/yyyy}.";

        // Lưu ảnh kiểm tra xe 5 góc do nhân viên tải lên từ máy
        if (!string.IsNullOrWhiteSpace(request.FrontImageUrl)) handover.FrontImageUrl = request.FrontImageUrl;
        if (!string.IsNullOrWhiteSpace(request.RearImageUrl)) handover.RearImageUrl = request.RearImageUrl;
        if (!string.IsNullOrWhiteSpace(request.LeftSideImageUrl)) handover.LeftSideImageUrl = request.LeftSideImageUrl;
        if (!string.IsNullOrWhiteSpace(request.RightSideImageUrl)) handover.RightSideImageUrl = request.RightSideImageUrl;
        if (!string.IsNullOrWhiteSpace(request.DashboardImageUrl)) handover.DashboardImageUrl = request.DashboardImageUrl;
        }

        if (request.AutoActivate)
        {
            // Giao tại quầy: tiền thuê phải được ghi nhận trước (nút "Đã nhận tiền thuê") và khách ký biên bản giấy
            if (RentOutstanding(rental) > 0)
            {
                return BadRequest(new { success = false, message = $"Chưa ghi nhận đủ tiền thuê, còn thiếu {RentOutstanding(rental):N0} đ. Thu tiền rồi bấm \"Đã nhận tiền thuê\" trong chi tiết đơn trước khi giao." });
            }
            var signProblem = OnSiteSignatureProblem(rental, request.CustomerSignedOnPaper, request.CustomerSignerName);
            if (signProblem != null) return BadRequest(new { success = false, message = signProblem });
            handover.CustomerSignatureNote = $"Khách {request.CustomerSignerName!.Trim()} ký biên bản giao xe bản giấy tại quầy; nhân viên {StaffDisplayName()} ghi nhận lúc {DateTime.UtcNow.AddHours(7):HH:mm dd/MM/yyyy}.";
            rental.Status = RentalStatus.InProgress;
            rental.StartedAt = DateTime.UtcNow;

            if (rental.Vehicle != null)
            {
                rental.Vehicle.PhysicalStatus = VehiclePhysicalStatus.Rented;
                if (handover.OdometerKm > 0)
                {
                    rental.Vehicle.CurrentOdometerKm = handover.OdometerKm;
                }
            }
        }
        else
        {
            rental.StaffNotes = "Cơ sở đã cung cấp hồ sơ bàn giao xe (ảnh 5 góc, Odo, mức xăng) - Chờ khách hàng xem và xác nhận nhận xe.";
        }

        if (isCorrection)
            Notifier.Add(_context, rental, "DELIVERY_CORRECTED", "Biên bản giao xe đã được sửa", $"Cơ sở đã sửa biên bản giao xe. Lý do: {correctionReason}. Xem lại trên trang Chuyến của tôi.");
        else if (rental.Status == RentalStatus.InProgress)
            Notifier.Add(_context, rental, "DELIVERED", "Đã giao xe", $"Bạn đã nhận xe. Hạn trả xe là {Notifier.Vn(rental.EndDate)}; cần thêm thời gian thì gửi yêu cầu gia hạn trước giờ trả.");
        else
            Notifier.Add(_context, rental, "DELIVERY_SLIP", "Biên bản giao xe chờ bạn xác nhận", "Cơ sở đã lập biên bản giao xe (ảnh 5 góc, số km, mức xăng). Xem và xác nhận nhận xe trên trang Chuyến của tôi.");
        if (isCorrection) AuditHandoverCorrection("HANDOVER_DELIVERY_CORRECTION", rental, oldSnapshot!, correctionReason!, handover);
        else if (updateRecord) Audit("HANDOVER_DELIVERY", rental, new { request.OdometerKm, request.FuelLevelPercent });
        else Audit("HANDOVER_DELIVERY_ON_SITE", rental, new { handover.OdometerKm, handover.FuelLevelPercent });
        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = request.AutoActivate 
                ? "Đã lập biên bản giao xe và kích hoạt trạng thái Đang thuê (InProgress)." 
                : "Đã cung cấp hồ sơ bàn giao hiện trạng xe thành công! Chờ khách hàng xem và xác nhận nhận xe để sử dụng.",
            handoverId = handover.Id
        });
    }

    /// <summary>
    /// Sổ quỹ trong ngày: mọi khoản thu/chi đã ghi nhận, gộp theo nhân viên và hình thức.
    /// Nhân viên chỉ xem phần mình ghi để chốt tiền mặt cuối ca; quản trị viên xem tất cả.
    /// </summary>
    [HttpGet("cash-ledger")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> CashLedger([FromQuery] DateTime? date)
    {
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var me);
        var dayVn = (date ?? DateTime.UtcNow.AddHours(7)).Date;
        var fromUtc = dayVn.AddHours(-7);
        var toUtc = fromUtc.AddDays(1);
        var query = _context.FinancialTransactions.AsNoTracking()
            .Where(t => t.TransactionTime >= fromUtc && t.TransactionTime < toUtc && t.TransactionType != TransactionType.DepositDeduction);
        if (!User.IsInRole("Admin")) query = query.Where(t => t.RecordedByStaffId == me);
        var rows = await query
            .OrderBy(t => t.TransactionTime)
            .Select(t => new
            {
                t.TransactionCode,
                t.TransactionTime,
                Type = t.TransactionType.ToString(),
                Method = t.PaymentMethod.ToString(),
                // Hoàn cọc là tiền chi ra, các khoản khác là tiền thu vào
                SignedAmount = t.TransactionType == TransactionType.DepositRefund ? -t.Amount : t.Amount,
                t.ReferenceCode,
                BookingCode = t.Rental!.BookingCode,
                t.RecordedByStaffId,
                StaffName = _context.Users.Where(u => u.Id == t.RecordedByStaffId).Select(u => u.FullName).FirstOrDefault()
            })
            .ToListAsync();
        var byStaff = rows
            .GroupBy(r => new { r.RecordedByStaffId, r.StaffName })
            .Select(g => new
            {
                g.Key.RecordedByStaffId,
                StaffName = g.Key.StaffName ?? "Không rõ",
                CashNet = g.Where(r => r.Method == nameof(PaymentMethod.Cash)).Sum(r => r.SignedAmount),
                TransferNet = g.Where(r => r.Method == nameof(PaymentMethod.BankTransferManual)).Sum(r => r.SignedAmount),
                Count = g.Count()
            })
            .ToList();
        return Ok(new { success = true, date = dayVn.ToString("yyyy-MM-dd"), byStaff, data = rows });
    }

    private const string ReturnNoticeAction = "CUSTOMER_RETURN_NOTICE";

    /// <summary>
    /// Khách báo đã mang xe về điểm trả (Bước 10). Ghi lại trên máy chủ để cơ sở thấy và nghiệm thu.
    /// </summary>
    [HttpPost("{id}/notify-return")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> NotifyReturn(int id, [FromBody] NotifyReturnRequest? request)
    {
        var note = request?.Note?.Trim();
        if (note?.Length > 300)
        {
            return BadRequest(new { success = false, message = "Ghi chú trả xe tối đa 300 ký tự." });
        }
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var currentUserId);
        var rental = await _context.Rentals
            .Include(r => r.HandoverRecords)
            .FirstOrDefaultAsync(r => r.Id == id && r.CustomerId == currentUserId);
        if (rental == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        }
        if (rental.Status != RentalStatus.InProgress || rental.HandoverRecords.Any(h => h.HandoverType == HandoverType.Return))
        {
            return BadRequest(new { success = false, message = "Chỉ báo trả xe khi chuyến đang chạy và cơ sở chưa nghiệm thu." });
        }
        var already = rental.ReturnNotifiedAt != null;
        if (!already)
        {
            rental.ReturnNotifiedAt = DateTime.UtcNow;
            _context.AuditLogs.Add(new AuditLog
            {
                UserId = currentUserId,
                Action = ReturnNoticeAction,
                EntityName = "Rental",
                EntityId = rental.Id,
                NewValues = System.Text.Json.JsonSerializer.Serialize(new { rental.BookingCode, Note = note }),
                Timestamp = DateTime.UtcNow
            });
            if (!string.IsNullOrEmpty(note))
            {
                var stamp = $"[Khách báo trả xe] {note}";
                var merged = string.IsNullOrEmpty(rental.CustomerNotes) ? stamp : rental.CustomerNotes + " | " + stamp;
                rental.CustomerNotes = merged.Length > 1000 ? merged[^1000..] : merged;
            }
            await Notifier.AddStaffAsync(_context, rental, "RETURN_NOTICE", "Khách báo đã trả xe",
                string.IsNullOrEmpty(note) ? "Kiểm tra xe và lập phiếu nghiệm thu." : $"Ghi chú của khách: {note}. Kiểm tra xe và lập phiếu nghiệm thu.");
            await _context.SaveChangesAsync();
        }
        return Ok(new { success = true, message = "Đã báo cơ sở là bạn đã trả xe. Nhân viên sẽ kiểm tra và lập phiếu nghiệm thu." });
    }

    /// <summary>
    /// Khách hàng xem hồ sơ bàn giao và bấm Xác nhận nhận xe để sử dụng (Kích hoạt InProgress)
    /// </summary>
    [HttpPost("{id}/confirm-delivery-handover")]
    [Authorize]
    public async Task<IActionResult> ConfirmDeliveryHandover(int id)
    {
        var role = User.FindFirstValue(ClaimTypes.Role);
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(userIdStr, out var currentUserId);

        var rental = await _context.Rentals
            .Include(r => r.Vehicle)
            .Include(r => r.Customer)
            .Include(r => r.Contract)
            .Include(r => r.HandoverRecords)
            .Include(r => r.Transactions)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (rental == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        }

        if (rental.Status != RentalStatus.Deposited)
        {
            return BadRequest(new { success = false, message = "Chỉ nhận xe khi đơn đã được xác nhận tiền cọc và chưa bắt đầu chuyến." });
        }
        if (await _context.Rentals.AnyAsync(r => r.VehicleId == rental.VehicleId && r.Id != rental.Id && r.Status == RentalStatus.InProgress))
        {
            return BadRequest(new { success = false, message = "Xe này đang có khách khác giữ, chưa nhận lại nên chưa giao được." });
        }
        if (rental.Vehicle != null && rental.Vehicle.PhysicalStatus != VehiclePhysicalStatus.Available)
        {
            return BadRequest(new { success = false, message = "Xe chưa ở trạng thái Sẵn sàng (đang bảo dưỡng, sửa chữa, chủ xe giữ hoặc ngừng khai thác) nên chưa giao được." });
        }
        var documentProblem = await _conflictValidator.DocumentProblemAsync(rental.VehicleId, rental.EndDate > DateTime.UtcNow ? rental.EndDate : DateTime.UtcNow);
        if (documentProblem != null)
        {
            return BadRequest(new { success = false, message = documentProblem + " Cập nhật ở mục Giấy tờ xe trước khi giao." });
        }

        // Kiểm tra điều kiện cho thuê xe tự lái theo Điều 78 Luật Đường bộ 2024:
        if (rental.ServiceMode == "SelfDrive" && (string.IsNullOrWhiteSpace(rental.Customer?.DrivingLicenseNumber) || rental.Customer?.DrivingLicenseStatus != AuthController.LicenseVerified))
        {
            return BadRequest(new
            {
                success = false,
                message = "Chặn bàn giao xe tự lái (Điều 78 Luật Đường bộ 2024): Không được giao phương tiện để tự lái cho người thuê chưa có hoặc chưa xác minh Giấy phép lái xe hợp lệ phù hợp với loại xe thuê!"
            });
        }
        var licenceProblem = rental.ServiceMode == "SelfDrive" && rental.Customer != null ? AuthController.LicenceProblem(rental.Customer, rental.EndDate) : null;
        if (licenceProblem != null)
        {
            return BadRequest(new { success = false, message = licenceProblem });
        }

        if (role != UserRole.Customer.ToString() || rental.CustomerId != currentUserId)
        {
            return StatusCode(403, new { success = false, message = "Chỉ chính khách thuê mới xác nhận bước này. Nhân viên dùng chức năng giao xe hoặc nghiệm thu tại chỗ." });
        }

        // Biên bản giao xe (ODO, nhiên liệu, ảnh 5 góc) do nhân viên lập là căn cứ tính phạt khi trả xe: bắt buộc có trước
        var handover = rental.HandoverRecords.FirstOrDefault(h => h.HandoverType == HandoverType.Delivery);
        if (handover == null)
        {
            return BadRequest(new { success = false, message = "Cơ sở chưa lập biên bản giao xe (ODO, nhiên liệu, ảnh hiện trạng) nên chưa thể xác nhận nhận xe." });
        }

        // Tiền thuê thu trước khi xe rời cơ sở: nhân viên phải xác nhận đã nhận tiền thì khách mới nhận xe được
        if (RentOutstanding(rental) > 0)
        {
            return BadRequest(new { success = false, message = $"Cơ sở chưa xác nhận đã nhận tiền thuê {rental.TotalAmount:N0} đ. Thanh toán cho nhân viên khi nhận xe (tiền mặt hoặc chuyển khoản nội dung THUE {rental.BookingCode}), nhân viên xác nhận xong bạn mới bấm nhận xe." });
        }

        var customerName = rental.Customer?.FullName ?? "Khách hàng";
        handover.CustomerSignatureNote = $"Khách hàng {customerName} đã kiểm tra hiện trạng xe thực tế và xác nhận nhận xe để sử dụng lúc {DateTime.UtcNow.AddHours(7):HH:mm dd/MM/yyyy}.";

        rental.Status = RentalStatus.InProgress;
        rental.StartedAt = DateTime.UtcNow;

        if (rental.Vehicle != null)
        {
            rental.Vehicle.PhysicalStatus = VehiclePhysicalStatus.Rented;
            if (handover.OdometerKm > 0)
            {
                rental.Vehicle.CurrentOdometerKm = handover.OdometerKm;
            }
        }

        Audit("CUSTOMER_CONFIRM_DELIVERY", rental, new { handover.OdometerKm });
        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = "Bạn đã xác nhận nhận xe thành công! Chuyến đi đã bắt đầu (Bước 9: Đang sử dụng xe)."
        });
    }

    /// <summary>
    /// Tiếp nhận xe hoàn trả (Trả xe / Return Handover)
    /// Lập biên bản nghiệm thu xe, tính toán phiếu phạt / quyết toán phụ phí và đối trừ tiền cọc
    /// </summary>
    [HttpPost("{id}/handover-return")]
    [Authorize]
    public async Task<IActionResult> HandoverReturn(int id, [FromBody] HandoverReturnRequest request)
    {
        var staffIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(staffIdStr, out var staffId);
        if (User.FindFirstValue(ClaimTypes.Role) == UserRole.Customer.ToString())
        {
            return Forbid();
        }

        var rental = await _context.Rentals
            .Include(r => r.Vehicle)
            .Include(r => r.Customer)
            .Include(r => r.Contract)
            .Include(r => r.HandoverRecords)
            .Include(r => r.Transactions)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (rental == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        }

        if (rental.Status != RentalStatus.InProgress)
        {
            return BadRequest(new { success = false, message = "Chỉ lập biên bản trả xe cho đơn đang thuê." });
        }

        var deliveryRecord = rental.HandoverRecords.FirstOrDefault(h => h.HandoverType == HandoverType.Delivery);
        var deliveryKm = deliveryRecord?.OdometerKm ?? rental.Vehicle?.CurrentOdometerKm ?? 0;
        var deliveryFuel = deliveryRecord?.FuelLevelPercent ?? 100;
        // Phí theo hợp đồng khách đã ký, không theo bảng phí sửa sau đó
        var policy = await ContractTerms.PolicyForAsync(_context, rental.Contract);

        // Phiếu nghiệm thu đã gửi khách thì khoá: chỉ được hoàn tất đúng theo phiếu đó, hoặc Admin điều chỉnh có lý do
        var handover = rental.HandoverRecords.FirstOrDefault(h => h.HandoverType == HandoverType.Return);
        var correctionReason = request.CorrectionReason?.Trim();
        var isCorrection = handover != null && !string.IsNullOrEmpty(correctionReason);
        if (handover != null && !isCorrection && !request.FinalizeNow)
        {
            return BadRequest(new { success = false, message = "Phiếu nghiệm thu đã gửi khách nên không sửa được. Cần sửa thì nhờ Admin điều chỉnh và ghi lý do." });
        }
        if (isCorrection && !User.IsInRole("Admin"))
        {
            return StatusCode(403, new { success = false, message = "Chỉ Admin được điều chỉnh phiếu nghiệm thu đã gửi khách." });
        }
        var oldSnapshot = handover == null ? null : HandoverSnapshot(handover, rental);
        var updateRecord = handover == null || isCorrection;
        var newDamages = new List<VehicleDamage>();
        if (updateRecord)
        {
        // ---- Số liệu đọc trên xe: bắt buộc, có giới hạn hợp lý ----
        var maxKm = deliveryKm + Math.Max(1000, rental.RentalDays * 1500);
        if (request.OdometerKm is null || request.OdometerKm < deliveryKm || request.OdometerKm > maxKm)
        {
            return BadRequest(new { success = false, message = $"Nhập số km trên đồng hồ, từ {deliveryKm:N0} đến {maxKm:N0} km." });
        }
        if (request.FuelLevelPercent is null or < 0 or > 100)
        {
            return BadRequest(new { success = false, message = "Nhập mức nhiên liệu từ 0 đến 100%." });
        }
        var conditionNote = request.VehicleConditionNote?.Trim() ?? "";
        if (conditionNote.Length is < 10 or > 600)
        {
            return BadRequest(new { success = false, message = "Ghi tình trạng xe lúc nhận lại (10 đến 600 ký tự)." });
        }
        if ((request.RecipientName?.Length ?? 0) > 100 || (request.RecipientPhone?.Length ?? 0) > 20 || (request.Notes?.Length ?? 0) > 500)
        {
            return BadRequest(new { success = false, message = "Tên tối đa 100 ký tự, số điện thoại 20 ký tự, ghi chú 500 ký tự." });
        }
        if (!HasAllHandoverPhotos(rental.Id, request.FrontImageUrl, request.RearImageUrl, request.LeftSideImageUrl, request.RightSideImageUrl, request.DashboardImageUrl))
        {
            return BadRequest(new { success = false, message = "Cần đủ 5 ảnh nghiệm thu (đầu xe, đuôi xe, hai sườn, taplo có số km và kim xăng) tải lên cho đúng đơn này." });
        }

        // ---- Máy chủ tự tính phạt theo bảng giá cơ sở, không nhận số do trình duyệt gửi ----
        // Phí trả muộn theo giờ trả thực tế; điều chỉnh phiếu thì giữ giờ trả gốc
        var (lateHours, lateFee) = LateFee(rental, isCorrection ? handover!.HandoverTime : DateTime.UtcNow, policy.LateFeePerHour);
        request.LateHours = lateHours;
        request.LatePenalty = lateFee;

        var allowanceKm = rental.RentalDays * policy.KmLimitPerDay + rental.AddOnExtendedDistanceKm;
        request.ExcessKm = Math.Max(0, request.OdometerKm.Value - deliveryKm - allowanceKm);
        request.ExcessKmPenalty = request.ExcessKm * policy.ExcessKmRate;

        request.FuelShortagePercent = Math.Max(0, deliveryFuel - request.FuelLevelPercent.Value);
        request.FuelPenalty = request.FuelShortagePercent > 0
            ? Math.Ceiling(request.FuelShortagePercent * policy.TankLitres / 100m) * policy.FuelPricePerLitre + policy.FuelServiceFee
            : 0;

        if (request.CleaningPenalty != 0 && (request.CleaningPenalty < policy.CleaningFeeMin || request.CleaningPenalty > policy.CleaningFeeMax))
        {
            return BadRequest(new { success = false, message = $"Phí vệ sinh là 0 hoặc từ {policy.CleaningFeeMin:N0} đến {policy.CleaningFeeMax:N0} đ." });
        }
        request.CleaningPenalty += request.Deodorize ? policy.DeodorizeFee : 0;
        if (request.CleaningPenalty > 0 && !conditionNote.Contains("bẩn", StringComparison.OrdinalIgnoreCase) && !conditionNote.Contains("mùi", StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { success = false, message = "Có thu phí vệ sinh hoặc khử mùi thì ghi rõ xe bẩn hoặc ám mùi thế nào trong tình trạng xe." });
        }

        // Hư hỏng: từng vết có mô tả, ảnh và số tiền; tổng là tiền bồi thường. Vượt hạn mức thì chỉ Admin ghi.
        var damages = request.Damages ?? new List<DamageItemRequest>();
        if (damages.Count > 10)
        {
            return BadRequest(new { success = false, message = "Ghi tối đa 10 hư hỏng trên một phiếu." });
        }
        foreach (var d in damages)
        {
            var desc = d.Description?.Trim() ?? "";
            if (desc.Length is < 5 or > 500 || d.Cost <= 0 || d.Cost > 500_000_000 || !HasAllHandoverPhotos(rental.Id, d.PhotoPath))
            {
                return BadRequest(new { success = false, message = "Mỗi hư hỏng cần mô tả (5 đến 500 ký tự), số tiền lớn hơn 0 và một ảnh chụp vết hỏng tải lên cho đơn này." });
            }
            var quote = d.QuoteRef?.Trim();
            if (d.Cost >= RentalRules.DamageQuoteThreshold && (quote == null || quote.Length is < 3 or > 100))
            {
                return BadRequest(new { success = false, message = $"Vết \"{desc}\" từ {RentalRules.DamageQuoteThreshold:N0} đ trở lên cần số báo giá của gara hoặc phiếu giám định (3 đến 100 ký tự)." });
            }
            newDamages.Add(new VehicleDamage
            {
                RentalId = rental.Id,
                VehicleId = rental.VehicleId,
                Description = desc,
                SeverityLevel = d.Cost >= 10_000_000 ? DamageSeverity.Severe : d.Cost >= 2_000_000 ? DamageSeverity.Moderate : DamageSeverity.Minor,
                EstimatedRepairCost = d.Cost,
                CompensationChargedToCustomer = d.Cost,
                Status = DamageStatus.Reported,
                SecurePhotoPathsJson = System.Text.Json.JsonSerializer.Serialize(new[] { d.PhotoPath }),
                RepairQuoteRef = string.IsNullOrWhiteSpace(d.QuoteRef) ? null : d.QuoteRef.Trim(),
                DiscoveredAt = DateTime.UtcNow,
            });
        }
        request.DamagePenalty = newDamages.Sum(d => d.CompensationChargedToCustomer);
        if (request.DamagePenalty > policy.DamageStaffLimit && !User.IsInRole("Admin"))
        {
            return StatusCode(403, new { success = false, message = $"Bồi thường hư hỏng {request.DamagePenalty:N0} đ vượt hạn mức nhân viên ({policy.DamageStaffLimit:N0} đ). Nhờ quản trị viên lập phiếu này." });
        }

        var penaltyParts = new[] { request.ExcessKmPenalty, request.FuelPenalty, request.LatePenalty, request.CleaningPenalty, request.DamagePenalty };

        // Máy chủ tự tính đối trừ cọc, không nhận số tiền hoàn / phải thu do trình duyệt gửi lên
        var totalPenalty = penaltyParts.Sum();
        var heldDeposit = HeldDeposit(rental);
        var deducted = Math.Min(totalPenalty, heldDeposit);
        var depositRefund = heldDeposit - deducted;
        var customerMustPay = totalPenalty - deducted;
        rental.TotalPenaltyAmount = totalPenalty;
        rental.DepositDeductedAmount = deducted;
        rental.DepositRefundAmount = depositRefund;

        // Từng khoản phạt lưu ở cột riêng của biên bản trả xe (ExcessKmPenalty, FuelPenalty...), ghi chú chỉ là tình trạng xe
        var noteWithPenalty = conditionNote;

        if (handover == null)
        {
            handover = new VehicleHandoverRecord
            {
                RentalId = rental.Id,
                HandoverType = HandoverType.Return,
                HandoverTime = DateTime.UtcNow,
                CreatedAt = DateTime.UtcNow
            };
            _context.VehicleHandoverRecords.Add(handover);
        }

        handover.StaffId = staffId > 0 ? staffId : handover.StaffId;
        handover.RecipientName = !string.IsNullOrWhiteSpace(request.RecipientName) ? request.RecipientName : (rental.Customer?.FullName ?? "Khách hàng");
        handover.RecipientPhone = !string.IsNullOrWhiteSpace(request.RecipientPhone) ? request.RecipientPhone : (rental.Customer?.PhoneNumber ?? "");
        handover.OdometerKm = request.OdometerKm.Value;
        handover.FuelLevelPercent = request.FuelLevelPercent.Value;
        handover.VehicleConditionNote = noteWithPenalty;
        handover.StaffSignatureNote = $"Nhân viên {StaffDisplayName()} nghiệm thu xe kèm 5 ảnh, lập phiếu phụ phí lúc {DateTime.UtcNow.AddHours(7):HH:mm dd/MM/yyyy}.";
        handover.ExcessKm = request.ExcessKm;
        handover.ExcessKmPenalty = request.ExcessKmPenalty;
        handover.FuelShortagePercent = request.FuelShortagePercent;
        handover.FuelPenalty = request.FuelPenalty;
        handover.LateHours = request.LateHours;
        handover.LatePenalty = request.LatePenalty;
        handover.CleaningPenalty = request.CleaningPenalty;
        handover.DamagePenalty = request.DamagePenalty;
        handover.TotalPenalty = totalPenalty;

        // Phiếu sửa thì thay danh sách hư hỏng cũ của phiếu này
        if (isCorrection)
        {
            var oldDamages = await _context.VehicleDamages.Where(d => d.HandoverRecordId == handover.Id && d.Status == DamageStatus.Reported).ToListAsync();
            _context.VehicleDamages.RemoveRange(oldDamages);
        }
        foreach (var d in newDamages) { d.HandoverRecord = handover; _context.VehicleDamages.Add(d); }
        if (!string.IsNullOrWhiteSpace(request.FrontImageUrl)) handover.FrontImageUrl = request.FrontImageUrl;
        if (!string.IsNullOrWhiteSpace(request.RearImageUrl)) handover.RearImageUrl = request.RearImageUrl;
        if (!string.IsNullOrWhiteSpace(request.LeftSideImageUrl)) handover.LeftSideImageUrl = request.LeftSideImageUrl;
        if (!string.IsNullOrWhiteSpace(request.RightSideImageUrl)) handover.RightSideImageUrl = request.RightSideImageUrl;
        if (!string.IsNullOrWhiteSpace(request.DashboardImageUrl)) handover.DashboardImageUrl = request.DashboardImageUrl;
        }
        var returnKm = handover!.OdometerKm;
        var returnFuel = handover.FuelLevelPercent;

        if (request.FinalizeNow)
        {
            // Hoàn tất tại quầy chỉ khi khách có mặt và ký phiếu giấy. Không ghi tiền nào đã "đi":
            // tiền thuê, hoàn cọc, phạt vượt cọc được ghi riêng khi tiền thật sự đã thu hoặc đã chuyển.
            var signProblem = OnSiteSignatureProblem(rental, request.CustomerSignedOnPaper, request.CustomerSignerName);
            if (signProblem != null) return BadRequest(new { success = false, message = signProblem });
            if (RentOutstanding(rental) > 0)
                return BadRequest(new { success = false, message = $"Đơn còn thiếu {RentOutstanding(rental):N0} đ tiền thuê (gia hạn hoặc thu thiếu). Thu đủ rồi mới hoàn tất." });
            handover.CustomerSignatureNote = $"Khách {request.CustomerSignerName!.Trim()} ký đồng ý phiếu nghiệm thu bản giấy tại quầy; nhân viên {StaffDisplayName()} ghi nhận lúc {DateTime.UtcNow.AddHours(7):HH:mm dd/MM/yyyy}.";
            rental.Status = RentalStatus.Completed;
            rental.CompletedAt = DateTime.UtcNow;
            await CloseContractAsync(rental.Id, ContractStatus.Completed);

            if (rental.Vehicle != null)
            {
                rental.Vehicle.PhysicalStatus = newDamages.Count > 0 ? VehiclePhysicalStatus.UnderRepair : VehiclePhysicalStatus.Available;
                if (returnKm > rental.Vehicle.CurrentOdometerKm) rental.Vehicle.CurrentOdometerKm = returnKm;
                rental.Vehicle.FuelLevelPercent = Math.Clamp(returnFuel, 0, 100);
            }

            RecordSettlementTransactions(rental, staffId > 0 ? staffId : null, PaymentMethod.BankTransferManual, request.Notes, deductionOnly: true);
        }
        else
        {
            rental.StaffNotes = "Cơ sở đã lập phiếu phạt / quyết toán phụ phí trả xe - Chờ bên thuê xem và xác nhận quyết toán.";
            // Khách có hạn xem phiếu; mỗi lần sửa phiếu thì tính lại hạn từ lúc sửa
            rental.SettlementDueAt = DateTime.UtcNow.AddHours(policy.SettlementResponseHours);
            if (rental.Vehicle != null)
            {
                // Xe đã về bãi: không còn "đang cho thuê"; có hư hỏng thì chuyển sửa chữa
                rental.Vehicle.PhysicalStatus = newDamages.Count > 0 ? VehiclePhysicalStatus.UnderRepair : VehiclePhysicalStatus.Available;
                if (returnKm > rental.Vehicle.CurrentOdometerKm) rental.Vehicle.CurrentOdometerKm = returnKm;
                rental.Vehicle.FuelLevelPercent = Math.Clamp(returnFuel, 0, 100);
            }
        }

        if (rental.Status == RentalStatus.Completed)
            Notifier.Add(_context, rental, "RENTAL_COMPLETED", "Đơn thuê đã hoàn tất", $"Cơ sở đã nhận xe và quyết toán: phụ phí {rental.TotalPenaltyAmount:N0} đ, cọc được hoàn {rental.DepositRefundAmount:N0} đ. Cảm ơn bạn đã thuê xe.");
        else
            Notifier.Add(_context, rental, "SETTLEMENT_SLIP", isCorrection ? "Phiếu nghiệm thu đã được sửa" : "Phiếu nghiệm thu trả xe",
                $"Cơ sở đã nhận xe và lập phiếu: phụ phí {rental.TotalPenaltyAmount:N0} đ, cọc được hoàn {rental.DepositRefundAmount:N0} đ. Đồng ý hoặc khiếu nại trước {Notifier.Vn(rental.SettlementDueAt ?? DateTime.UtcNow)}; quá hạn, phiếu được coi là đã đồng ý.");
        if (isCorrection) AuditHandoverCorrection("HANDOVER_RETURN_CORRECTION", rental, oldSnapshot!, correctionReason!, handover, HandoverSnapshot(handover, rental));
        else if (updateRecord) Audit("HANDOVER_RETURN", rental, new { request.OdometerKm, request.FuelLevelPercent, request.ExcessKm, request.FuelShortagePercent, request.LateHours, request.CleaningPenalty, request.DamagePenalty, rental.TotalPenaltyAmount, Damages = newDamages.Count, request.FinalizeNow });
        else Audit("HANDOVER_RETURN_FINALIZE", rental, new { returnKm, returnFuel, rental.TotalPenaltyAmount });
        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = request.FinalizeNow 
                ? "Đã nghiệm thu và hoàn tất đơn. Ghi nhận tiền thuê, hoàn cọc hoặc phạt vượt cọc khi tiền đã thu hoặc đã chuyển."
                : "Đã lập phiếu phạt / nghiệm thu xe! Chờ khách hàng xem và xác nhận thanh toán để hoàn tất.",
            handoverId = handover.Id
        });
    }

    /// <summary>
    /// Bên thuê (khách hàng) xem phiếu phạt / quyết toán và xác nhận thanh toán/đối trừ cọc để hoàn tất hợp đồng
    /// </summary>
    [HttpPost("{id}/confirm-settlement")]
    [Authorize]
    public async Task<IActionResult> ConfirmSettlement(int id)
    {
        var role = User.FindFirstValue(ClaimTypes.Role);
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(userIdStr, out var currentUserId);

        var rental = await _context.Rentals
            .Include(r => r.Vehicle)
            .Include(r => r.Customer)
            .Include(r => r.HandoverRecords)
            .Include(r => r.Transactions)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (rental == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        }

        if (role != UserRole.Customer.ToString() || rental.CustomerId != currentUserId)
        {
            return StatusCode(403, new { success = false, message = "Chỉ chính khách thuê mới xác nhận bước này. Nhân viên dùng chức năng giao xe hoặc nghiệm thu tại chỗ." });
        }

        if (rental.Status != RentalStatus.InProgress)
        {
            return BadRequest(new { success = false, message = "Chỉ quyết toán đơn đang thuê đã có biên bản trả xe." });
        }

        var returnHandover = rental.HandoverRecords.FirstOrDefault(h => h.HandoverType == HandoverType.Return);
        if (returnHandover == null)
        {
            return BadRequest(new { success = false, message = "Nhân viên chưa lập biên bản trả xe và phiếu đối trừ cọc cho đơn này." });
        }
        else if (DisputeOpen(rental))
        {
            return BadRequest(new { success = false, message = "Khiếu nại của bạn đang được cơ sở xem xét. Khi có kết quả, bạn xem lại phiếu rồi xác nhận." });
        }
        else if (RentOutstanding(rental) > 0)
        {
            return BadRequest(new { success = false, message = $"Đơn còn thiếu {RentOutstanding(rental):N0} đ tiền thuê. Thanh toán phần còn thiếu cho nhân viên, nhân viên xác nhận xong bạn mới quyết toán được." });
        }
        else
        {
            var customerName = rental.Customer?.FullName ?? "Khách hàng";
            returnHandover.CustomerSignatureNote = $"Khách hàng {customerName} đã kiểm tra phiếu phạt và xác nhận quyết toán đối trừ cọc lúc {DateTime.UtcNow.AddHours(7):HH:mm dd/MM/yyyy}.";
        }

        rental.Status = RentalStatus.Completed;
        rental.CompletedAt = DateTime.UtcNow;
        await CloseContractAsync(rental.Id, ContractStatus.Completed);

        if (rental.Vehicle != null)
        {
            if (rental.Vehicle.PhysicalStatus == VehiclePhysicalStatus.Rented) rental.Vehicle.PhysicalStatus = VehiclePhysicalStatus.Available;
            if (returnHandover.OdometerKm > rental.Vehicle.CurrentOdometerKm) rental.Vehicle.CurrentOdometerKm = returnHandover.OdometerKm;
            rental.Vehicle.FuelLevelPercent = Math.Clamp(returnHandover.FuelLevelPercent, 0, 100);
        }

        // Khách đồng ý phiếu: chỉ ghi phần đối trừ trên cọc cơ sở đang giữ (không có tiền đi lại).
        // Tiền hoàn cọc và tiền phạt vượt cọc chờ nhân viên xác nhận đã chuyển hoặc đã thu.
        RecordSettlementTransactions(rental, null, PaymentMethod.BankTransferManual, null, deductionOnly: true);

        Audit("CUSTOMER_CONFIRM_SETTLEMENT", rental, new { rental.TotalPenaltyAmount, rental.DepositDeductedAmount, rental.DepositRefundAmount });
        await Notifier.AddStaffAsync(_context, rental, "SETTLEMENT_CONFIRMED", "Khách đồng ý phiếu nghiệm thu",
            rental.DepositRefundAmount > 0 ? $"Chuyển hoàn cọc {rental.DepositRefundAmount:N0} đ cho khách rồi xác nhận trong đơn."
            : rental.TotalPenaltyAmount > rental.DepositDeductedAmount ? $"Thu phần phạt vượt cọc {rental.TotalPenaltyAmount - rental.DepositDeductedAmount:N0} đ rồi xác nhận trong đơn."
            : "Đơn đã hoàn tất, không còn khoản tiền nào phải xử lý.");
        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = "Bạn đã xác nhận quyết toán và hoàn tất hợp đồng thuê xe thành công! (Bước 12: Hoàn tất hợp đồng)."
        });
    }

    /// <summary>
    /// Ký điện tử hợp đồng thuê xe cá nhân (Mẫu số 541 / Bộ luật Dân sự)
    /// </summary>
    [HttpPost("{id}/sign-contract")]
    [Authorize]
    public async Task<IActionResult> SignContract(int id, [FromBody] SignContractRequest request)
    {
        // Chữ ký là chữ gõ hoặc ảnh nét ký nhỏ; chặn chuỗi quá lớn làm phình bản chụp hợp đồng
        if ((request.SignatureDataUrl?.Length ?? 0) > 200_000)
            return BadRequest(new { success = false, message = "Chữ ký quá lớn, ký lại bằng nét gọn hơn." });
        var rental = await _context.Rentals
            .Include(r => r.Customer)
            .Include(r => r.Vehicle)
            .Include(r => r.Contract)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (rental == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        }

        var currentUserIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(currentUserIdStr, out var currentUserId);
        var userRole = User.FindFirstValue(ClaimTypes.Role) ?? "";

        // CHỈ CÓ KHÁCH THUÊ XE (Bên B sở hữu đơn) MỚI ĐƯỢC XÁC NHẬN CHỮ KÝ ĐIỆN TỬ
        // Nhân viên / Admin tuyệt đối không được xác nhận chữ ký điện tử thay khách hàng
        if (userRole != "Customer" || rental.CustomerId != currentUserId)
        {
            return StatusCode(403, new { 
                success = false, 
                message = "Chỉ có khách thuê xe (Bên B) mới được quyền ký điện tử xác nhận hợp đồng. Nhân viên cơ sở không được quyền xác nhận ký thay." 
            });
        }

        if (rental.Status != RentalStatus.Confirmed)
        {
            return BadRequest(new { success = false, message = "Chỉ ký hợp đồng khi đơn đã được cơ sở duyệt và chưa nhận cọc." });
        }
        if (rental.Contract?.CustomerSignedAt != null)
        {
            return BadRequest(new { success = false, message = "Hợp đồng này đã ký, không ký lại được." });
        }

        var citizenId = FirstFilled(request.CitizenId, rental.Customer?.CitizenId);
        var licence = FirstFilled(request.DrivingLicenseNumber, rental.Customer?.DrivingLicenseNumber);
        var address = FirstFilled(request.Address, rental.Customer?.Address);
        if (citizenId == null || licence == null || address == null)
        {
            return BadRequest(new { success = false, message = "Cần đủ số CCCD, số giấy phép lái xe và địa chỉ để ký hợp đồng." });
        }

        if (!System.Text.RegularExpressions.Regex.IsMatch(citizenId, "^([0-9]{9}|[0-9]{12})$"))
        {
            return BadRequest(new { success = false, message = "Số CCCD phải gồm 12 chữ số (CMND cũ 9 chữ số)." });
        }
        if (!string.IsNullOrWhiteSpace(rental.Customer?.CitizenId) && citizenId != rental.Customer.CitizenId.Trim())
        {
            return BadRequest(new { success = false, message = "Số CCCD trên hợp đồng phải đúng số CCCD trong hồ sơ của bạn. Cần đổi số CCCD thì liên hệ cơ sở." });
        }
        var citizenLookup = CarRental.Api.Infrastructure.Security.SensitiveData.Lookup(citizenId);
        if (string.IsNullOrWhiteSpace(rental.Customer?.CitizenId)
            && await _context.Users.AnyAsync(u => u.Id != rental.CustomerId && u.CitizenIdLookup == citizenLookup))
        {
            return BadRequest(new { success = false, message = "Số CCCD này đã gắn với một tài khoản khác. Liên hệ cơ sở để được hỗ trợ." });
        }
        // Xe tự lái: ký được khi đã nộp ảnh GPLX (đang chờ duyệt hoặc đã duyệt); giao xe mới bắt buộc đã duyệt.
        // Số GPLX trên hợp đồng phải đúng số trong hồ sơ, là số mà nhân viên đối chiếu với ảnh.
        if (rental.ServiceMode == "SelfDrive")
        {
            var lic = rental.Customer?.DrivingLicenseStatus;
            var hasPhoto = !string.IsNullOrEmpty(rental.Customer?.DrivingLicenseFrontImageUrl);
            if (lic == AuthController.LicenseRejected)
            {
                return BadRequest(new { success = false, message = "Ảnh GPLX của bạn bị cơ sở từ chối. Tải lại ảnh mặt trước GPLX rõ nét rồi ký hợp đồng." });
            }
            if (!hasPhoto || (lic != AuthController.LicenseVerified && lic != AuthController.LicensePending))
            {
                return BadRequest(new { success = false, message = "Cần tải ảnh mặt trước GPLX trước khi ký hợp đồng xe tự lái." });
            }
            if (!string.IsNullOrWhiteSpace(rental.Customer!.DrivingLicenseNumber) && licence != rental.Customer.DrivingLicenseNumber)
            {
                return BadRequest(new { success = false, message = "Số GPLX trên hợp đồng phải đúng số GPLX trong hồ sơ của bạn." });
            }
            var problem = AuthController.LicenceProblem(rental.Customer!, rental.EndDate);
            if (problem != null)
            {
                return BadRequest(new { success = false, message = problem });
            }
        }

        // Hồ sơ khách chỉ được điền khi còn trống; giấy tờ dùng cho hợp đồng này lưu trong ảnh chụp lúc ký
        if (rental.Customer != null)
        {
            if (string.IsNullOrWhiteSpace(rental.Customer.CitizenId)) rental.Customer.CitizenId = citizenId;
            if (string.IsNullOrWhiteSpace(rental.Customer.DrivingLicenseNumber)) rental.Customer.DrivingLicenseNumber = licence;
            if (string.IsNullOrWhiteSpace(rental.Customer.Address)) rental.Customer.Address = address;
        }

        var signedAtUtc = DateTime.UtcNow;
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString();
        // Bên A và tài khoản nhận cọc lúc ký được chụp lại: sửa cài đặt sau này không làm đổi hợp đồng đã ký
        var facility = await FacilityPolicy.LoadAsync(_context);
        var fees = ContractFees.From(facility);
        if (!string.IsNullOrEmpty(request.FeesStamp) && request.FeesStamp != fees.Stamp)
        {
            return Conflict(new { success = false, message = "Cơ sở vừa đổi bảng phụ phí nên Điều 3 đã khác bản bạn đang đọc. Mở lại hợp đồng, đọc mức mới rồi ký." });
        }
        var snapshotJson = System.Text.Json.JsonSerializer.Serialize(new
        {
            TermsVersion = ContractTerms.Version,
            ContractTerms.LegalBases,
            Fees = fees,
            rental.BookingCode,
            Vehicle = new { rental.Vehicle?.LicensePlate, rental.Vehicle?.Make, rental.Vehicle?.Model },
            rental.StartDate,
            rental.EndDate,
            rental.RentalDays,
            rental.DailyRateSnapshot,
            rental.BaseRentalFee,
            rental.DeliveryFee,
            rental.DeliveryAddress,
            DiscountAmount = 0m, // giữ nguyên dạng ảnh chụp hợp đồng đã ký trước đây
            rental.TotalAmount,
            rental.DepositAmount,
            Customer = new { rental.Customer?.FullName, rental.Customer?.PhoneNumber, CitizenId = citizenId, DrivingLicenseNumber = licence, Address = address },
            Facility = new
            {
                Name = facility.FacilityName, facility.RepresentativeName, facility.RepresentativeTitle, facility.BusinessRegistration,
                Address = facility.FacilityAddress, facility.Hotline,
                DepositAccount = facility.HasDepositAccount ? new { BankName = facility.DepositBankName, AccountNumber = facility.DepositAccountNumber, AccountName = facility.DepositAccountName } : null
            },
            TypedSignature = request.SignatureDataUrl,
            SignedAtUtc = signedAtUtc,
            IpAddress = ip
        });
        var snapshotHash = "SHA-256:" + Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(snapshotJson))).ToLowerInvariant();

        var contract = rental.Contract;
        if (contract == null)
        {
            contract = new RentalContract
            {
                ContractCode = $"HĐTX-{rental.BookingCode}",
                RentalId = rental.Id,
                CustomerId = rental.CustomerId,
                VehicleId = rental.VehicleId,
                CreatedByStaffId = currentUserId > 0 ? currentUserId : null,
                TermsAndConditions = "Mẫu số 541/HĐTX - Bộ Luật Dân Sự 2015. Hợp đồng thuê xe cá nhân tự lái.",
                Status = ContractStatus.Active,
                SignedAt = DateTime.UtcNow,
                CustomerSignedAt = DateTime.UtcNow,
                CustomerSignatureName = rental.Customer?.FullName ?? "Khách hàng",
                CreatedAt = DateTime.UtcNow
            };
            _context.RentalContracts.Add(contract);
        }
        else
        {
            contract.SignedAt = DateTime.UtcNow;
            contract.CustomerSignedAt = DateTime.UtcNow;
            contract.CustomerSignatureName = rental.Customer?.FullName ?? "Khách hàng";
            contract.Status = ContractStatus.Active;
            contract.UpdatedAt = DateTime.UtcNow;
        }

        contract.SignedAt = signedAtUtc;
        contract.CustomerSignedAt = signedAtUtc;
        contract.CustomerIpAddress = ip;
        contract.SignedSnapshotJson = snapshotJson;
        contract.SignatureSha256 = snapshotHash;

        Audit("SIGN_RENTAL_CONTRACT", rental, new { contract.ContractCode, contract.SignatureSha256 });
        await Notifier.AddStaffAsync(_context, rental, "CONTRACT_SIGNED", "Khách đã ký hợp đồng",
            $"Hợp đồng {contract.ContractCode} đã ký. Chờ khách đóng cọc {rental.DepositAmount:N0} đ trước giờ nhận xe {Notifier.Vn(rental.StartDate)}.");
        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = "Ký điện tử hợp đồng thành công!",
            contractCode = contract.ContractCode,
            signedAt = contract.SignedAt
        });
    }

    /// <summary>Ghi nhật ký một bước của đơn; gọi trước SaveChanges để lưu cùng thay đổi.</summary>
    /// <summary>Nội dung biên bản để lưu lại trước và sau khi Admin điều chỉnh (ảnh chỉ ghi có hay không)</summary>
    private static object HandoverSnapshot(VehicleHandoverRecord h, Rental? rental = null) => new
    {
        h.OdometerKm,
        h.FuelLevelPercent,
        h.VehicleConditionNote,
        h.IncludedAccessories,
        h.RecipientName,
        h.RecipientPhone,
        Images = new[] { h.FrontImageUrl, h.RearImageUrl, h.LeftSideImageUrl, h.RightSideImageUrl, h.DashboardImageUrl }.Count(u => !string.IsNullOrWhiteSpace(u)),
        TotalPenalty = rental?.TotalPenaltyAmount,
        DepositRefund = rental?.DepositRefundAmount
    };

    private void AuditHandoverCorrection(string action, Rental rental, object before, string reason, VehicleHandoverRecord after, object? afterSnapshot = null)
    {
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId);
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = userId > 0 ? userId : null,
            Action = action,
            EntityName = "Rental",
            EntityId = rental.Id,
            OldValues = System.Text.Json.JsonSerializer.Serialize(before),
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { rental.BookingCode, Reason = reason, After = afterSnapshot ?? HandoverSnapshot(after) }),
            IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(),
            Timestamp = DateTime.UtcNow
        });
    }

    private void Audit(string action, Rental rental, object? details = null)
    {
        var oldStatus = _context.Entry(rental).Property(r => r.Status).OriginalValue;
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId);
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = userId > 0 ? userId : null,
            Action = action,
            EntityName = "Rental",
            EntityId = rental.Id,
            OldValues = oldStatus != rental.Status ? System.Text.Json.JsonSerializer.Serialize(new { Status = oldStatus.ToString() }) : null,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { rental.BookingCode, Status = rental.Status.ToString(), Details = details }),
            IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(),
            Timestamp = DateTime.UtcNow
        });
    }

    /// <summary>Các bước đã làm trên một đơn: ai làm, lúc nào.</summary>
    [HttpGet("{id}/history")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetHistory(int id)
    {
        var rows = await _context.AuditLogs.AsNoTracking()
            .Where(a => a.EntityName == "Rental" && a.EntityId == id)
            .OrderBy(a => a.Timestamp).ThenBy(a => a.Id)
            .Select(a => new { a.Id, a.Action, a.Timestamp, By = a.User != null ? a.User.FullName : null })
            .ToListAsync();
        return Ok(new { success = true, data = rows });
    }

    private static string? FirstFilled(params string?[] values) =>
        values.Select(v => v?.Trim()).FirstOrDefault(v => !string.IsNullOrWhiteSpace(v));

    /// <summary>Hạn đặt cọc mới tính từ bây giờ theo cài đặt của cơ sở</summary>
    private async Task<DateTime> NewDepositDueAsync(Rental rental) =>
        RentalRules.DepositDueAt(DateTime.UtcNow, rental.StartDate, (await FacilityPolicy.LoadAsync(_context)).DepositHoldHours);

    /// <summary>Khoá theo xe trong giao dịch hiện tại (sp_getapplock), để hai thao tác giữ lịch cùng một xe chạy lần lượt.</summary>
    private async Task LockVehicleAsync(int vehicleId)
    {
        await _context.Database.ExecuteSqlRawAsync(
            "DECLARE @r int; EXEC @r = sp_getapplock @Resource = {0}, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000; IF @r < 0 THROW 51000, N'Xe đang được người khác thao tác, thử lại sau ít giây.', 1;",
            $"vehicle-schedule-{vehicleId}");
    }

    /// <summary>Đóng hợp đồng thuê khi đơn kết thúc (hoàn tất, huỷ, bị từ chối).</summary>
    private async Task CloseContractAsync(int rentalId, ContractStatus status)
    {
        var contract = await _context.RentalContracts.FirstOrDefaultAsync(c => c.RentalId == rentalId);
        if (contract == null || contract.ClosedAt != null) return;
        contract.Status = status;
        contract.ClosedAt = DateTime.UtcNow;
        contract.UpdatedAt = DateTime.UtcNow;
    }

    /// <summary>
    /// Chính sách huỷ đơn đã cọc: huỷ trước giờ nhận xe từ 72 giờ trở lên hoàn 100% cọc,
    /// từ 24 đến dưới 72 giờ hoàn 50%, dưới 24 giờ hoặc đã quá giờ nhận không hoàn. Lỗi do cơ sở: hoàn 100%.
    /// </summary>
    public static (decimal Held, decimal Fee, decimal Refund, string Rule) CancellationPolicy(Rental rental, bool facilityFault)
    {
        var held = HeldDeposit(rental);
        if (held <= 0) return (0, 0, 0, "chưa nhận cọc");
        var (rate, rule) = CancellationRate(rental, facilityFault);
        var fee = Math.Round(held * rate, 0);
        return (held, fee, held - fee, rule);
    }

    private static (decimal Rate, string Rule) CancellationRate(Rental rental, bool facilityFault)
    {
        if (facilityFault) return (0m, "huỷ do cơ sở, hoàn toàn bộ cọc");
        var hoursBefore = (rental.StartDate - DateTime.UtcNow).TotalHours;
        return hoursBefore >= 72 ? (0m, "huỷ trước giờ nhận xe từ 72 giờ, hoàn toàn bộ cọc")
            : hoursBefore >= 24 ? (0.5m, "huỷ trước giờ nhận xe từ 24 đến dưới 72 giờ, giữ 50% cọc")
            : hoursBefore >= 0 ? (1m, "huỷ trong vòng 24 giờ trước giờ nhận xe, không hoàn cọc")
            : (1m, "đã quá giờ nhận xe, không hoàn cọc");
    }

    private static string Sha256Of(string text) =>
        "SHA-256:" + Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(text))).ToLowerInvariant();

    /// <summary>
    /// Phí trả muộn theo Điều 3 hợp đồng: miễn 60 phút đầu; trễ dưới 5 giờ tính 70.000 đ/giờ; từ 5 giờ tính tròn theo ngày, mỗi ngày bằng giá ngày.
    /// </summary>
    public static (int Hours, decimal Fee) LateFee(Rental rental, DateTime returnedAtUtc, decimal perHour = 70_000m)
    {
        var minutesLate = (returnedAtUtc - rental.EndDate).TotalMinutes;
        if (minutesLate <= 60) return (0, 0);
        var hours = (int)Math.Ceiling(minutesLate / 60.0);
        var daily = rental.DailyRateSnapshot;
        var fee = minutesLate < 300 ? hours * perHour : (int)Math.Ceiling(hours / 24.0) * daily;
        return (hours, fee);
    }

    /// <summary>Danh sách hợp đồng thuê thật (bảng RentalContracts) cho tab Hợp đồng thuê.</summary>
    [HttpGet("contracts")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetRentalContracts()
    {
        var data = await _context.RentalContracts.AsNoTracking()
            .OrderByDescending(c => c.CreatedAt)
            .Select(c => new
            {
                c.Id,
                c.ContractCode,
                Status = c.Status.ToString(),
                c.SignedAt,
                c.ClosedAt,
                c.SignatureSha256,
                HasSnapshot = c.SignedSnapshotJson != null,
                c.CustomerIpAddress,
                c.RentalId,
                BookingCode = c.Rental!.BookingCode,
                RentalStatus = c.Rental.Status.ToString(),
                CustomerName = c.Customer!.FullName,
                LicensePlate = c.Vehicle!.LicensePlate,
                VehicleName = c.Vehicle.Make + " " + c.Vehicle.Model,
                c.Rental.StartDate,
                c.Rental.EndDate,
                c.Rental.TotalAmount,
                c.Rental.DepositAmount
            })
            .ToListAsync();
        return Ok(new { success = true, total = data.Count, data });
    }

    /// <summary>Kiểm tra ảnh chụp lúc ký còn khớp mã SHA-256 đã lưu.</summary>
    [HttpGet("contracts/{contractId}/verify")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> VerifyRentalContract(int contractId)
    {
        var c = await _context.RentalContracts.AsNoTracking().FirstOrDefaultAsync(x => x.Id == contractId);
        if (c == null) return NotFound(new { success = false, message = "Không tìm thấy hợp đồng." });
        if (c.SignedSnapshotJson == null || c.SignatureSha256 == null)
            return Ok(new { success = true, intact = false, message = "Hợp đồng ký trước khi có lưu ảnh chụp lúc ký, không kiểm tra được." });
        var hash = "SHA-256:" + Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(c.SignedSnapshotJson))).ToLowerInvariant();
        var intact = hash == c.SignatureSha256;
        return Ok(new { success = true, intact, message = intact ? "Nội dung hợp đồng khớp với lúc ký." : "Nội dung hợp đồng đã bị sửa sau khi ký." , snapshot = c.SignedSnapshotJson });
    }

    /// <summary>Cọc đang giữ của một đơn = đã nhận − đã hoàn − đã đối trừ.</summary>
    private static decimal HeldDeposit(Rental rental) =>
        rental.Transactions.Where(t => t.TransactionType == TransactionType.DepositPayment).Sum(t => t.Amount)
        - rental.Transactions.Where(t => t.TransactionType == TransactionType.DepositRefund).Sum(t => t.Amount)
        - rental.Transactions.Where(t => t.TransactionType == TransactionType.DepositDeduction).Sum(t => t.Amount);

    /// <summary>Tiền thuê còn phải thu = tổng tiền đơn − các lần thu tiền thuê còn hiệu lực.</summary>
    private static decimal RentOutstanding(Rental rental) =>
        Math.Max(0, rental.TotalAmount - rental.Transactions.Where(t => t.TransactionType == TransactionType.RentalPayment && t.VoidedAt == null).Sum(t => t.Amount));

    /// <summary>Thu phần tiền thuê còn thiếu, khi xe rời cơ sở.</summary>
    private void RecordRentPayment(Rental rental, int? staffId, PaymentMethod method)
    {
        var outstanding = RentOutstanding(rental);
        if (outstanding <= 0)
        {
            return;
        }

        var tx = new FinancialTransaction
        {
            TransactionCode = $"TX-RENT-{DateTime.UtcNow:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..8].ToUpper()}",
            RentalId = rental.Id,
            TransactionType = TransactionType.RentalPayment,
            Amount = outstanding,
            PaymentMethod = method,
            ReferenceCode = $"THUE {rental.BookingCode}",
            Notes = $"Thu tiền thuê {rental.RentalDays} ngày và phí dịch vụ khi bàn giao xe.",
            RecordedByStaffId = staffId,
            TransactionTime = DateTime.UtcNow
        };
        rental.RentReportedAt = null;
        rental.Transactions.Add(tx);
        _context.FinancialTransactions.Add(tx);
    }

    /// <summary>
    /// Quyết toán cọc theo phiếu phạt đã lưu trên đơn: đối trừ (thu nhập), hoàn phần còn lại, thu thêm phần phạt vượt cọc.
    /// deductionOnly: chỉ ghi phần đối trừ trên cọc đang giữ (khách đồng ý phiếu); hoàn và thu thêm chờ nhân viên xác nhận.
    /// Mỗi loại giao dịch chỉ ghi một lần.
    /// </summary>
    private void RecordSettlementTransactions(Rental rental, int? staffId, PaymentMethod refundMethod, string? notes, bool deductionOnly = false)
    {
        var now = DateTime.UtcNow;
        string Code(string kind) => $"TX-{kind}-{now:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..8].ToUpper()}";
        void Add(FinancialTransaction tx) { rental.Transactions.Add(tx); _context.FinancialTransactions.Add(tx); }
        bool Has(TransactionType t) => rental.Transactions.Any(x => x.TransactionType == t);

        if (rental.DepositDeductedAmount > 0 && !Has(TransactionType.DepositDeduction))
        {
            Add(new FinancialTransaction
            {
                TransactionCode = Code("DED"),
                RentalId = rental.Id,
                TransactionType = TransactionType.DepositDeduction,
                Amount = rental.DepositDeductedAmount,
                PaymentMethod = refundMethod,
                Notes = $"Đối trừ cọc vào phiếu phạt trả xe ({rental.TotalPenaltyAmount:N0} đ).",
                RecordedByStaffId = staffId,
                TransactionTime = now
            });
        }

        if (deductionOnly)
        {
            rental.IsDepositRefunded = rental.DepositRefundAmount <= 0;
            return;
        }

        if (rental.DepositRefundAmount > 0 && !Has(TransactionType.DepositRefund))
        {
            Add(new FinancialTransaction
            {
                TransactionCode = Code("REF"),
                RentalId = rental.Id,
                TransactionType = TransactionType.DepositRefund,
                Amount = rental.DepositRefundAmount,
                PaymentMethod = refundMethod,
                Notes = notes ?? $"Hoàn cọc sau đối trừ. Thực hoàn: {rental.DepositRefundAmount:N0} đ.",
                RecordedByStaffId = staffId,
                TransactionTime = now
            });
        }

        var mustPay = rental.TotalPenaltyAmount - rental.DepositDeductedAmount;
        if (mustPay > 0 && !Has(TransactionType.ExtraFeePayment))
        {
            Add(new FinancialTransaction
            {
                TransactionCode = Code("PEN"),
                RentalId = rental.Id,
                TransactionType = TransactionType.ExtraFeePayment,
                Amount = mustPay,
                PaymentMethod = refundMethod,
                Notes = $"Thu bổ sung phần phạt vượt cọc: {mustPay:N0} đ.",
                RecordedByStaffId = staffId,
                TransactionTime = now
            });
        }

        rental.IsDepositRefunded = true;
    }

    public class ReportRentDto
    {
        public bool Cash { get; set; }
    }

    /// <summary>Khách báo đã trả tiền thuê: báo nhân viên xác nhận, không tạo giao dịch và chưa mở bước nhận xe</summary>
    [HttpPost("{id}/rent-report")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> ReportRent(int id, [FromBody] ReportRentDto dto)
    {
        var rental = await _context.Rentals.Include(r => r.Transactions).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null || rental.CustomerId != CurrentUserIdOrZero()) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        var due = RentOutstanding(rental);
        if (rental.Status is not (RentalStatus.Deposited or RentalStatus.InProgress) || due <= 0)
            return BadRequest(new { success = false, message = "Đơn này không có tiền thuê đang chờ trả." });
        if (rental.RentReportedAt == null)
        {
            rental.RentReportedAt = DateTime.UtcNow;
            rental.RentReportedCash = dto.Cash;
            Audit("REPORT_RENT", rental, new { Amount = due, dto.Cash });
            await Notifier.AddStaffAsync(_context, rental, "RENT_REPORTED", "Khách báo đã trả tiền thuê",
                $"Khách báo đã trả {due:N0} đ tiền thuê bằng {(dto.Cash ? "tiền mặt" : "chuyển khoản")}. Kiểm tra rồi xác nhận đã nhận hoặc báo khách là chưa nhận được.");
            await _context.SaveChangesAsync();
        }
        return Ok(new { success = true, message = "Đã báo cơ sở. Nhân viên xác nhận xong bạn đi tiếp được ngay." });
    }

    /// <summary>Nhân viên chưa nhận được tiền thuê khách báo: gỡ báo, cho khách biết lý do để báo lại</summary>
    [HttpPost("{id}/reject-rent-report")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> RejectRentReport(int id, [FromBody] RejectDepositReportDto dto)
    {
        var reason = dto.Reason?.Trim();
        if (reason == null || reason.Length < 10 || reason.Length > 300)
            return BadRequest(new { success = false, message = "Ghi lý do (10 đến 300 ký tự)." });
        var rental = await _context.Rentals.Include(r => r.Transactions).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.RentReportedAt == null) return BadRequest(new { success = false, message = "Đơn này không có báo trả tiền thuê đang chờ." });
        Audit("REJECT_RENT_REPORT", rental, new { rental.RentReportedAt, rental.RentReportedCash, Reason = reason });
        rental.RentReportedAt = null;
        Notifier.Add(_context, rental, "RENT_REPORT_REJECTED", "Cơ sở chưa nhận được tiền thuê",
            $"Cơ sở chưa nhận được {RentOutstanding(rental):N0} đ tiền thuê: {reason} Kiểm tra lại rồi báo lại trong chuyến xe.");
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã báo khách là chưa nhận được tiền thuê." });
    }

    /// <summary>
    /// Nhân viên xác nhận một khoản tiền đã đi thật: đã thu tiền thuê, đã chuyển hoàn cọc, đã thu phần phạt vượt cọc.
    /// Đây là chỗ duy nhất (cùng thao tác giao/nhận xe tại quầy) ghi các giao dịch có tiền đi lại.
    /// </summary>
    [HttpPost("{id}/record-money")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> RecordMoney(int id, [FromBody] RecordMoneyRequest request)
    {
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var staffId);
        var rental = await _context.Rentals.Include(r => r.Transactions).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });

        var reference = request.Reference?.Trim();
        if (request.PaymentMethod == PaymentMethod.BankTransferManual && string.IsNullOrWhiteSpace(reference))
        {
            return BadRequest(new { success = false, message = "Chuyển khoản cần mã giao dịch trên sao kê để lưu chứng từ." });
        }
        if (request.PaymentMethod == PaymentMethod.Cash && await CashDayClosedAsync(CurrentUserIdOrZero(), DateTime.UtcNow))
        {
            return BadRequest(new { success = false, message = CashClosedMessage });
        }
        if (reference?.Length > 100)
        {
            return BadRequest(new { success = false, message = "Mã giao dịch tối đa 100 ký tự." });
        }
        bool Has(TransactionType t) => rental.Transactions.Any(x => x.TransactionType == t);
        var now = DateTime.UtcNow;

        TransactionType type;
        decimal amount;
        string note;
        switch (request.Kind)
        {
            case "Rent":
                if (rental.Status is not (RentalStatus.Deposited or RentalStatus.InProgress or RentalStatus.Completed))
                    return BadRequest(new { success = false, message = "Chỉ thu tiền thuê cho đơn đã đặt cọc trở đi." });
                if (RentOutstanding(rental) <= 0)
                    return BadRequest(new { success = false, message = "Đơn này đã thu đủ tiền thuê." });
                type = TransactionType.RentalPayment; amount = RentOutstanding(rental);
                note = Has(TransactionType.RentalPayment)
                    ? $"Nhân viên xác nhận đã thu bổ sung {amount:N0} đ tiền thuê (gia hạn hoặc thu thiếu)."
                    : $"Nhân viên xác nhận đã nhận tiền thuê {rental.RentalDays} ngày và phí dịch vụ.";
                break;
            case "Refund":
                if (rental.Status is not (RentalStatus.Completed or RentalStatus.Cancelled))
                    return BadRequest(new { success = false, message = "Chỉ hoàn cọc cho đơn đã hoàn tất hoặc đã huỷ." });
                if (rental.DepositRefundAmount <= 0 || Has(TransactionType.DepositRefund))
                    return BadRequest(new { success = false, message = "Đơn này không còn khoản cọc chờ hoàn." });
                if (rental.DepositRefundAmount > HeldDeposit(rental))
                    return BadRequest(new { success = false, message = "Số hoàn lớn hơn số cọc cơ sở đang giữ, kiểm tra lại giao dịch cọc." });
                type = TransactionType.DepositRefund; amount = rental.DepositRefundAmount;
                note = "Nhân viên xác nhận đã chuyển hoàn cọc cho khách.";
                break;
            case "Extra":
                var mustPay = rental.TotalPenaltyAmount - rental.DepositDeductedAmount;
                if (rental.Status != RentalStatus.Completed || mustPay <= 0 || Has(TransactionType.ExtraFeePayment))
                    return BadRequest(new { success = false, message = "Đơn này không có khoản phạt vượt cọc chờ thu." });
                type = TransactionType.ExtraFeePayment; amount = mustPay;
                note = "Nhân viên xác nhận đã thu phần phạt vượt cọc.";
                break;
            default:
                return BadRequest(new { success = false, message = "Loại khoản tiền không hợp lệ." });
        }
        if (amount <= 0) return BadRequest(new { success = false, message = "Khoản tiền bằng 0, không cần ghi nhận." });

        var tx = new FinancialTransaction
        {
            TransactionCode = $"TX-{request.Kind.ToUpperInvariant()}-{now:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..8].ToUpper()}",
            RentalId = rental.Id,
            TransactionType = type,
            Amount = amount,
            PaymentMethod = request.PaymentMethod,
            ReferenceCode = string.IsNullOrWhiteSpace(reference) ? "TIEN MAT" : reference,
            Notes = note,
            RecordedByStaffId = staffId > 0 ? staffId : null,
            TransactionTime = now
        };
        _context.FinancialTransactions.Add(tx);
        // Ghi lại đơn để đối chiếu dấu phiên bản: hai người cùng bấm thu một khoản thì người sau bị từ chối, không ghi sổ hai lần
        _context.Entry(rental).Property(r => r.CreatedAt).IsModified = true;
        if (type == TransactionType.DepositRefund) rental.IsDepositRefunded = true;
        if (type == TransactionType.RentalPayment)
        {
            rental.RentReportedAt = null;
            Notifier.Add(_context, rental, "RENT_RECEIVED", "Đã nhận tiền thuê", $"Cơ sở đã nhận {tx.Amount:N0} đ tiền thuê.{(rental.Status == RentalStatus.Deposited ? " Kiểm tra xe rồi xác nhận nhận xe trong chuyến của bạn." : "")}");
        }
        if (type == TransactionType.DepositRefund)
            Notifier.Add(_context, rental, "DEPOSIT_REFUNDED", "Cơ sở đã hoàn cọc", $"Cơ sở đã chuyển trả {tx.Amount:N0} đ tiền cọc, mã giao dịch {tx.ReferenceCode}. Kiểm tra tài khoản của bạn; chưa thấy tiền thì liên hệ cơ sở.");
        Audit("RECORD_MONEY_" + request.Kind.ToUpperInvariant(), rental, new { tx.Amount, tx.TransactionCode, tx.ReferenceCode, Method = tx.PaymentMethod.ToString() });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã ghi nhận {amount:N0} đ.", transactionCode = tx.TransactionCode });
    }

    /// <summary>
    /// Huỷ một giao dịch thu ghi sai (Admin). Dòng vẫn nằm trong sổ, có lý do, không còn tính vào số dư hay doanh thu.
    /// Sau khi huỷ, ghi lại đúng bằng các nút thu tiền thông thường.
    /// </summary>
    [HttpPost("{id}/transactions/{txId}/void")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> VoidTransaction(int id, int txId, [FromBody] VoidTransactionRequest request)
    {
        var rental = await _context.Rentals.Include(r => r.Transactions).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        var tx = rental.Transactions.FirstOrDefault(t => t.Id == txId);
        if (tx == null) return NotFound(new { success = false, message = "Không tìm thấy giao dịch còn hiệu lực của đơn này." });
        var reason = request.Reason?.Trim();
        if (reason == null || reason.Length < 10 || reason.Length > 500)
            return BadRequest(new { success = false, message = "Nhập lý do huỷ (10 đến 500 ký tự)." });
        if (tx.TransactionTime < DateTime.UtcNow.AddDays(-90))
            return BadRequest(new { success = false, message = "Giao dịch quá 90 ngày đã vào báo cáo các kỳ trước, không huỷ được. Ghi khoản điều chỉnh ở kỳ hiện tại." });
        if (rental.IsSettledWithPartner && tx.TransactionType == TransactionType.RentalPayment)
            return BadRequest(new { success = false, message = "Tiền thuê của đơn này đã vào bảng đối soát chủ xe, không huỷ được. Xử lý bằng điều chỉnh kỳ sau." });

        if (tx.PaymentMethod == PaymentMethod.Cash && tx.RecordedByStaffId != null && await CashDayClosedAsync(tx.RecordedByStaffId.Value, tx.TransactionTime))
            return BadRequest(new { success = false, message = "Ngày của khoản tiền mặt này đã chốt quỹ. Mở lại bản chốt quỹ của nhân viên đó trước, huỷ giao dịch, rồi để nhân viên chốt lại." });

        var others = rental.Transactions.Where(t => t.Id != tx.Id).ToList();
        switch (tx.TransactionType)
        {
            case TransactionType.DepositPayment:
                // Cọc là gốc của các bước sau: chỉ huỷ khi đơn mới ở bước đã cọc và chưa có giao dịch nào khác
                if (rental.Status != RentalStatus.Deposited || others.Count > 0)
                    return BadRequest(new { success = false, message = "Chỉ huỷ được tiền cọc khi đơn đang ở bước đã cọc, chưa giao xe và chưa có khoản thu nào khác." });
                rental.Status = RentalStatus.Confirmed;
                rental.DepositedAt = null;
                rental.DepositDueAt = await NewDepositDueAsync(rental);
                break;
            case TransactionType.DepositDeduction:
                return BadRequest(new { success = false, message = "Khoản đối trừ cọc đi theo phiếu nghiệm thu đã khách ký, không huỷ riêng được." });
            case TransactionType.DepositRefund:
                rental.IsDepositRefunded = false;
                break;
            case TransactionType.RentalPayment:
                // Sau khi huỷ, đơn hiện còn thiếu đúng số tiền này để thu lại
                break;
        }

        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var adminId);
        tx.VoidedAt = DateTime.UtcNow;
        tx.VoidedByUserId = adminId;
        tx.VoidReason = reason;
        Audit("VOID_TRANSACTION", rental, new { tx.Id, tx.TransactionCode, Type = tx.TransactionType.ToString(), tx.Amount, tx.ReferenceCode, Reason = reason });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã huỷ giao dịch {tx.TransactionCode} ({tx.Amount:N0} đ). Ghi lại khoản đúng nếu cần." });
    }

    /// <summary>
    /// Gia hạn đơn đang thuê: dời giờ trả, tính thêm tiền thuê theo đơn giá đã chốt và phụ phí theo ngày.
    /// Tiền thêm được thu bằng nút "Đã nhận tiền thuê" (thu phần còn thiếu).
    /// </summary>
    [HttpPost("{id}/extend")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> ExtendRental(int id, [FromBody] ExtendRentalRequest request)
    {
        var rental = await _context.Rentals.Include(r => r.Transactions).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.Status is not (RentalStatus.Deposited or RentalStatus.InProgress))
            return BadRequest(new { success = false, message = "Chỉ gia hạn đơn đã cọc hoặc đang thuê." });
        if (await _context.VehicleHandoverRecords.AnyAsync(h => h.RentalId == id && h.HandoverType == HandoverType.Return))
            return BadRequest(new { success = false, message = "Xe đã có biên bản nhận về, không gia hạn được." });
        var reason = request.Reason?.Trim();
        if (reason == null || reason.Length < 5 || reason.Length > 500)
            return BadRequest(new { success = false, message = "Nhập lý do gia hạn (5 đến 500 ký tự), ví dụ khách gọi xin thêm ngày." });
        var channel = request.Channel?.Trim();
        if (channel == null || !ContactChannels.Contains(channel))
            return BadRequest(new { success = false, message = "Chọn kênh khách xin gia hạn: " + string.Join(", ", ContactChannels) + "." });
        var newEnd = request.NewEndDate.Kind == DateTimeKind.Local ? request.NewEndDate.ToUniversalTime() : request.NewEndDate;
        if (newEnd <= rental.EndDate)
            return BadRequest(new { success = false, message = "Giờ trả mới phải sau giờ trả hiện tại." });
        if (newEnd > rental.EndDate.AddDays(30))
            return BadRequest(new { success = false, message = "Mỗi lần gia hạn tối đa 30 ngày." });
        if (newEnd < DateTime.UtcNow)
            return BadRequest(new { success = false, message = "Giờ trả mới đã qua. Đơn trễ hạn thì tính phí trễ giờ khi nhận xe." });

        var (conflict, why) = await _conflictValidator.CheckConflictAsync(rental.VehicleId, rental.EndDate, newEnd, excludeRentalId: rental.Id, forRental: false, extension: true);
        if (conflict) return Conflict(new { success = false, message = why ?? "Xe đã có lịch khác trong thời gian gia hạn." });
        var docProblem = await _conflictValidator.DocumentProblemAsync(rental.VehicleId, newEnd);
        if (docProblem != null) return BadRequest(new { success = false, message = docProblem });
        if (rental.IsPartnerVehicle && rental.PartnerContractId != null)
        {
            var contract = await _context.PartnerContracts.AsNoTracking().FirstOrDefaultAsync(c => c.Id == rental.PartnerContractId);
            if (contract != null && newEnd > contract.EndDate.AddDays(1))
                return BadRequest(new { success = false, message = $"Hợp đồng ký gửi của xe hết hạn {contract.EndDate.AddHours(7):dd/MM/yyyy}, không gia hạn quá ngày này." });
        }

        var newDays = Math.Max(1, (int)Math.Ceiling((newEnd - rental.StartDate).TotalHours / 24.0));
        var addedDays = newDays - rental.RentalDays;
        var addedBase = Math.Max(0, addedDays) * rental.DailyRateSnapshot;
        var addedInsurance = rental.AddOnPassengerInsurance ? RentalRules.PassengerInsurancePerDay * Math.Max(0, addedDays) : 0m;
        var addedSeat = rental.AddOnChildSeat ? RentalRules.ChildSeatPerDay * Math.Max(0, addedDays) : 0m;
        var before = new { rental.EndDate, rental.RentalDays, rental.BaseRentalFee, rental.TotalAmount, rental.PartnerShareAmount };

        rental.EndDate = newEnd;
        rental.RentalDays = Math.Max(rental.RentalDays, newDays);
        rental.BaseRentalFee += addedBase;
        rental.InsuranceFee += addedInsurance;
        rental.ExtraServiceFee += addedSeat;
        rental.TotalAmount += addedBase + addedInsurance + addedSeat;
        if (rental.IsPartnerVehicle && rental.PartnerCommissionRateSnapshot.HasValue)
        {
            rental.PartnerShareAmount = Math.Round(rental.BaseRentalFee * (rental.PartnerCommissionRateSnapshot.Value / 100m), 2);
            rental.CompanyShareAmount = rental.BaseRentalFee - rental.PartnerShareAmount;
        }
        else rental.CompanyShareAmount = rental.BaseRentalFee;
        rental.StaffNotes = ((rental.StaffNotes ?? "") + $"\nGia hạn đến {newEnd.AddHours(7):HH:mm dd/MM/yyyy}: {reason}").Trim();
        if (rental.StaffNotes.Length > 1000) rental.StaffNotes = rental.StaffNotes[^1000..];

        var oldEnd = before.EndDate;
        _context.RentalFollowUps.Add(new RentalFollowUp
        {
            RentalId = rental.Id,
            Kind = FollowUpKind.Extension,
            Channel = channel,
            Note = reason,
            OldEndDate = oldEnd,
            NewEndDate = newEnd,
            Amount = addedBase + addedInsurance + addedSeat,
            CreatedByUserId = CurrentUserIdOrZero()
        });
        var pendingRequests = await _context.RentalFollowUps.Where(f => f.RentalId == rental.Id && f.Kind == FollowUpKind.ExtensionRequest && f.HandledAt == null).ToListAsync();
        foreach (var p in pendingRequests) p.HandledAt = DateTime.UtcNow;
        Notifier.Add(_context, rental, "RENTAL_EXTENDED", "Đơn thuê đã được gia hạn",
            $"Giờ trả xe mới: {Notifier.Vn(newEnd)} (trước đây {Notifier.Vn(oldEnd)}). Tiền thuê thêm {addedBase + addedInsurance + addedSeat:N0} đ, phụ lục gia hạn có trong hợp đồng.");
        Audit("EXTEND_RENTAL", rental, new { Before = before, Channel = channel, rental.EndDate, rental.RentalDays, AddedDays = addedDays, Added = addedBase + addedInsurance + addedSeat, rental.TotalAmount, Reason = reason });
        await _context.SaveChangesAsync();
        var due = RentOutstanding(rental);
        return Ok(new
        {
            success = true,
            message = addedDays > 0
                ? $"Đã gia hạn đến {newEnd.AddHours(7):HH:mm dd/MM/yyyy}, thêm {addedDays} ngày, {addedBase + addedInsurance + addedSeat:N0} đ. Còn phải thu {due:N0} đ."
                : $"Đã dời giờ trả đến {newEnd.AddHours(7):HH:mm dd/MM/yyyy}, vẫn trong số ngày đã tính tiền.",
            rentOutstanding = due
        });
    }

    private static readonly string[] ContactChannels = { "Điện thoại", "Zalo", "Tin nhắn", "Trực tiếp", "Email", "Trang web" };
    private static readonly string[] ContactOutcomes = { "Reached", "NoAnswer", "Refused", "Promised" };

    private static bool Returned(Rental r) => r.HandoverRecords.Any(h => h.HandoverType == HandoverType.Return);

    /// <summary>Nhật ký xử lý đơn: liên hệ khách, báo quản trị, quyết định thu hồi, gia hạn, khiếu nại</summary>
    [HttpGet("{id}/follow-ups")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetFollowUps(int id)
    {
        var rows = await _context.RentalFollowUps.AsNoTracking()
            .Where(f => f.RentalId == id)
            .OrderByDescending(f => f.CreatedAt)
            .Select(f => new
            {
                f.Id,
                Kind = f.Kind.ToString(),
                f.Channel,
                f.Outcome,
                f.Note,
                f.PromisedAt,
                f.OldEndDate,
                f.NewEndDate,
                f.Amount,
                f.HandledAt,
                f.CreatedAt,
                CreatedBy = f.CreatedBy != null ? f.CreatedBy.FullName : "Hệ thống"
            })
            .ToListAsync();
        return Ok(new { success = true, data = rows });
    }

    /// <summary>
    /// Ghi một bước xử lý đơn bất thường.
    /// Contact: mỗi lần liên hệ khách (kênh, kết quả, hẹn lúc nào).
    /// Escalation: xe quá hạn quá mốc chính sách, đã liên hệ mà chưa về: báo quản trị viên.
    /// Recovery: quản trị viên ghi quyết định thu hồi xe, báo cơ quan chức năng...
    /// </summary>
    [HttpPost("{id}/follow-ups")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> AddFollowUp(int id, [FromBody] FollowUpRequest request)
    {
        var rental = await _context.Rentals.Include(r => r.HandoverRecords).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        var note = request.Note?.Trim();
        if (note == null || note.Length is < 10 or > 1000)
            return BadRequest(new { success = false, message = "Ghi nội dung (10 đến 1.000 ký tự): đã nói gì với khách, khách trả lời ra sao." });
        var me = CurrentUserIdOrZero();
        var policy = await FacilityPolicy.LoadAsync(_context);
        var now = DateTime.UtcNow;
        var overdueOut = rental.Status == RentalStatus.InProgress && !Returned(rental) && rental.EndDate < now;
        var followUp = new RentalFollowUp { RentalId = id, Kind = request.Kind, Note = note, CreatedByUserId = me };

        switch (request.Kind)
        {
            case FollowUpKind.Contact:
                if (rental.Status is not (RentalStatus.Confirmed or RentalStatus.Deposited or RentalStatus.InProgress or RentalStatus.Completed or RentalStatus.Cancelled))
                    return BadRequest(new { success = false, message = "Đơn này không cần ghi liên hệ." });
                var channel = request.Channel?.Trim();
                if (channel == null || !ContactChannels.Contains(channel))
                    return BadRequest(new { success = false, message = "Chọn kênh liên hệ: " + string.Join(", ", ContactChannels) + "." });
                if (request.Outcome == null || !ContactOutcomes.Contains(request.Outcome))
                    return BadRequest(new { success = false, message = "Chọn kết quả: liên lạc được, không nghe máy, khách từ chối, hoặc khách hẹn." });
                if (request.Outcome == "Promised")
                {
                    if (request.PromisedAt == null || request.PromisedAt <= now || request.PromisedAt > now.AddDays(14))
                        return BadRequest(new { success = false, message = "Khách hẹn thì ghi giờ hẹn, trong vòng 14 ngày tới." });
                    followUp.PromisedAt = request.PromisedAt.Value.Kind == DateTimeKind.Local ? request.PromisedAt.Value.ToUniversalTime() : request.PromisedAt;
                }
                followUp.Channel = channel;
                followUp.Outcome = request.Outcome;
                break;

            case FollowUpKind.Escalation:
                if (!overdueOut)
                    return BadRequest(new { success = false, message = "Chỉ báo quản trị khi xe đang quá hạn và chưa về bãi." });
                if (rental.OverdueEscalatedAt != null)
                    return BadRequest(new { success = false, message = "Đơn này đã báo quản trị viên. Tiếp tục ghi các lần liên hệ khách." });
                if (now < rental.EndDate.AddHours(policy.OverdueEscalationHours))
                    return BadRequest(new { success = false, message = $"Xe mới quá hạn dưới {policy.OverdueEscalationHours} giờ. Liên hệ khách trước; đến {rental.EndDate.AddHours(policy.OverdueEscalationHours + 7):HH:mm dd/MM} chưa về thì báo." });
                if (!await _context.RentalFollowUps.AnyAsync(f => f.RentalId == id && f.Kind == FollowUpKind.Contact && f.CreatedAt >= rental.EndDate))
                    return BadRequest(new { success = false, message = "Ghi ít nhất một lần liên hệ khách sau giờ hẹn trả trước khi báo quản trị viên." });
                rental.OverdueEscalatedAt = now;
                break;

            case FollowUpKind.Recovery:
                if (!User.IsInRole("Admin"))
                    return StatusCode(403, new { success = false, message = "Quyết định thu hồi xe hoặc báo cơ quan chức năng do quản trị viên ghi." });
                if (rental.OverdueEscalatedAt == null)
                    return BadRequest(new { success = false, message = "Đơn chưa được báo là xe quá hạn nghiêm trọng." });
                if (note.Length < 20)
                    return BadRequest(new { success = false, message = "Ghi rõ quyết định (ít nhất 20 ký tự): thu hồi xe ở đâu, ai đi, đã báo cơ quan nào." });
                break;

            default:
                return BadRequest(new { success = false, message = "Loại ghi chép này do hệ thống tạo." });
        }

        _context.RentalFollowUps.Add(followUp);
        if (request.Kind != FollowUpKind.Contact)
            Audit(request.Kind == FollowUpKind.Escalation ? "ESCALATE_OVERDUE" : "RECOVERY_DECISION", rental, new { Note = note });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = request.Kind switch
        {
            FollowUpKind.Escalation => "Đã báo quản trị viên. Đơn hiện ở mục việc khẩn của quản trị.",
            FollowUpKind.Recovery => "Đã ghi quyết định xử lý.",
            _ => "Đã ghi lần liên hệ khách."
        } });
    }

    /// <summary>Khách xin gia hạn từ trang của mình; nhân viên gia hạn (tính tiền) hoặc từ chối</summary>
    [HttpPost("{id}/extension-request")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> RequestExtension(int id, [FromBody] ExtensionRequestDto request)
    {
        var me = CurrentUserIdOrZero();
        var rental = await _context.Rentals.Include(r => r.HandoverRecords).FirstOrDefaultAsync(r => r.Id == id && r.CustomerId == me);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.Status is not (RentalStatus.Deposited or RentalStatus.InProgress) || Returned(rental))
            return BadRequest(new { success = false, message = "Chỉ xin gia hạn khi đơn đã cọc hoặc đang thuê và xe chưa trả." });
        var newEnd = request.NewEndDate.Kind == DateTimeKind.Local ? request.NewEndDate.ToUniversalTime() : request.NewEndDate;
        if (newEnd <= rental.EndDate || newEnd > rental.EndDate.AddDays(30))
            return BadRequest(new { success = false, message = "Giờ trả mới phải sau giờ trả hiện tại, tối đa thêm 30 ngày." });
        if (await _context.RentalFollowUps.AnyAsync(f => f.RentalId == id && f.Kind == FollowUpKind.ExtensionRequest && f.HandledAt == null))
            return BadRequest(new { success = false, message = "Bạn đã gửi một yêu cầu gia hạn, cơ sở đang xử lý." });
        var (conflict, _) = await _conflictValidator.CheckConflictAsync(rental.VehicleId, rental.EndDate, newEnd, excludeRentalId: rental.Id, forRental: false, extension: true);
        if (conflict)
            return BadRequest(new { success = false, message = "Xe đã có lịch khác trong thời gian bạn muốn gia hạn. Liên hệ cơ sở để được tư vấn." });
        var note = request.Note?.Trim();
        if (note?.Length > 500) return BadRequest(new { success = false, message = "Ghi chú tối đa 500 ký tự." });
        _context.RentalFollowUps.Add(new RentalFollowUp
        {
            RentalId = id,
            Kind = FollowUpKind.ExtensionRequest,
            Channel = "Trang web",
            Note = string.IsNullOrWhiteSpace(note) ? "Khách xin gia hạn trên trang web." : note,
            OldEndDate = rental.EndDate,
            NewEndDate = newEnd,
            CreatedByUserId = me
        });
        Audit("REQUEST_EXTENSION", rental, new { NewEndDate = newEnd, Note = note });
        await Notifier.AddStaffAsync(_context, rental, "EXTENSION_REQUEST", "Khách xin gia hạn",
            $"Xin trả xe lúc {Notifier.Vn(newEnd)} thay vì {Notifier.Vn(rental.EndDate)}. Kiểm tra lịch xe rồi gia hạn hoặc từ chối có lý do.");
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã gửi yêu cầu gia hạn. Nhân viên sẽ báo số tiền thêm và xác nhận với bạn." });
    }

    /// <summary>Từ chối yêu cầu gia hạn của khách, có lý do</summary>
    [HttpPost("{id}/extension-request/decline")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> DeclineExtension(int id, [FromBody] FollowUpRequest request)
    {
        var pending = await _context.RentalFollowUps.Where(f => f.RentalId == id && f.Kind == FollowUpKind.ExtensionRequest && f.HandledAt == null).ToListAsync();
        if (pending.Count == 0) return BadRequest(new { success = false, message = "Không có yêu cầu gia hạn đang chờ." });
        var note = request.Note?.Trim();
        if (note == null || note.Length is < 10 or > 500)
            return BadRequest(new { success = false, message = "Ghi lý do từ chối để báo khách (10 đến 500 ký tự)." });
        var rental = await _context.Rentals.FirstAsync(r => r.Id == id);
        foreach (var p in pending) p.HandledAt = DateTime.UtcNow;
        _context.RentalFollowUps.Add(new RentalFollowUp { RentalId = id, Kind = FollowUpKind.Contact, Channel = "Trang web", Outcome = "Reached", Note = "Từ chối gia hạn: " + note, CreatedByUserId = CurrentUserIdOrZero() });
        Notifier.Add(_context, rental, "EXTENSION_DECLINED", "Yêu cầu gia hạn không được chấp nhận",
            $"Cơ sở không gia hạn được. Lý do: {note}. Vui lòng trả xe đúng hạn {Notifier.Vn(rental.EndDate)}.");
        Audit("DECLINE_EXTENSION", rental, new { Reason = note });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã từ chối yêu cầu gia hạn." });
    }

    /// <summary>Nhận xử lý đơn: nhân viên nhận đơn chưa ai phụ trách hoặc trả lại đơn của mình; quản trị viên giao cho bất kỳ ai</summary>
    [HttpPost("{id}/assign")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> AssignRental(int id, [FromBody] AssignRentalRequest request)
    {
        var rental = await _context.Rentals.FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.Status is RentalStatus.Completed or RentalStatus.Cancelled or RentalStatus.Rejected)
            return BadRequest(new { success = false, message = "Đơn đã đóng, không cần phân công." });
        var me = CurrentUserIdOrZero();
        var isAdmin = User.IsInRole("Admin");
        if (!isAdmin)
        {
            var take = request.StaffId == me;
            var release = request.StaffId == null && rental.AssignedStaffId == me;
            if (!(take && (rental.AssignedStaffId == null || rental.AssignedStaffId == me)) && !release)
                return StatusCode(403, new { success = false, message = rental.AssignedStaffId != null && rental.AssignedStaffId != me
                    ? "Đơn đã có người phụ trách. Nhờ quản trị viên chuyển nếu cần." : "Nhân viên chỉ nhận đơn cho mình hoặc trả lại đơn mình đang giữ." });
        }
        if (request.StaffId != null && !await _context.Users.AnyAsync(u => u.Id == request.StaffId && u.IsActive && (u.Role == UserRole.Staff || u.Role == UserRole.Admin)))
            return BadRequest(new { success = false, message = "Người được giao phải là nhân viên đang hoạt động." });
        var before = rental.AssignedStaffId;
        rental.AssignedStaffId = request.StaffId;
        Audit("ASSIGN_RENTAL", rental, new { From = before, To = request.StaffId });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = request.StaffId == null ? "Đã bỏ người phụ trách." : "Đã giao người phụ trách đơn." });
    }

    private const string CashClosedMessage = "Bạn đã chốt quỹ tiền mặt hôm nay. Ghi khoản này bằng chuyển khoản, hoặc nhờ quản trị viên mở lại bản chốt.";

    private static DateTime VnDay(DateTime utc) => utc.AddHours(7).Date;

    private async Task<bool> CashDayClosedAsync(int staffId, DateTime utc)
    {
        var day = VnDay(utc);
        return await _context.CashShiftClosings.AnyAsync(c => c.StaffId == staffId && c.BusinessDate == day && c.Status != CashClosingStatus.Reopened);
    }

    /// <summary>Tiền mặt theo sổ của một nhân viên trong một ngày: thu vào trừ hoàn cọc tiền mặt</summary>
    private async Task<(decimal Expected, int Count)> ExpectedCashAsync(int staffId, DateTime dayVn)
    {
        var fromUtc = dayVn.AddHours(-7);
        var toUtc = fromUtc.AddDays(1);
        var rows = await _context.FinancialTransactions.AsNoTracking()
            .Where(t => t.RecordedByStaffId == staffId && t.PaymentMethod == PaymentMethod.Cash
                        && t.TransactionTime >= fromUtc && t.TransactionTime < toUtc
                        && t.TransactionType != TransactionType.DepositDeduction)
            .Select(t => new { t.TransactionType, t.Amount })
            .ToListAsync();
        return (rows.Sum(t => t.TransactionType == TransactionType.DepositRefund ? -t.Amount : t.Amount), rows.Count);
    }

    /// <summary>Bản chốt quỹ: quản trị viên xem tất cả, nhân viên xem của mình; kèm các ngày có tiền mặt chưa chốt</summary>
    [HttpGet("cash-closings")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetCashClosings([FromQuery] int days = 30)
    {
        days = Math.Clamp(days, 1, 120);
        var me = CurrentUserIdOrZero();
        var isAdmin = User.IsInRole("Admin");
        var since = VnDay(DateTime.UtcNow).AddDays(-days);
        var q = _context.CashShiftClosings.AsNoTracking().Where(c => c.BusinessDate >= since);
        if (!isAdmin) q = q.Where(c => c.StaffId == me);
        var list = await q.OrderByDescending(c => c.BusinessDate).ThenByDescending(c => c.SubmittedAt)
            .Select(c => new
            {
                c.Id, c.StaffId, StaffName = c.Staff != null ? c.Staff.FullName : "",
                c.BusinessDate, c.ExpectedCash, c.CountedCash, c.Difference, c.TransactionCount, c.Note,
                Status = c.Status.ToString(), c.SubmittedAt, c.ReviewedAt, c.ReviewNote,
                ReviewedBy = c.ReviewedBy != null ? c.ReviewedBy.FullName : null
            }).ToListAsync();

        // Ngày đã qua có giao dịch tiền mặt mà chưa có bản chốt còn hiệu lực
        var fromUtc = since.AddHours(-7);
        var todayVn = VnDay(DateTime.UtcNow);
        var cashTx = _context.FinancialTransactions.AsNoTracking()
            .Where(t => t.PaymentMethod == PaymentMethod.Cash && t.RecordedByStaffId != null && t.TransactionTime >= fromUtc && t.TransactionType != TransactionType.DepositDeduction);
        if (!isAdmin) cashTx = cashTx.Where(t => t.RecordedByStaffId == me);
        var txDays = (await cashTx.Select(t => new { StaffId = t.RecordedByStaffId!.Value, t.TransactionTime }).ToListAsync())
            .Select(t => new { t.StaffId, Day = VnDay(t.TransactionTime) })
            .Where(t => t.Day < todayVn)
            .Distinct().ToList();
        var closed = list.Where(c => c.Status != nameof(CashClosingStatus.Reopened)).Select(c => (c.StaffId, c.BusinessDate.Date)).ToHashSet();
        var names = await _context.Users.AsNoTracking().Where(u => u.Role != UserRole.Customer).ToDictionaryAsync(u => u.Id, u => u.FullName);
        var unclosed = txDays.Where(t => !closed.Contains((t.StaffId, t.Day)))
            .OrderBy(t => t.Day)
            .Select(t => new { t.StaffId, StaffName = names.GetValueOrDefault(t.StaffId) ?? "", BusinessDate = t.Day.ToString("yyyy-MM-dd") })
            .ToList();
        return Ok(new { success = true, data = list, unclosed });
    }

    /// <summary>Nhân viên chốt quỹ tiền mặt của chính mình cho một ngày (hôm nay hoặc ngày đã qua trong 30 ngày)</summary>
    [HttpPost("cash-closings")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> CloseCash([FromBody] CashCloseRequest request)
    {
        var me = CurrentUserIdOrZero();
        var day = request.Date.Date;
        var today = VnDay(DateTime.UtcNow);
        if (day > today || day < today.AddDays(-30))
            return BadRequest(new { success = false, message = "Chỉ chốt quỹ cho hôm nay hoặc ngày đã qua trong 30 ngày." });
        if (request.CountedCash < 0 || request.CountedCash > 10_000_000_000m)
            return BadRequest(new { success = false, message = "Số tiền thực đếm không hợp lệ." });
        if (await _context.CashShiftClosings.AnyAsync(c => c.StaffId == me && c.BusinessDate == day && c.Status != CashClosingStatus.Reopened))
            return BadRequest(new { success = false, message = "Ngày này bạn đã chốt quỹ. Cần sửa thì nhờ quản trị viên mở lại." });
        var (expected, count) = await ExpectedCashAsync(me, day);
        if (count == 0 && request.CountedCash == 0)
            return BadRequest(new { success = false, message = "Ngày này bạn không có giao dịch tiền mặt nào để chốt." });
        var diff = request.CountedCash - expected;
        var note = request.Note?.Trim();
        if (note?.Length > 500) return BadRequest(new { success = false, message = "Ghi chú tối đa 500 ký tự." });
        if (diff != 0 && (note == null || note.Length < 10))
            return BadRequest(new { success = false, message = $"Tiền thực đếm lệch sổ {diff:N0} đ. Ghi rõ lý do chênh lệch (ít nhất 10 ký tự)." });
        var closing = new CashShiftClosing
        {
            StaffId = me, BusinessDate = day, ExpectedCash = expected, CountedCash = request.CountedCash,
            Difference = diff, TransactionCount = count, Note = string.IsNullOrWhiteSpace(note) ? null : note
        };
        _context.CashShiftClosings.Add(closing);
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = me, Action = "CLOSE_CASH_SHIFT", EntityName = "CashShiftClosing", EntityId = 0,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { Day = day.ToString("yyyy-MM-dd"), expected, request.CountedCash, diff, count, note }),
            IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(), Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = diff == 0
            ? $"Đã chốt quỹ {day:dd/MM}: {request.CountedCash:N0} đ khớp sổ. Nộp tiền cho quản trị viên để xác nhận."
            : $"Đã chốt quỹ {day:dd/MM} với chênh lệch {diff:N0} đ. Quản trị viên sẽ kiểm tra khi nhận tiền." });
    }

    /// <summary>Quản trị viên xác nhận đã nhận tiền (Confirm) hoặc mở lại bản chốt để nhân viên chốt lại (Reopen)</summary>
    [HttpPost("cash-closings/{closingId}/{decision}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ReviewCashClosing(int closingId, string decision, [FromBody] FollowUpRequest request)
    {
        var closing = await _context.CashShiftClosings.FirstOrDefaultAsync(c => c.Id == closingId);
        if (closing == null) return NotFound(new { success = false, message = "Không tìm thấy bản chốt quỹ." });
        var me = CurrentUserIdOrZero();
        if (closing.StaffId == me)
            return StatusCode(403, new { success = false, message = "Không tự duyệt bản chốt quỹ của chính mình. Nhờ quản trị viên khác." });
        var note = request.Note?.Trim();
        if (note?.Length > 500) return BadRequest(new { success = false, message = "Ghi chú tối đa 500 ký tự." });
        if (decision == "confirm")
        {
            if (closing.Status != CashClosingStatus.Submitted)
                return BadRequest(new { success = false, message = "Chỉ xác nhận bản chốt đang chờ." });
            if (closing.Difference != 0 && (note == null || note.Length < 10))
                return BadRequest(new { success = false, message = "Bản chốt có chênh lệch: ghi cách xử lý (ít nhất 10 ký tự), ví dụ nhân viên nộp bù." });
            closing.Status = CashClosingStatus.Confirmed;
        }
        else if (decision == "reopen")
        {
            if (closing.Status == CashClosingStatus.Reopened)
                return BadRequest(new { success = false, message = "Bản chốt này đã được mở lại." });
            if (note == null || note.Length < 10)
                return BadRequest(new { success = false, message = "Ghi lý do mở lại (ít nhất 10 ký tự)." });
            closing.Status = CashClosingStatus.Reopened;
        }
        else return NotFound();
        closing.ReviewedByUserId = me;
        closing.ReviewedAt = DateTime.UtcNow;
        closing.ReviewNote = string.IsNullOrWhiteSpace(note) ? null : note;
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = me, Action = decision == "confirm" ? "CONFIRM_CASH_SHIFT" : "REOPEN_CASH_SHIFT", EntityName = "CashShiftClosing", EntityId = closing.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { closing.StaffId, Day = closing.BusinessDate.ToString("yyyy-MM-dd"), closing.ExpectedCash, closing.CountedCash, closing.Difference, note }),
            IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(), Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = decision == "confirm" ? "Đã xác nhận nhận tiền quỹ." : "Đã mở lại bản chốt, nhân viên chốt lại được." });
    }

    /// <summary>Khách không đồng ý phiếu nghiệm thu: ghi lý do để cơ sở xem lại, Admin điều chỉnh phiếu nếu đúng</summary>
    [HttpPost("{id}/dispute-settlement")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> DisputeSettlement(int id, [FromBody] DisputeSettlementRequest request)
    {
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var currentUserId);
        var rental = await _context.Rentals.Include(r => r.HandoverRecords).FirstOrDefaultAsync(r => r.Id == id && r.CustomerId == currentUserId);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.Status != RentalStatus.InProgress || !rental.HandoverRecords.Any(h => h.HandoverType == HandoverType.Return))
        {
            return BadRequest(new { success = false, message = "Chỉ khiếu nại khi cơ sở đã gửi phiếu nghiệm thu và bạn chưa xác nhận." });
        }
        var reason = request.Reason?.Trim() ?? "";
        if (reason.Length < 10 || reason.Length > 500)
        {
            return BadRequest(new { success = false, message = "Ghi rõ khoản bạn không đồng ý và lý do (10 đến 500 ký tự)." });
        }
        if (DisputeOpen(rental))
        {
            return BadRequest(new { success = false, message = "Bạn đã gửi khiếu nại, cơ sở đang xem xét. Chờ kết quả rồi gửi tiếp nếu chưa đồng ý." });
        }
        rental.SettlementDisputedAt = DateTime.UtcNow;
        rental.SettlementDisputeReason = reason;
        rental.DisputeResolvedAt = null;
        rental.DisputeResolvedByUserId = null;
        rental.DisputeResolution = null;
        Audit(SettlementDisputeAction, rental, new { Reason = reason });
        await Notifier.AddStaffAsync(_context, rental, "SETTLEMENT_DISPUTE", "Khách khiếu nại phiếu nghiệm thu",
            $"Lý do: {reason}. Xem lại phiếu, trả lời khiếu nại trong đơn; cần sửa số tiền thì nhờ quản trị điều chỉnh.");
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã gửi khiếu nại. Cơ sở sẽ xem lại phiếu và liên hệ bạn; phiếu được điều chỉnh thì bạn xác nhận lại." });
    }

    private const string SettlementDisputeAction = "CUSTOMER_DISPUTE_SETTLEMENT";

    private static bool DisputeOpen(Rental r) =>
        r.SettlementDisputedAt != null && (r.DisputeResolvedAt == null || r.DisputeResolvedAt < r.SettlementDisputedAt);

    /// <summary>
    /// Trả lời khiếu nại phiếu nghiệm thu: ghi kết quả (đã sửa phiếu hay giữ nguyên, vì sao) và tính lại hạn khách xác nhận.
    /// Phiếu cần sửa thì Admin điều chỉnh biên bản trả xe trước, rồi mới ghi kết quả.
    /// </summary>
    [HttpPost("{id}/resolve-dispute")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> ResolveDispute(int id, [FromBody] FollowUpRequest request)
    {
        var rental = await _context.Rentals.FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.Status != RentalStatus.InProgress || !DisputeOpen(rental))
            return BadRequest(new { success = false, message = "Đơn này không có khiếu nại đang mở." });
        var note = request.Note?.Trim();
        if (note == null || note.Length is < 15 or > 500)
            return BadRequest(new { success = false, message = "Ghi kết quả xử lý (15 đến 500 ký tự): đã sửa khoản nào, hoặc giữ nguyên vì sao, đã báo khách qua kênh nào." });
        var policy = await FacilityPolicy.LoadAsync(_context);
        var me = CurrentUserIdOrZero();
        rental.DisputeResolvedAt = DateTime.UtcNow;
        rental.DisputeResolvedByUserId = me;
        rental.DisputeResolution = note;
        rental.SettlementDueAt = DateTime.UtcNow.AddHours(policy.SettlementResponseHours);
        _context.RentalFollowUps.Add(new RentalFollowUp { RentalId = id, Kind = FollowUpKind.DisputeResolution, Note = note, CreatedByUserId = me });
        Notifier.Add(_context, rental, "DISPUTE_RESOLVED", "Cơ sở đã trả lời khiếu nại",
            $"Kết quả: {note}. Xem lại phiếu và xác nhận trước {Notifier.Vn(rental.SettlementDueAt.Value)}.");
        Audit("RESOLVE_SETTLEMENT_DISPUTE", rental, new { Resolution = note, rental.SettlementDueAt });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã ghi kết quả khiếu nại. Khách có đến {rental.SettlementDueAt.Value.AddHours(7):HH:mm dd/MM/yyyy} để xác nhận, quá hạn hệ thống tự hoàn tất theo phiếu." });
    }

    private int CurrentUserIdOrZero()
    {
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id);
        return id;
    }

}

public class SignContractRequest
{
    public string? SignatureDataUrl { get; set; }
    public string? CitizenId { get; set; }
    public string? DrivingLicenseNumber { get; set; }
    public string? Address { get; set; }
    public string? CustomerNotes { get; set; }
    /// <summary>Dấu bộ phí khách đã đọc (lấy từ contract-content)</summary>
    public string? FeesStamp { get; set; }
}

public class CreateRentalRequest
{
    public int VehicleId { get; set; }
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public DeliveryMethod DeliveryMethod { get; set; } = DeliveryMethod.SelfPickup;
    public string? DeliveryAddress { get; set; }
    public decimal DeliveryDistanceKm { get; set; } = 0;
    public string? CustomerNotes { get; set; }
    public bool AddOnPassengerInsurance { get; set; }
    public bool AddOnChildSeat { get; set; }
    /// <summary>Gói thêm km: 0, 50, 100, 200 hoặc 500</summary>
    public int AddOnExtendedDistanceKm { get; set; }
}

/// <summary>Nhân viên xác nhận một khoản tiền đã thực nhận hoặc đã chi</summary>
public class VoidTransactionRequest
{
    public string? Reason { get; set; }
}

public class ExtendRentalRequest
{
    public DateTime NewEndDate { get; set; }
    public string? Reason { get; set; }
    public string? Channel { get; set; }
}

public class FollowUpRequest
{
    public FollowUpKind Kind { get; set; } = FollowUpKind.Contact;
    public string? Channel { get; set; }
    public string? Outcome { get; set; }
    public string? Note { get; set; }
    public DateTime? PromisedAt { get; set; }
}

public class ExtensionRequestDto
{
    public DateTime NewEndDate { get; set; }
    public string? Note { get; set; }
}

public class AssignRentalRequest
{
    public int? StaffId { get; set; }
}

public class CashCloseRequest
{
    public DateTime Date { get; set; }
    public decimal CountedCash { get; set; }
    public string? Note { get; set; }
}

public class RecordMoneyRequest
{
    /// <summary>Rent = đã thu tiền thuê; Refund = đã hoàn cọc cho khách; Extra = đã thu phần phạt vượt cọc</summary>
    public string Kind { get; set; } = "";
    public PaymentMethod PaymentMethod { get; set; } = PaymentMethod.BankTransferManual;
    public string? Reference { get; set; }
}

/// <summary>Khách không đồng ý phiếu nghiệm thu</summary>
public class DisputeSettlementRequest
{
    public string Reason { get; set; } = "";
}

public class NotifyReturnRequest
{
    public string? Note { get; set; }
}

public class ConfirmRentalRequest
{
    public string? StaffNotes { get; set; }
}

public class RejectRentalRequest
{
    public string Reason { get; set; } = string.Empty;
}

public class CancelRentalRequest
{
    public string? Reason { get; set; }
    /// <summary>Chỉ nhân viên: huỷ do lỗi của cơ sở (xe hỏng, trùng lịch), hoàn toàn bộ cọc</summary>
    public bool FacilityFault { get; set; }
}

public class ReviewRentalRequest
{
    public int Rating { get; set; }
    public string? Comment { get; set; }
}

public class RecordDepositRequest
{
    public decimal Amount { get; set; }
    public PaymentMethod PaymentMethod { get; set; } = PaymentMethod.BankTransferManual;
    public string? ReferenceCode { get; set; }
    public string? Notes { get; set; }
}

public class HandoverDeliveryRequest
{
    /// <summary>Lý do Admin điều chỉnh biên bản đã gửi khách</summary>
    public string? CorrectionReason { get; set; }
    public string? RecipientName { get; set; }
    public string? RecipientPhone { get; set; }
    /// <summary>Bắt buộc: số km đọc trên đồng hồ</summary>
    public int? OdometerKm { get; set; }
    /// <summary>Bắt buộc: mức xăng 0-100%</summary>
    public int? FuelLevelPercent { get; set; }
    public string? VehicleConditionNote { get; set; }
    public string? IncludedAccessories { get; set; }
    public bool AutoActivate { get; set; } = false;
    /// <summary>Giao tại quầy: khách đã ký biên bản giấy</summary>
    public bool CustomerSignedOnPaper { get; set; }
    /// <summary>Họ tên khách ký, phải trùng hồ sơ</summary>
    public string? CustomerSignerName { get; set; }
    public string? FrontImageUrl { get; set; }
    public string? RearImageUrl { get; set; }
    public string? LeftSideImageUrl { get; set; }
    public string? RightSideImageUrl { get; set; }
    public string? DashboardImageUrl { get; set; }
}

public class HandoverReturnRequest
{
    public string? FrontImageUrl { get; set; }
    public string? RearImageUrl { get; set; }
    public string? LeftSideImageUrl { get; set; }
    public string? RightSideImageUrl { get; set; }
    public string? DashboardImageUrl { get; set; }
    /// <summary>Lý do Admin điều chỉnh phiếu nghiệm thu đã gửi khách</summary>
    public string? CorrectionReason { get; set; }
    public string? RecipientName { get; set; }
    public string? RecipientPhone { get; set; }
    public int? OdometerKm { get; set; }
    public int? FuelLevelPercent { get; set; }
    public string? VehicleConditionNote { get; set; }
    /// <summary>Thu phí khử mùi theo bảng giá</summary>
    public bool Deodorize { get; set; }
    /// <summary>Từng hư hỏng kèm ảnh; tổng là tiền bồi thường</summary>
    public List<DamageItemRequest>? Damages { get; set; }
    /// <summary>Hoàn tất tại quầy: khách đã ký phiếu nghiệm thu bản giấy</summary>
    public bool CustomerSignedOnPaper { get; set; }
    public string? CustomerSignerName { get; set; }
    
    // Chi tiết phạt & phụ phí
    public int ExcessKm { get; set; } = 0;
    public decimal ExcessKmPenalty { get; set; } = 0;
    public int FuelShortagePercent { get; set; } = 0;
    public decimal FuelPenalty { get; set; } = 0;
    public int LateHours { get; set; } = 0;
    public decimal LatePenalty { get; set; } = 0;
    public decimal CleaningPenalty { get; set; } = 0;
    public decimal DamagePenalty { get; set; } = 0;
    public decimal TotalPenalty { get; set; } = 0;

    public decimal DepositRefundAmount { get; set; }
    public decimal CustomerMustPayAmount { get; set; } = 0;
    public PaymentMethod RefundPaymentMethod { get; set; } = PaymentMethod.BankTransferManual;
    public string? Notes { get; set; }
    public bool FinalizeNow { get; set; } = false;
}

public class DamageItemRequest
{
    public string? Description { get; set; }
    public decimal Cost { get; set; }
    public string? PhotoPath { get; set; }
    public string? QuoteRef { get; set; }
}

public class ReconcileDepositRequest
{
    /// <summary>true = sao kê có khoản cọc khách báo</summary>
    public bool Received { get; set; }
    /// <summary>Mã giao dịch hoàn tiền, hoặc ghi chú đã kiểm tra khi không thấy tiền</summary>
    public string? Reference { get; set; }
}
