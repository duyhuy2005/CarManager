using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;
using CarRental.Api.Services;
using CarRental.Api.Infrastructure.Security;

namespace CarRental.Api.Controllers;

[ApiController]
[Route("api/partner-registrations")]
public class PartnerRegistrationsController : ControllerBase
{
    private readonly CarRentalDbContext _context;
    private readonly ISecureStorageService _storageService;

    public PartnerRegistrationsController(CarRentalDbContext context, ISecureStorageService storageService)
    {
        _context = context;
        _storageService = storageService;
    }

    // =========================================================================
    // 1. PUBLIC API: NỘP HỒ SƠ ĐĂNG KÝ HỢP TÁC (Không cần đăng nhập)
    // =========================================================================
    [HttpPost("submit")]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("public-lookup")]
    [AllowAnonymous]
    public async Task<IActionResult> SubmitRegistration([FromBody] SubmitPartnerRegistrationDto dto)
    {
        // 1. Validate dữ liệu đầu vào
        if (string.IsNullOrWhiteSpace(dto.FullName) || string.IsNullOrWhiteSpace(dto.PhoneNumber) || string.IsNullOrWhiteSpace(dto.CitizenId))
        {
            return BadRequest(new { success = false, message = "Vui lòng nhập đầy đủ thông tin chủ xe (Họ tên, SĐT, Số CCCD)." });
        }

        if (string.IsNullOrWhiteSpace(dto.LicensePlate) || string.IsNullOrWhiteSpace(dto.Make) || string.IsNullOrWhiteSpace(dto.Model))
        {
            return BadRequest(new { success = false, message = "Vui lòng nhập đầy đủ thông tin xe (Hãng, Dòng xe, Biển số xe)." });
        }

        // Đồng ý phải do người gửi tự tích, máy chủ không mặc định thay
        if (!dto.AgreeTerms || !dto.AgreeDataProcessing)
            return BadRequest(new { success = false, message = "Cần xác nhận cam đoan thông tin và đồng ý xử lý dữ liệu cá nhân." });
        var thisYear = DateTime.UtcNow.AddHours(7).Year;
        string? invalid =
            dto.FullName.Trim().Length is < 2 or > 100 ? "Họ tên từ 2 đến 100 ký tự." :
            !System.Text.RegularExpressions.Regex.IsMatch(dto.PhoneNumber.Trim(), @"^0\d{9}$") ? "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0." :
            !System.Text.RegularExpressions.Regex.IsMatch(dto.CitizenId.Trim(), @"^\d{12}$") ? "Số CCCD gồm 12 chữ số." :
            dto.Email != null && dto.Email.Trim().Length > 0 && !System.Text.RegularExpressions.Regex.IsMatch(dto.Email.Trim(), @"^[^@\s]+@[^@\s]+\.[^@\s]+$") ? "Email không hợp lệ." :
            VehiclesController.NormalizePlate(dto.LicensePlate) == null ? "Biển số chưa đúng dạng, ví dụ 89A-123.45." :
            dto.YearOfManufacture < thisYear - 15 || dto.YearOfManufacture > thisYear + 1 ? $"Năm sản xuất từ {thisYear - 15} đến {thisYear + 1}." :
            dto.Seats is < 2 or > 16 ? "Số chỗ từ 2 đến 16." :
            dto.CurrentOdometerKm is < 0 or > 1_000_000 ? "Số km đồng hồ không hợp lệ." :
            dto.ExpectedRentalPricePerDay is < 100_000 or > 20_000_000 ? "Giá mong muốn từ 100.000 đ đến 20.000.000 đ một ngày." :
            (dto.VehicleDescription?.Length ?? 0) > 2000 || (dto.SpecialRequests?.Length ?? 0) > 1000 || (dto.Notes?.Length ?? 0) > 1000 ? "Phần mô tả hoặc ghi chú quá dài." :
            null;
        if (invalid != null) return BadRequest(new { success = false, message = invalid });

        var normalizedPlate = dto.LicensePlate.Trim().ToUpperInvariant();
        var normalizedPhone = dto.PhoneNumber.Trim();
        var normalizedCitizenId = dto.CitizenId.Trim();

        // 2. Kiểm tra trùng biển số trong đội xe chính thức
        var vehicleExists = await _context.Vehicles.AnyAsync(v => v.LicensePlate.ToUpper() == normalizedPlate && v.IsActive);
        if (vehicleExists)
        {
            return BadRequest(new { success = false, message = $"Biển số xe [{normalizedPlate}] đã tồn tại trong hệ thống đội xe của cơ sở." });
        }

        // 3. Kiểm tra hồ sơ đang chờ xử lý trùng lặp
        var pendingStatuses = new[]
        {
            PartnerRegistrationStatus.Pending,
            PartnerRegistrationStatus.Verifying,
            PartnerRegistrationStatus.SupplementRequired,
            PartnerRegistrationStatus.PendingInspection,
            PartnerRegistrationStatus.Inspected,
            PartnerRegistrationStatus.PendingContract,
            PartnerRegistrationStatus.ContractSigned
        };

        var citizenLookup = CarRental.Api.Infrastructure.Security.SensitiveData.Lookup(normalizedCitizenId);
        var duplicatePending = await _context.PartnerRegistrations.AnyAsync(r =>
            (r.LicensePlate.ToUpper() == normalizedPlate || r.CitizenIdLookup == citizenLookup) &&
            pendingStatuses.Contains(r.Status));

        if (duplicatePending)
        {
            return BadRequest(new
            {
                success = false,
                message = "Biển số xe hoặc số CCCD này hiện đang có một hồ sơ đăng ký đối tác đang trong quá trình xử lý tại cơ sở Mỹ Hào."
            });
        }

        // Ảnh gửi kèm phải đọc được hết trước khi ghi tệp nào xuống đĩa
        var attachments = new Dictionary<string, Attachment>();
        foreach (var (key, value, isDoc) in new[]
        {
            (nameof(dto.FrontPhotoUrl), dto.FrontPhotoUrl, false),
            (nameof(dto.RearPhotoUrl), dto.RearPhotoUrl, false),
            (nameof(dto.LeftSidePhotoUrl), dto.LeftSidePhotoUrl, false),
            (nameof(dto.RightSidePhotoUrl), dto.RightSidePhotoUrl, false),
            (nameof(dto.InteriorPhotoUrl), dto.InteriorPhotoUrl, false),
            (nameof(dto.OdometerPhotoUrl), dto.OdometerPhotoUrl, false),
            (nameof(dto.EngineBayPhotoUrl), dto.EngineBayPhotoUrl, false),
            (nameof(dto.RegistrationDocUrl), dto.RegistrationDocUrl, true),
            (nameof(dto.InspectionCertificateUrl), dto.InspectionCertificateUrl, true),
            (nameof(dto.ProofOfOwnershipDocUrl), dto.ProofOfOwnershipDocUrl, true),
            (nameof(dto.InsuranceDocUrl), dto.InsuranceDocUrl, true),
        })
        {
            if (string.IsNullOrWhiteSpace(value)) continue;
            var (attachment, problem) = ReadAttachment(value.Trim(), isDoc);
            if (attachment == null) return BadRequest(new { success = false, message = problem });
            attachments[key] = attachment;
        }

        // 4. Sinh mã hồ sơ duy nhất: DKDT + YYYYMM + 4 số ngẫu nhiên
        var now = DateTime.UtcNow;
        var prefix = $"DKDT{now:yyyyMM}";
        var randomSuffix = Random.Shared.Next(1000, 9999).ToString();
        var registrationCode = $"{prefix}{randomSuffix}";

        // Đảm bảo không trùng code
        while (await _context.PartnerRegistrations.AnyAsync(r => r.RegistrationCode == registrationCode))
        {
            randomSuffix = Random.Shared.Next(1000, 9999).ToString();
            registrationCode = $"{prefix}{randomSuffix}";
        }

        // Ảnh xe vào kho ảnh xe (sẽ thành ảnh công khai khi xe được duyệt), giấy tờ vào kho bảo mật; hồ sơ chỉ giữ đường dẫn
        var savedFiles = new List<string>();
        var legalDocs = new List<SecureDocument>();
        try
        {
            foreach (var (key, file) in attachments)
            {
                if (file.Bytes == null) continue;
                using var input = new MemoryStream(file.Bytes);
                var (path, storedName, size) = await _storageService.SaveFileAsync(input, key + file.Ext, file.IsDoc ? $"partner-legal/{registrationCode}" : VehiclesController.PhotoFolder);
                savedFiles.Add(path);
                file.Link = file.IsDoc ? path : VehiclesController.PhotoUrlPrefix + storedName;
                if (file.IsDoc)
                    legalDocs.Add(new SecureDocument
                    {
                        EntityType = "PartnerRegistration",
                        OriginalFileName = key + file.Ext,
                        StoredFileName = storedName,
                        StorageRelativePath = path,
                        FileSizeBytes = size,
                        ContentType = file.Ext switch { ".pdf" => "application/pdf", ".png" => "image/png", ".webp" => "image/webp", _ => "image/jpeg" },
                        UploadedAt = now
                    });
            }
        }
        catch
        {
            foreach (var path in savedFiles) _storageService.DeleteFile(path);
            throw;
        }
        string? Link(string key) => attachments.TryGetValue(key, out var a) ? a.Link : null;

        // 5. Tạo hồ sơ đăng ký (Lưu ý: XE CHƯA ĐƯỢC TẠO VÀO BẢNG VEHICLES)
        var registration = new PartnerRegistration
        {
            RegistrationCode = registrationCode,
            RegistrationSource = string.IsNullOrWhiteSpace(dto.RegistrationSource) ? "Website" : dto.RegistrationSource.Trim(),
            ConfirmNoDisputeOrLien = dto.ConfirmNoDisputeOrLien,
            RegistrationDocExpiry = dto.RegistrationDocExpiry,
            InspectionExpiryDate = dto.InspectionExpiryDate,
            InsuranceExpiryDate = dto.InsuranceExpiryDate,
            FullName = dto.FullName.Trim(),
            DateOfBirth = dto.DateOfBirth,
            CitizenId = normalizedCitizenId,
            CitizenIdIssueDate = dto.CitizenIdIssueDate,
            CitizenIdIssuePlace = dto.CitizenIdIssuePlace?.Trim(),
            PhoneNumber = normalizedPhone,
            Email = dto.Email?.Trim(),
            PermanentAddress = dto.PermanentAddress?.Trim(),
            ContactAddress = dto.ContactAddress?.Trim(),
            BankAccountNumber = dto.BankAccountNumber?.Trim(),
            BankName = dto.BankName?.Trim(),
            BankBranch = dto.BankBranch?.Trim(),

            Make = dto.Make.Trim(),
            Model = dto.Model.Trim(),
            Variant = dto.Variant?.Trim(),
            LicensePlate = normalizedPlate,
            VinNumber = dto.VinNumber?.Trim(),
            EngineNumber = dto.EngineNumber?.Trim(),
            YearOfManufacture = dto.YearOfManufacture > 1990 ? dto.YearOfManufacture : now.Year,
            Color = dto.Color?.Trim() ?? "Trắng",
            Seats = dto.Seats > 0 ? dto.Seats : 5,
            Transmission = dto.Transmission?.Trim() ?? "Tự động",
            FuelType = dto.FuelType?.Trim() ?? "Xăng",
            CurrentOdometerKm = dto.CurrentOdometerKm >= 0 ? dto.CurrentOdometerKm : 0,
            ExpectedRentalPricePerDay = dto.ExpectedRentalPricePerDay > 0 ? dto.ExpectedRentalPricePerDay : 800000,
            VehicleDescription = dto.VehicleDescription?.Trim(),

            FrontPhotoUrl = Link(nameof(dto.FrontPhotoUrl)),
            RearPhotoUrl = Link(nameof(dto.RearPhotoUrl)),
            LeftSidePhotoUrl = Link(nameof(dto.LeftSidePhotoUrl)),
            RightSidePhotoUrl = Link(nameof(dto.RightSidePhotoUrl)),
            InteriorPhotoUrl = Link(nameof(dto.InteriorPhotoUrl)),
            OdometerPhotoUrl = Link(nameof(dto.OdometerPhotoUrl)),
            EngineBayPhotoUrl = Link(nameof(dto.EngineBayPhotoUrl)),

            RegistrationDocUrl = Link(nameof(dto.RegistrationDocUrl)),
            InspectionCertificateUrl = Link(nameof(dto.InspectionCertificateUrl)),
            ProofOfOwnershipDocUrl = Link(nameof(dto.ProofOfOwnershipDocUrl)),
            InsuranceDocUrl = Link(nameof(dto.InsuranceDocUrl)),

            ExpectedCooperationDuration = dto.ExpectedCooperationDuration ?? "1 năm",
            SpecialRequests = dto.SpecialRequests,
            Notes = dto.Notes,
            AgreeTerms = dto.AgreeTerms,
            AgreeDataProcessing = dto.AgreeDataProcessing,

            Status = PartnerRegistrationStatus.Pending, // CHO_TIEP_NHAN
            CreatedAt = now
        };

        _context.PartnerRegistrations.Add(registration);

        // Ghi AuditLog
        _context.AuditLogs.Add(new AuditLog
        {
            Action = "CREATE_PARTNER_REGISTRATION",
            EntityName = "PartnerRegistration",
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { registration.RegistrationCode, registration.FullName, registration.LicensePlate }),
            Timestamp = now
        });

        try { await _context.SaveChangesAsync(); }
        catch
        {
            foreach (var path in savedFiles) _storageService.DeleteFile(path);
            throw;
        }
        if (legalDocs.Count > 0)
        {
            foreach (var d in legalDocs) d.EntityId = registration.Id;
            _context.SecureDocuments.AddRange(legalDocs);
            await _context.SaveChangesAsync();
        }

        return Ok(new
        {
            success = true,
            message = "Gửi hồ sơ đăng ký hợp tác thành công! Cơ sở Cho thuê xe Mỹ Hào sẽ liên hệ xác minh trong vòng 24 giờ làm việc.",
            registrationCode = registration.RegistrationCode,
            status = registration.Status.ToString(),
            createdAt = registration.CreatedAt
        });
    }

    // =========================================================================
    // 2. PUBLIC API: TRA CỨU TIẾN ĐỘ HỒ SƠ THEO MÃ ĐĂNG KÝ
    // =========================================================================
    [HttpGet("status/{registrationCode}")]
    [AllowAnonymous]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("public-lookup")]
    public async Task<IActionResult> CheckRegistrationStatus(string registrationCode, [FromQuery] string? phone)
    {
        if (string.IsNullOrWhiteSpace(registrationCode) || string.IsNullOrWhiteSpace(phone))
        {
            return BadRequest(new { success = false, message = "Nhập mã hồ sơ và số điện thoại đã dùng khi đăng ký." });
        }

        var reg = await _context.PartnerRegistrations
            .AsNoTracking()
            .Include(r => r.AssignedStaff)
            .Include(r => r.Inspections)
            .FirstOrDefaultAsync(r => r.RegistrationCode == registrationCode.Trim().ToUpperInvariant());

        // Phải khớp cả số điện thoại đăng ký; sai mã hay sai số đều báo cùng một câu để không dò được mã nào có thật
        static string Digits(string? s) => new string((s ?? "").Where(char.IsDigit).ToArray());
        if (reg == null || Digits(reg.PhoneNumber).Length < 9 || Digits(reg.PhoneNumber) != Digits(phone))
        {
            return NotFound(new { success = false, message = "Không tìm thấy hồ sơ khớp mã và số điện thoại đã nhập." });
        }
        var latestInspection = reg.Inspections.OrderByDescending(i => i.CreatedAt).FirstOrDefault();

        return Ok(new
        {
            success = true,
            data = new
            {
                reg.RegistrationCode,
                reg.FullName,
                reg.LicensePlate,
                CarTitle = $"{reg.Make} {reg.Model} {reg.YearOfManufacture}",
                Status = reg.Status.ToString(),
                StatusText = GetStatusVietnameseText(reg.Status),
                reg.CreatedAt,
                AssignedStaffName = reg.AssignedStaff?.FullName,
                reg.SupplementNotes,
                reg.RejectionReason,
                reg.AgreedCommissionRate,
                HasInspection = latestInspection != null,
                InspectionResult = latestInspection != null ? (latestInspection.IsPassed ? "Đạt tiêu chuẩn" : "Chưa đạt yêu cầu") : null,
                reg.ApprovedAt
            }
        });
    }

    // =========================================================================
    // 3. ADMIN / STAFF API: DANH SÁCH HỒ SƠ ĐĂNG KÝ
    // =========================================================================
    [HttpGet]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetRegistrations([FromQuery] string? status, [FromQuery] string? search)
    {
        var query = _context.PartnerRegistrations
            .AsNoTracking()
            .Include(r => r.AssignedStaff)
            .Include(r => r.ApprovedByAdmin)
            .Include(r => r.Inspections)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<PartnerRegistrationStatus>(status, true, out var parsedStatus))
        {
            query = query.Where(r => r.Status == parsedStatus);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            // CCCD lưu mã hoá: chỉ tìm được khi gõ đủ số, so trên mã tra cứu
            var citizenLookup = CarRental.Api.Infrastructure.Security.SensitiveData.Lookup(search);
            query = query.Where(r => r.RegistrationCode.ToLower().Contains(s)
                                  || r.FullName.ToLower().Contains(s)
                                  || r.PhoneNumber.Contains(s)
                                  || r.LicensePlate.ToLower().Contains(s)
                                  || r.CitizenIdLookup == citizenLookup);
        }

        var isAdmin = User.IsInRole("Admin");

        var rawList = await query
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new
            {
                r.Id,
                r.RegistrationCode,
                r.RegistrationSource,
                r.FullName,
                r.PhoneNumber,
                r.CitizenId,
                r.LicensePlate,
                CarTitle = $"{r.Make} {r.Model} ({r.YearOfManufacture})",
                r.ExpectedRentalPricePerDay,
                Status = r.Status.ToString(),
                StatusText = GetStatusVietnameseText(r.Status),
                AssignedStaffName = r.AssignedStaff != null ? r.AssignedStaff.FullName : null,
                ApprovedByAdminName = r.ApprovedByAdmin != null ? r.ApprovedByAdmin.FullName : null,
                r.CreatedAt,
                r.ApprovedAt,
                InspectionCount = r.Inspections.Count,
                LatestInspectionPassed = r.Inspections.OrderByDescending(i => i.CreatedAt).Select(i => (bool?)i.IsPassed).FirstOrDefault()
            })
            .ToListAsync();

        var list = rawList.Select(r => new
        {
            r.Id,
            r.RegistrationCode,
            r.RegistrationSource,
            r.FullName,
            // Tuân thủ Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15: Nhân viên chỉ xem dạng che số CCCD & SĐT
            PhoneNumber = isAdmin ? r.PhoneNumber : MaskSensitiveCode(r.PhoneNumber),
            CitizenId = isAdmin ? r.CitizenId : MaskSensitiveCode(r.CitizenId),
            r.LicensePlate,
            r.CarTitle,
            r.ExpectedRentalPricePerDay,
            r.Status,
            r.StatusText,
            r.AssignedStaffName,
            r.ApprovedByAdminName,
            r.CreatedAt,
            r.ApprovedAt,
            r.InspectionCount,
            r.LatestInspectionPassed
        }).ToList();

        return Ok(new { success = true, total = list.Count, data = list });
    }

    // =========================================================================
    // 4. ADMIN / STAFF API: CHI TIẾT HỒ SƠ ĐĂNG KÝ
    // =========================================================================
    [HttpGet("{id}")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetRegistrationDetail(int id)
    {
        var reg = await _context.PartnerRegistrations
            .AsNoTracking()
            .Include(r => r.AssignedStaff)
            .Include(r => r.ApprovedByAdmin)
            .Include(r => r.Inspections).ThenInclude(i => i.InspectorStaff)
            .Include(r => r.Partner)
            .Include(r => r.Vehicle)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (reg == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy hồ sơ đăng ký đối tác." });
        }

        var isAdmin = User.IsInRole("Admin");
        var currentUserId = GetCurrentUserId();
        var canAccessFullLegalDocs = isAdmin || (reg.AssignedStaffId == currentUserId && reg.Status != PartnerRegistrationStatus.Approved && reg.Status != PartnerRegistrationStatus.Rejected);

        // Lấy thông tin hợp đồng & phụ lục nếu đã lập
        PartnerContract? contract = null;
        if (reg.PartnerContractId.HasValue)
        {
            contract = await _context.PartnerContracts
                .AsNoTracking()
                .Include(c => c.Appendices)
                .FirstOrDefaultAsync(c => c.Id == reg.PartnerContractId.Value);
        }

        return this.OkForRole(new
        {
            success = true,
            data = new
            {
                reg.Id,
                reg.RegistrationCode,
                reg.RegistrationSource,
                reg.ConfirmNoDisputeOrLien,
                reg.RegistrationDocExpiry,
                reg.InspectionExpiryDate,
                reg.InsuranceExpiryDate,
                reg.FullName,
                reg.DateOfBirth,
                CitizenId = isAdmin ? reg.CitizenId : MaskSensitiveCode(reg.CitizenId),
                reg.CitizenIdIssueDate,
                reg.CitizenIdIssuePlace,
                PhoneNumber = isAdmin ? reg.PhoneNumber : MaskSensitiveCode(reg.PhoneNumber),
                reg.Email,
                reg.PermanentAddress,
                reg.ContactAddress,
                BankAccountNumber = isAdmin ? reg.BankAccountNumber : MaskSensitiveCode(reg.BankAccountNumber),
                reg.BankName,
                reg.BankBranch,

                reg.Make,
                reg.Model,
                reg.Variant,
                reg.LicensePlate,
                reg.VinNumber,
                reg.EngineNumber,
                reg.YearOfManufacture,
                reg.Color,
                reg.Seats,
                reg.Transmission,
                reg.FuelType,
                reg.CurrentOdometerKm,
                reg.ExpectedRentalPricePerDay,
                reg.VehicleDescription,

                // Photos & Docs (Phân quyền truy cập giấy tờ pháp lý gốc theo Luật BVDLCN số 91/2025/QH15)
                CanAccessFullLegalDocs = canAccessFullLegalDocs,
                HasRegistrationDoc = !string.IsNullOrWhiteSpace(reg.RegistrationDocUrl),
                HasInspectionDoc = !string.IsNullOrWhiteSpace(reg.InspectionCertificateUrl),
                HasOwnershipDoc = !string.IsNullOrWhiteSpace(reg.ProofOfOwnershipDocUrl),
                HasInsuranceDoc = !string.IsNullOrWhiteSpace(reg.InsuranceDocUrl),
                reg.FrontPhotoUrl,
                reg.RearPhotoUrl,
                reg.LeftSidePhotoUrl,
                reg.RightSidePhotoUrl,
                reg.InteriorPhotoUrl,
                reg.OdometerPhotoUrl,
                reg.EngineBayPhotoUrl,
                RegistrationDocUrl = string.IsNullOrWhiteSpace(reg.RegistrationDocUrl) ? null : (canAccessFullLegalDocs ? reg.RegistrationDocUrl : "PDPL_RESTRICTED"),
                InspectionCertificateUrl = string.IsNullOrWhiteSpace(reg.InspectionCertificateUrl) ? null : (canAccessFullLegalDocs ? reg.InspectionCertificateUrl : "PDPL_RESTRICTED"),
                ProofOfOwnershipDocUrl = string.IsNullOrWhiteSpace(reg.ProofOfOwnershipDocUrl) ? null : (canAccessFullLegalDocs ? reg.ProofOfOwnershipDocUrl : "PDPL_RESTRICTED"),
                InsuranceDocUrl = string.IsNullOrWhiteSpace(reg.InsuranceDocUrl) ? null : (canAccessFullLegalDocs ? reg.InsuranceDocUrl : "PDPL_RESTRICTED"),

                reg.ExpectedCooperationDuration,
                reg.SpecialRequests,
                reg.Notes,

                Status = reg.Status.ToString(),
                StatusText = GetStatusVietnameseText(reg.Status),
                reg.AssignedStaffId,
                AssignedStaffName = reg.AssignedStaff?.FullName,
                reg.ApprovedByAdminId,
                ApprovedByAdminName = reg.ApprovedByAdmin?.FullName,
                reg.RejectionReason,
                reg.SupplementNotes,
                reg.AgreedCommissionRate,
                reg.PartnerId,
                PartnerName = reg.Partner?.FullName,
                reg.VehicleId,
                VehiclePlate = reg.Vehicle?.LicensePlate,

                reg.CreatedAt,
                reg.UpdatedAt,
                reg.ApprovedAt,
                reg.RejectedAt,

                Inspections = reg.Inspections.OrderByDescending(i => i.InspectionDate).Select(i => new
                {
                    i.Id,
                    i.InspectionDate,
                    InspectorStaffName = i.InspectorStaff?.FullName,
                    i.ExteriorStatus,
                    i.InteriorStatus,
                    i.TireStatus,
                    i.EngineAndTransmissionStatus,
                    i.ElectricalAndLightingStatus,
                    i.AirConditioningStatus,
                    i.SafetyEquipmentStatus,
                    i.ActualOdometerKm,
                    i.ActualFuelPercent,
                    i.ExistingScratchesAndDamages,
                    i.IncludedAccessories,
                    i.OwnerConfirmationNote,
                    Result = i.Result.ToString(),
                    i.IsPassed,
                    i.OverallEvaluation,
                    i.Recommendations,
                    i.InspectionPhotosJson
                }),

                Contract = contract != null ? new
                {
                    contract.Id,
                    contract.ContractCode,
                    contract.VersionNumber,
                    contract.ContractTitle,
                    contract.BusinessEntityName,
                    contract.BusinessRegistrationCode,
                    contract.RepresentativeName,
                    contract.RepresentativeTitle,
                    contract.CustodyMode,
                    contract.AgreedWeekdayRate,
                    contract.AgreedWeekendRate,
                    contract.AgreedHolidayRate,
                    contract.MaxAdminDiscountPercent,
                    contract.StartDate,
                    contract.EndDate,
                    contract.CommissionRate,
                    contract.CompanyRate,
                    contract.PaymentCycle,
                    contract.TermsAndConditions,
                    Status = contract.Status.ToString(),
                    contract.IsImmutable,
                    contract.SentToOwnerAt,
                    contract.OwnerConfirmationEvidence,
                    contract.SignedDate,
                    contract.ContractDocumentUrl,
                    AppendixCount = contract.Appendices.Count
                } : null
            }
        });
    }

    // =========================================================================
    // 5. PHÂN CÔNG NHÂN VIÊN XÁC MINH (Admin / Staff)
    // =========================================================================
    [HttpPut("{id}/assign-staff")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> AssignStaff(int id, [FromBody] AssignStaffDto dto)
    {
        var reg = await _context.PartnerRegistrations.FindAsync(id);
        if (reg == null) return NotFound(new { success = false, message = "Không tìm thấy hồ sơ." });

        var staff = await _context.Users.FirstOrDefaultAsync(u => u.Id == dto.StaffId && u.IsActive && (u.Role == UserRole.Staff || u.Role == UserRole.Admin));
        if (staff == null) return BadRequest(new { success = false, message = "Nhân viên được chọn không hợp lệ." });
        if (reg.Status is PartnerRegistrationStatus.Approved or PartnerRegistrationStatus.Rejected or PartnerRegistrationStatus.Cancelled)
            return BadRequest(new { success = false, message = "Hồ sơ đã kết thúc, không phân công lại." });
        // Nhân viên chỉ tự nhận hồ sơ chưa ai phụ trách; giao cho người khác hoặc đổi người là việc của quản trị viên
        if (!User.IsInRole("Admin") && (staff.Id != GetCurrentUserId() || reg.AssignedStaffId != null))
            return StatusCode(403, new { success = false, message = "Nhân viên chỉ tự nhận hồ sơ chưa có người phụ trách. Đổi người phụ trách cần quản trị viên." });

        reg.AssignedStaffId = staff.Id;
        if (reg.Status == PartnerRegistrationStatus.Pending)
        {
            reg.Status = PartnerRegistrationStatus.Verifying; // Chuyển sang DANG_XAC_MINH
        }
        reg.UpdatedAt = DateTime.UtcNow;

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = GetCurrentUserId(),
            Action = "ASSIGN_STAFF_REGISTRATION",
            EntityName = "PartnerRegistration",
            EntityId = reg.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { reg.RegistrationCode, Staff = staff.FullName }),
            Timestamp = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã phân công nhân viên [{staff.FullName}] xử lý hồ sơ.", status = reg.Status.ToString() });
    }

    // =========================================================================
    // 6. YÊU CẦU BỔ SUNG HỒ SƠ (Admin / Staff)
    // =========================================================================
    [HttpPost("{id}/request-supplement")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> RequestSupplement(int id, [FromBody] RequestSupplementDto dto)
    {
        var reg = await _context.PartnerRegistrations.FindAsync(id);
        if (reg == null) return NotFound(new { success = false, message = "Không tìm thấy hồ sơ." });
        var ownProblem = HandlerProblem(reg);
        if (ownProblem != null) return StatusCode(403, new { success = false, message = ownProblem });
        if (reg.Status is not (PartnerRegistrationStatus.Pending or PartnerRegistrationStatus.Verifying or PartnerRegistrationStatus.PendingInspection))
            return BadRequest(new { success = false, message = "Chỉ yêu cầu bổ sung khi hồ sơ đang tiếp nhận, xác minh hoặc chờ kiểm tra xe." });
        var supplementNote = dto.Notes?.Trim() ?? "";
        if (supplementNote.Length is < 5 or > 1000)
            return BadRequest(new { success = false, message = "Ghi rõ giấy tờ cần bổ sung (5 đến 1.000 ký tự)." });

        reg.Status = PartnerRegistrationStatus.SupplementRequired;
        reg.SupplementNotes = supplementNote;
        reg.UpdatedAt = DateTime.UtcNow;

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = GetCurrentUserId(),
            Action = "REQUEST_SUPPLEMENT_REGISTRATION",
            EntityName = "PartnerRegistration",
            EntityId = reg.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { reg.RegistrationCode, dto.Notes }),
            Timestamp = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã ghi nhận yêu cầu bổ sung hồ sơ đối tác.", status = reg.Status.ToString() });
    }

    // =========================================================================
    // 6B. CẬP NHẬT BỔ SUNG GIẤY TỜ PHÁP LÝ CÒN THIẾU (Admin / Staff)
    // =========================================================================
    [HttpPut("{id}/supplement-docs")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> SupplementDocuments(int id, [FromBody] SupplementDocumentsDto dto)
    {
        var reg = await _context.PartnerRegistrations.FindAsync(id);
        if (reg == null) return NotFound(new { success = false, message = "Không tìm thấy hồ sơ." });
        var ownProblem = HandlerProblem(reg);
        if (ownProblem != null) return StatusCode(403, new { success = false, message = ownProblem });
        if (reg.Status is not (PartnerRegistrationStatus.Pending or PartnerRegistrationStatus.Verifying or PartnerRegistrationStatus.SupplementRequired))
            return BadRequest(new { success = false, message = "Chỉ cập nhật giấy tờ khi hồ sơ đang tiếp nhận, xác minh hoặc chờ bổ sung." });
        var today = DateTime.UtcNow.AddHours(7).Date;
        if (dto.InspectionExpiryDate is { } ie && (ie.Date < today || ie.Date > today.AddYears(3)))
            return BadRequest(new { success = false, message = "Hạn đăng kiểm phải còn hiệu lực và không quá 3 năm tới." });
        if (dto.InsuranceExpiryDate is { } ins && (ins.Date < today || ins.Date > today.AddYears(3)))
            return BadRequest(new { success = false, message = "Hạn bảo hiểm phải còn hiệu lực và không quá 3 năm tới." });
        if ((dto.ConfirmationNotes?.Length ?? 0) > 1000)
            return BadRequest(new { success = false, message = "Ghi chú tối đa 1.000 ký tự." });

        // Bản scan giấy tờ chỉ nhận qua tải tệp (legal-doc), không nhận đường dẫn ảnh do trình duyệt gửi
        var missingDocs = new List<string>();
        if (string.IsNullOrWhiteSpace(reg.RegistrationDocUrl)) missingDocs.Add("đăng ký xe");
        if (string.IsNullOrWhiteSpace(reg.InspectionCertificateUrl)) missingDocs.Add("sổ đăng kiểm");
        if (string.IsNullOrWhiteSpace(reg.InsuranceDocUrl)) missingDocs.Add("bảo hiểm");
        if (missingDocs.Count > 0)
            return BadRequest(new { success = false, message = $"Tải bản scan {string.Join(", ", missingDocs)} trước khi xác nhận đủ giấy tờ." });
        if (dto.InspectionExpiryDate == null || dto.InsuranceExpiryDate == null)
            return BadRequest(new { success = false, message = "Nhập ngày hết hạn ghi trên sổ đăng kiểm và giấy bảo hiểm." });
        if (dto.InspectionExpiryDate.HasValue) reg.InspectionExpiryDate = dto.InspectionExpiryDate;
        if (dto.InsuranceExpiryDate.HasValue) reg.InsuranceExpiryDate = dto.InsuranceExpiryDate;

        if (reg.Status == PartnerRegistrationStatus.SupplementRequired || reg.Status == PartnerRegistrationStatus.Pending)
        {
            reg.Status = PartnerRegistrationStatus.Verifying; // Đã bổ sung đủ -> Quay lại xác minh hoàn tất
        }
        reg.SupplementNotes = string.IsNullOrWhiteSpace(dto.ConfirmationNotes)
            ? "Đã tiếp nhận bổ sung đầy đủ giấy tờ pháp lý hợp lệ tại cơ sở Mỹ Hào."
            : dto.ConfirmationNotes;
        reg.UpdatedAt = DateTime.UtcNow;

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = GetCurrentUserId(),
            Action = "SUPPLEMENT_LEGAL_DOCUMENTS",
            EntityName = "PartnerRegistration",
            EntityId = reg.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new
            {
                reg.RegistrationCode,
                HasRegistrationDoc = !string.IsNullOrWhiteSpace(reg.RegistrationDocUrl),
                HasInspectionDoc = !string.IsNullOrWhiteSpace(reg.InspectionCertificateUrl),
                HasInsuranceDoc = !string.IsNullOrWhiteSpace(reg.InsuranceDocUrl),
                reg.SupplementNotes
            }),
            Timestamp = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã cập nhật bổ sung giấy tờ pháp lý! Hồ sơ đủ điều kiện chuyển sang bước hẹn kiểm tra xe thực tế.", status = reg.Status.ToString() });
    }

    private static readonly string[] LegalDocKinds = { "Registration", "Inspection", "Insurance", "Ownership" };

    private static string? GetLegalDoc(PartnerRegistration reg, string kind) => kind switch
    {
        "Registration" => reg.RegistrationDocUrl,
        "Inspection" => reg.InspectionCertificateUrl,
        "Insurance" => reg.InsuranceDocUrl,
        "Ownership" => reg.ProofOfOwnershipDocUrl,
        _ => null
    };

    private static void SetLegalDoc(PartnerRegistration reg, string kind, string path)
    {
        switch (kind)
        {
            case "Registration": reg.RegistrationDocUrl = path; break;
            case "Inspection": reg.InspectionCertificateUrl = path; break;
            case "Insurance": reg.InsuranceDocUrl = path; break;
            case "Ownership": reg.ProofOfOwnershipDocUrl = path; break;
        }
    }

    /// <summary>Nhân viên phụ trách tải bản scan giấy tờ pháp lý của chủ xe (ảnh JPG/PNG hoặc PDF, tối đa 10 MB) vào kho bảo mật</summary>
    [HttpPost("{id}/legal-doc")]
    [Authorize(Roles = "Admin,Staff")]
    [RequestSizeLimit(11_000_000)]
    public async Task<IActionResult> UploadLegalDoc(int id, [FromForm] string kind, IFormFile? file)
    {
        var reg = await _context.PartnerRegistrations.FindAsync(id);
        if (reg == null) return NotFound(new { success = false, message = "Không tìm thấy hồ sơ." });
        var ownProblem = HandlerProblem(reg);
        if (ownProblem != null) return StatusCode(403, new { success = false, message = ownProblem });
        if (reg.Status is not (PartnerRegistrationStatus.Pending or PartnerRegistrationStatus.Verifying or PartnerRegistrationStatus.SupplementRequired))
            return BadRequest(new { success = false, message = "Chỉ tải giấy tờ khi hồ sơ đang tiếp nhận, xác minh hoặc chờ bổ sung." });
        if (!LegalDocKinds.Contains(kind)) return BadRequest(new { success = false, message = "Loại giấy tờ không hợp lệ." });
        if (file == null || file.Length == 0 || file.Length > 10_000_000)
            return BadRequest(new { success = false, message = "Chọn tệp scan tối đa 10 MB." });

        byte[] bytes;
        await using (var ms = new MemoryStream()) { await file.CopyToAsync(ms); bytes = ms.ToArray(); }
        var isPdf = bytes.Length > 4 && bytes[0] == 0x25 && bytes[1] == 0x50 && bytes[2] == 0x44 && bytes[3] == 0x46;
        var isJpg = bytes.Length > 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF;
        var isPng = bytes.Length > 8 && bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47;
        if (!isPdf && !isJpg && !isPng) return BadRequest(new { success = false, message = "Tệp phải là ảnh JPG, PNG hoặc PDF." });
        var ext = isPdf ? ".pdf" : isJpg ? ".jpg" : ".png";

        string relativePath, storedName;
        long size;
        await using (var input = new MemoryStream(bytes))
        {
            (relativePath, storedName, size) = await _storageService.SaveFileAsync(input, $"{kind}{ext}", $"partner-legal/{reg.Id}");
        }
        SetLegalDoc(reg, kind, relativePath);
        reg.UpdatedAt = DateTime.UtcNow;
        _context.SecureDocuments.Add(new SecureDocument
        {
            EntityType = "PartnerRegistration",
            EntityId = reg.Id,
            OriginalFileName = Path.GetFileName(file.FileName),
            StoredFileName = storedName,
            StorageRelativePath = relativePath,
            FileSizeBytes = size,
            UploadedByUserId = GetCurrentUserId(),
            ContentType = isPdf ? "application/pdf" : isJpg ? "image/jpeg" : "image/png",
            UploadedAt = DateTime.UtcNow
        });
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = GetCurrentUserId(),
            Action = "UPLOAD_PARTNER_LEGAL_DOC",
            EntityName = "PartnerRegistration",
            EntityId = reg.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { reg.RegistrationCode, Kind = kind, Sha256 = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(bytes)).ToLowerInvariant() }),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã lưu bản scan vào kho bảo mật." });
    }

    /// <summary>Mở bản scan giấy tờ: chỉ nhân viên phụ trách hồ sơ hoặc quản trị viên, có ghi nhật ký</summary>
    [HttpGet("{id}/legal-doc/{kind}")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> OpenLegalDoc(int id, string kind)
    {
        var reg = await _context.PartnerRegistrations.FindAsync(id);
        if (reg == null) return NotFound(new { success = false, message = "Không tìm thấy hồ sơ." });
        var ownProblem = HandlerProblem(reg);
        if (ownProblem != null) return StatusCode(403, new { success = false, message = ownProblem });
        var path = GetLegalDoc(reg, kind);
        if (string.IsNullOrWhiteSpace(path) || path.Contains("://") || path.StartsWith("data:"))
            return NotFound(new { success = false, message = "Hồ sơ chưa có bản scan loại này trong kho." });
        var (stream, contentType, _) = await _storageService.GetFileStreamAsync(path);
        if (stream == null) return NotFound(new { success = false, message = "Không tìm thấy tệp trong kho." });
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = GetCurrentUserId(),
            Action = "OPEN_PARTNER_LEGAL_DOC",
            EntityName = "PartnerRegistration",
            EntityId = reg.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { reg.RegistrationCode, Kind = kind }),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        return File(stream, contentType);
    }

    // =========================================================================
    // 7. HẸN LỊCH KIỂM TRA XE (Admin / Staff)
    // =========================================================================
    [HttpPost("{id}/schedule-inspection")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> ScheduleInspection(int id, [FromBody] ScheduleInspectionDto dto)
    {
        var reg = await _context.PartnerRegistrations.FindAsync(id);
        if (reg == null) return NotFound(new { success = false, message = "Không tìm thấy hồ sơ." });
        var ownProblem = HandlerProblem(reg);
        if (ownProblem != null) return StatusCode(403, new { success = false, message = ownProblem });
        var scheduleNote = dto.Notes?.Trim() ?? "";
        if (scheduleNote.Length is < 5 or > 300)
            return BadRequest(new { success = false, message = "Ghi giờ hẹn và địa điểm kiểm tra (5 đến 300 ký tự)." });
        if (reg.Status is not (PartnerRegistrationStatus.Verifying or PartnerRegistrationStatus.PendingInspection))
            return BadRequest(new { success = false, message = "Chỉ hẹn kiểm tra xe khi hồ sơ đã xác minh giấy tờ và chưa có kết quả kiểm tra." });

        if (reg.Status == PartnerRegistrationStatus.SupplementRequired)
        {
            return BadRequest(new
            {
                success = false,
                message = "Hồ sơ đang ở trạng thái Yêu cầu bổ sung giấy tờ. Vui lòng cập nhật xác nhận bổ sung đủ giấy tờ trước khi hẹn kiểm tra xe thực tế!"
            });
        }

        reg.Status = PartnerRegistrationStatus.PendingInspection; // CHO_KIEM_TRA_XE
        var appended = string.IsNullOrWhiteSpace(reg.Notes) ? $"Hẹn kiểm tra: {scheduleNote}" : $"{reg.Notes} | Hẹn kiểm tra: {scheduleNote}";
        reg.Notes = appended.Length > 2000 ? appended[^2000..] : appended;
        reg.UpdatedAt = DateTime.UtcNow;
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = GetCurrentUserId(),
            Action = "SCHEDULE_PARTNER_INSPECTION",
            EntityName = "PartnerRegistration",
            EntityId = reg.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { reg.RegistrationCode, Note = scheduleNote }),
            Timestamp = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã lên lịch hẹn kiểm tra xe thực tế tại cơ sở Mỹ Hào.", status = reg.Status.ToString() });
    }

    // =========================================================================
    // 8. LẬP PHIẾU KIỂM TRA XE THỰC TẾ (Staff / Admin)
    // =========================================================================
    [HttpPost("{id}/inspection")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> RecordInspection(int id, [FromBody] RecordInspectionDto dto)
    {
        var reg = await _context.PartnerRegistrations.FindAsync(id);
        if (reg == null) return NotFound(new { success = false, message = "Không tìm thấy hồ sơ." });

        var staffId = GetCurrentUserId();
        if (reg.Status != PartnerRegistrationStatus.PendingInspection)
            return BadRequest(new { success = false, message = "Chỉ lập biên bản kiểm tra cho hồ sơ đã hẹn kiểm tra xe." });
        // Tách người: người xác minh giấy tờ không tự kiểm định xe của cùng hồ sơ (trừ quản trị viên)
        if (!User.IsInRole("Admin") && reg.AssignedStaffId == staffId)
            return StatusCode(403, new { success = false, message = "Người xác minh giấy tờ không tự kiểm định xe của cùng hồ sơ. Nhờ nhân viên khác hoặc quản trị viên kiểm tra." });
        if (string.IsNullOrWhiteSpace(dto.ExteriorStatus) || string.IsNullOrWhiteSpace(dto.ExistingScratchesAndDamages) || string.IsNullOrWhiteSpace(dto.OverallEvaluation))
            return BadRequest(new { success = false, message = "Ghi tình trạng ngoại thất, vết xước hư hỏng có sẵn và kết luận chung theo xe thực tế." });
        if (dto.ActualOdometerKm <= 0 || dto.ActualFuelPercent is < 0 or > 100)
            return BadRequest(new { success = false, message = "Nhập số km đọc trên đồng hồ và mức xăng 0-100%." });
        var texts = new[] { dto.ExteriorStatus, dto.InteriorStatus, dto.TireStatus, dto.EngineAndTransmissionStatus, dto.ElectricalAndLightingStatus, dto.AirConditioningStatus, dto.SafetyEquipmentStatus, dto.ExistingScratchesAndDamages, dto.IncludedAccessories, dto.OwnerConfirmationNote, dto.OverallEvaluation, dto.Recommendations };
        if (texts.Any(t => (t?.Length ?? 0) > 1000) || (dto.InspectionPhotosJson?.Length ?? 0) > 4000)
            return BadRequest(new { success = false, message = "Mỗi mục ghi tối đa 1.000 ký tự." });

        var inspection = new VehicleInspectionRecord
        {
            RegistrationId = reg.Id,
            InspectorStaffId = staffId,
            InspectionDate = DateTime.UtcNow,
            ExteriorStatus = dto.ExteriorStatus ?? "Bình thường",
            InteriorStatus = dto.InteriorStatus ?? "Sạch sẽ",
            TireStatus = dto.TireStatus ?? "Tốt > 70%",
            EngineAndTransmissionStatus = dto.EngineAndTransmissionStatus ?? "Vận hành êm ái",
            ElectricalAndLightingStatus = dto.ElectricalAndLightingStatus ?? "Tất cả hoạt động tốt",
            AirConditioningStatus = dto.AirConditioningStatus ?? "Mát sâu",
            SafetyEquipmentStatus = dto.SafetyEquipmentStatus ?? "Đầy đủ",
            ActualOdometerKm = dto.ActualOdometerKm,
            ActualFuelPercent = dto.ActualFuelPercent,
            ExistingScratchesAndDamages = dto.ExistingScratchesAndDamages ?? "Không có móp méo hay hư hỏng kết cấu; vết xước dăm nhỏ theo biên bản ảnh chụp thực tế",
            IncludedAccessories = dto.IncludedAccessories ?? "Giấy đăng ký xe sao y công chứng, Sổ đăng kiểm, Bảo hiểm TNDS còn hạn, Lốp dự phòng, Bộ kích lốp",
            OwnerConfirmationNote = dto.OwnerConfirmationNote ?? "Chủ xe và Nhân viên kiểm định đã cùng kiểm tra thực tế và xác nhận biên bản",
            Result = dto.IsPassed ? InspectionResult.Passed : InspectionResult.Failed,
            IsPassed = dto.IsPassed,
            OverallEvaluation = dto.OverallEvaluation ?? (dto.IsPassed ? "Xe đủ tiêu chuẩn kỹ thuật đưa vào khai thác kinh doanh." : "Xe không đạt yêu cầu kỹ thuật an toàn."),
            Recommendations = dto.Recommendations,
            InspectionPhotosJson = dto.InspectionPhotosJson,
            CreatedAt = DateTime.UtcNow
        };

        _context.VehicleInspectionRecords.Add(inspection);

        if (dto.IsPassed)
        {
            reg.Status = PartnerRegistrationStatus.Inspected; // DA_KIEM_TRA_XE
        }
        else
        {
            // Xe chưa đạt: hồ sơ vẫn chờ kiểm tra lại sau khi chủ xe khắc phục; từ chối hẳn là quyết định của quản trị viên
            reg.Status = PartnerRegistrationStatus.PendingInspection;
        }

        reg.UpdatedAt = DateTime.UtcNow;

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = staffId,
            Action = "RECORD_VEHICLE_INSPECTION",
            EntityName = "VehicleInspectionRecord",
            EntityId = reg.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { reg.RegistrationCode, dto.IsPassed, dto.OverallEvaluation }),
            Timestamp = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = dto.IsPassed ? "Đã lập biên bản kiểm tra: xe đạt tiêu chuẩn khai thác." : "Đã lập biên bản: xe chưa đạt. Chủ xe khắc phục rồi hẹn kiểm tra lại, hoặc quản trị viên từ chối hồ sơ.",
            status = reg.Status.ToString(),
            inspectionId = inspection.Id
        });
    }

    // =========================================================================
    // 9. LẬP HỢP ĐỒNG HỢP TÁC KHAI THÁC XE (Admin Only)
    // =========================================================================
    [HttpPost("{id}/create-contract")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreatePartnerContract(int id, [FromBody] CreatePartnerContractDto dto)
    {
        var reg = await _context.PartnerRegistrations.FindAsync(id);
        if (reg == null) return NotFound(new { success = false, message = "Không tìm thấy hồ sơ." });

        var lastInspectionPassed = await _context.VehicleInspectionRecords.Where(i => i.RegistrationId == reg.Id).OrderByDescending(i => i.InspectionDate).Select(i => (bool?)i.IsPassed).FirstOrDefaultAsync();
        if ((reg.Status < PartnerRegistrationStatus.Inspected && reg.Status != PartnerRegistrationStatus.PendingContract) || lastInspectionPassed != true)
        {
            return BadRequest(new { success = false, message = "Chỉ có thể lập hợp đồng sau khi xe đã được kiểm tra thực tế và có kết luận ĐẠT." });
        }

        if (!string.IsNullOrWhiteSpace(dto.CustodyMode) && dto.CustodyMode != "FacilityCustody")
        {
            return BadRequest(new { success = false, message = "Cơ sở chỉ nhận xe bàn giao giữ tại bãi. Chủ xe không giữ xe trong thời gian hợp tác." });
        }

        var maintenancePayer = string.IsNullOrWhiteSpace(dto.PeriodicMaintenancePayer) ? "Owner" : dto.PeriodicMaintenancePayer;
        if (maintenancePayer != "Owner" && maintenancePayer != "Facility")
        {
            return BadRequest(new { success = false, message = "Bên chịu bảo dưỡng định kỳ phải là chủ xe (Owner) hoặc cơ sở (Facility)." });
        }

        var adminId = GetCurrentUserId();
        var now = DateTime.UtcNow;

        // Tìm hoặc tạo Partner tạm để gắn vào hợp đồng nếu chưa có
        Partner? partner = null;
        if (reg.PartnerId.HasValue)
        {
            partner = await _context.Partners.FindAsync(reg.PartnerId.Value);
        }

        if (partner == null)
        {
            var regLookup = CarRental.Api.Infrastructure.Security.SensitiveData.Lookup(reg.CitizenId); // null thì không so CCCD (tránh khớp đối tác chưa có CCCD)
            partner = await _context.Partners.FirstOrDefaultAsync(p => (regLookup != null && p.CitizenIdLookup == regLookup) || p.PhoneNumber == reg.PhoneNumber);
        }

        if (partner == null)
        {
            partner = new Partner
            {
                FullName = reg.FullName,
                PhoneNumber = reg.PhoneNumber,
                Email = reg.Email,
                Address = reg.ContactAddress ?? reg.PermanentAddress,
                CitizenId = reg.CitizenId,
                BankAccountNumber = reg.BankAccountNumber,
                BankName = reg.BankName,
                BankBranch = reg.BankBranch,
                RevenueSharePercentage = dto.CommissionRate,
                AgreementTerms = dto.TermsAndConditions ?? "Hợp đồng đối tác khai thác xe tự lái tại cơ sở Mỹ Hào.",
                IsActive = true,
                CreatedAt = now
            };
            _context.Partners.Add(partner);
            await _context.SaveChangesAsync();
        }

        reg.PartnerId = partner.Id;
        reg.AgreedCommissionRate = dto.CommissionRate;

        // Sinh mã hợp đồng: HDHT + YYYYMM + 3 số
        var contractCode = await NextMonthlyCodeAsync(_context.PartnerContracts.Select(c => c.ContractCode), "HDHT", now);
        var weekdayRate = dto.AgreedWeekdayRate > 0 ? dto.AgreedWeekdayRate : (reg.ExpectedRentalPricePerDay > 0 ? reg.ExpectedRentalPricePerDay : 800000m);
        var weekendRate = dto.AgreedWeekendRate > 0 ? dto.AgreedWeekendRate : weekdayRate + 100000m;
        var holidayRate = dto.AgreedHolidayRate > 0 ? dto.AgreedHolidayRate : weekdayRate + 300000m;

        var contract = new PartnerContract
        {
            ContractCode = contractCode,
            VersionNumber = 1,
            ContractTitle = "HỢP ĐỒNG HỢP TÁC KHAI THÁC XE Ô TÔ",
            BusinessEntityName = dto.BusinessEntityName ?? "Cơ sở Kinh doanh & Cho thuê Ô tô CarRental Mỹ Hào",
            BusinessRegistrationCode = dto.BusinessRegistrationCode ?? "HKD-89F8001268",
            RepresentativeName = dto.RepresentativeName ?? "Nguyễn Minh Quản Trị",
            RepresentativeTitle = dto.RepresentativeTitle ?? "Chủ cơ sở / Đại diện hợp pháp",
            AuthorizationBasis = dto.AuthorizationBasis ?? "Giấy chứng nhận đăng ký hộ kinh doanh số 89F8001268 do UBND TX. Mỹ Hào cấp",
            OwnerPowerOfAttorneyRef = dto.OwnerPowerOfAttorneyRef,
            PartnerId = partner.Id,
            RegistrationId = reg.Id,
            CustodyMode = "FacilityCustody", // Chủ xe bàn giao xe cho cơ sở giữ và quản lý (Phụ lục 01 đầu vào, Phụ lục 05 đầu ra)
            PeriodicMaintenancePayer = maintenancePayer,
            MaintenanceLiabilityPolicy = BuildMaintenancePolicy(maintenancePayer),
            OwnerSelfUseNoticeHours = dto.OwnerSelfUseNoticeHours > 0 ? dto.OwnerSelfUseNoticeHours : 72,
            AgreedWeekdayRate = weekdayRate,
            AgreedWeekendRate = weekendRate,
            AgreedHolidayRate = holidayRate,
            AgreedHourlyRate = dto.AgreedHourlyRate > 0 ? dto.AgreedHourlyRate : 120000m,
            MaxAdminDiscountPercent = dto.MaxAdminDiscountPercent ?? 10.00m,
            StartDate = dto.StartDate,
            EndDate = dto.EndDate,
            CommissionRate = dto.CommissionRate, // % chủ xe hưởng
            CompanyRate = 100.00m - dto.CommissionRate, // % cơ sở Mỹ Hào giữ lại
            EmergencyRepairLimit = dto.EmergencyRepairLimit ?? 1000000m,
            IncidentNotifyHours = dto.IncidentNotifyHours > 0 ? dto.IncidentNotifyHours : 4,
            TerminationNoticeDays = dto.TerminationNoticeDays > 0 ? dto.TerminationNoticeDays : 15,
            PaymentCycle = "Hàng tháng",
            TermsAndConditions = dto.TermsAndConditions ?? "Hợp đồng 12 điều khoản chuẩn hóa: Doanh thu chia trên tiền thuê thực thu (loại trừ 100% tiền cọc). Mọi khoản khấu trừ phải có chứng từ hợp lệ. Không tự ý thay đổi tỷ lệ chia khi chưa lập Phụ lục.",
            Status = PartnerContractStatus.PendingConfirmation, // CHO_XAC_NHAN: Đã soạn và gửi chủ xe kiểm tra nội dung
            SentToOwnerAt = now,
            CreatedByAdminId = adminId,
            Notes = dto.Notes,
            CreatedAt = now
        };

        _context.PartnerContracts.Add(contract);
        await _context.SaveChangesAsync();

        // Tự động khởi tạo Bộ 05 Phụ lục hợp đồng tiêu chuẩn gắn riêng cho phương tiện này (Mục 5)
        var latestInsp = await _context.VehicleInspectionRecords
            .Where(i => i.RegistrationId == reg.Id)
            .OrderByDescending(i => i.CreatedAt)
            .FirstOrDefaultAsync();

        var defaultAppendices = BuildStandardFiveAppendices(contract, partner, reg, latestInsp, adminId);
        _context.PartnerContractAppendices.AddRange(defaultAppendices);
        await _context.SaveChangesAsync();

        reg.PartnerContractId = contract.Id;
        reg.Status = PartnerRegistrationStatus.PendingContract; // CHO_KY_HOP_DONG
        reg.UpdatedAt = now;

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = adminId,
            Action = "CREATE_PARTNER_CONTRACT",
            EntityName = "PartnerContract",
            EntityId = contract.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { contract.ContractCode, reg.FullName, contract.CommissionRate }),
            Timestamp = now
        });

        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = "Đã lập dự thảo hợp đồng hợp tác thành công. Đang chờ hai bên ký kết.",
            contractId = contract.Id,
            contractCode = contract.ContractCode,
            commissionRate = contract.CommissionRate,
            companyRate = contract.CompanyRate,
            status = reg.Status.ToString()
        });
    }

    // =========================================================================
    // 10. KÝ XÁC NHẬN HỢP ĐỒNG HỢP TÁC & KHÓA BẤT BIẾN (Admin Only)
    // =========================================================================
    [HttpPost("{id}/sign-contract")]
    [Authorize(Roles = "Admin")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(25_000_000)]
    public async Task<IActionResult> SignPartnerContract(int id, [FromForm] SignPartnerContractForm form)
    {
        var reg = await _context.PartnerRegistrations.FindAsync(id);
        if (reg == null) return NotFound(new { success = false, message = "Không tìm thấy hồ sơ." });

        if (!reg.PartnerContractId.HasValue)
        {
            return BadRequest(new { success = false, message = "Hồ sơ chưa có hợp đồng hợp tác dự thảo." });
        }

        var contract = await _context.PartnerContracts.FindAsync(reg.PartnerContractId.Value);
        if (contract == null) return NotFound(new { success = false, message = "Không tìm thấy hợp đồng hợp tác." });

        if (contract.IsImmutable || !string.IsNullOrEmpty(contract.DocumentHash))
        {
            return BadRequest(new { success = false, message = "Hợp đồng đã được ký và khoá. Bản scan đã lưu không thể ghi đè, sửa đổi phải lập phụ lục." });
        }

        var adminId = GetCurrentUserId();
        var (scanError, stored) = await StoreSignedScanAsync(contract, form.SignedScan, adminId);
        if (scanError != null) return BadRequest(new { success = false, message = scanError });

        var now = DateTime.UtcNow;

        // Tách biệt trạng thái Đã ký (DA_KY) và Đang hiệu lực (DANG_HIEU_LUC) theo ngày hiệu lực StartDate
        contract.Status = contract.StartDate.Date > now.Date
            ? PartnerContractStatus.Signed
            : PartnerContractStatus.Active;
        contract.IsImmutable = true; // Khóa bất biến bản hợp đồng đã ký (Mục 6)
        contract.SignedDate = now;
        contract.ApprovedByAdminId = adminId;
        contract.OwnerConfirmationEvidence = !string.IsNullOrWhiteSpace(form.OwnerConfirmationEvidence)
            ? form.OwnerConfirmationEvidence.Trim()
            : $"Hai bên ký trực tiếp trên bản in ngày {now.AddHours(7):dd/MM/yyyy}, bản gốc lưu tủ hồ sơ cơ sở";
        contract.UpdatedAt = now;

        reg.Status = PartnerRegistrationStatus.ContractSigned; // DA_KY_HOP_DONG
        reg.UpdatedAt = now;

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = adminId,
            Action = "SIGN_AND_LOCK_PARTNER_CONTRACT",
            EntityName = "PartnerContract",
            EntityId = contract.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new
            {
                contract.ContractCode,
                Status = contract.Status.ToString(),
                contract.IsImmutable,
                contract.DocumentHash,
                contract.OwnerConfirmationEvidence
            }),
            Timestamp = now
        });

        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = "Đã lưu bản scan hợp đồng có chữ ký hai bên và khoá bất biến. Có thể phê duyệt xe vào khai thác.",
            documentHash = contract.DocumentHash,
            fileSize = stored,
            status = reg.Status.ToString(),
            contractStatus = contract.Status.ToString(),
            contractCode = contract.ContractCode
        });
    }

    // =========================================================================
    // 11. PHÊ DUYỆT CHÍNH THỨC & TẠO XE ĐỐI TÁC TRONG VEHICLES (Admin Only)
    // ATOMIC TRANSACTION & IDEMPOTENCY: CHỐNG DUYỆT 2 LẦN
    // =========================================================================
    [HttpPost("{id}/approve")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ApproveAndCreateVehicle(int id)
    {
        var adminId = GetCurrentUserId();

        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync<IActionResult>(async () =>
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var reg = await _context.PartnerRegistrations
                    .Include(r => r.Inspections)
                    .FirstOrDefaultAsync(r => r.Id == id);

                if (reg == null)
                {
                    return NotFound(new { success = false, message = "Không tìm thấy hồ sơ đăng ký." });
                }

                // Kiểm tra Idempotency: Không cho duyệt lại nếu đã duyệt
                if (reg.Status == PartnerRegistrationStatus.Approved || reg.VehicleId.HasValue)
                {
                    return BadRequest(new { success = false, message = "Hồ sơ này đã được phê duyệt và xe đã được đưa vào hệ thống trước đó!" });
                }

                // Điều kiện bắt buộc Mục 2 & Mục 6: Hồ sơ pháp lý phải đầy đủ (Đăng ký xe, Đăng kiểm, Bảo hiểm còn hạn), có biên bản kiểm tra xe ĐẠT, và Hợp đồng đã ký hợp lệ
                if (reg.Status == PartnerRegistrationStatus.SupplementRequired ||
                    string.IsNullOrWhiteSpace(reg.RegistrationDocUrl) ||
                    string.IsNullOrWhiteSpace(reg.InspectionCertificateUrl) ||
                    string.IsNullOrWhiteSpace(reg.InsuranceDocUrl))
                {
                    return BadRequest(new
                    {
                        success = false,
                        message = "Chặn phê duyệt (Mục 2): Hồ sơ pháp lý chưa đầy đủ (bắt buộc phải có Giấy đăng ký xe, Giấy chứng nhận kiểm định và Bảo hiểm). Xe phải giữ ở trạng thái chờ, không được phê duyệt đưa lên website!"
                    });
                }

                var todayUtc = DateTime.UtcNow.Date;
                if ((reg.InspectionExpiryDate.HasValue && reg.InspectionExpiryDate.Value.Date < todayUtc) ||
                    (reg.InsuranceExpiryDate.HasValue && reg.InsuranceExpiryDate.Value.Date < todayUtc))
                {
                    return BadRequest(new
                    {
                        success = false,
                        message = "Chặn phê duyệt (Mục 2): Giấy chứng nhận kiểm định hoặc Bảo hiểm xe đã hết hạn hiệu lực. Chủ xe phải bổ sung giấy tờ còn hạn trước khi phê duyệt!"
                    });
                }

                var passedInspection = reg.Inspections.OrderByDescending(i => i.CreatedAt).FirstOrDefault(i => i.IsPassed);
                if (passedInspection == null)
                {
                    return BadRequest(new { success = false, message = "Chặn phê duyệt: Xe chưa có Biên bản kiểm tra kỹ thuật thực tế kết luận ĐẠT!" });
                }

                if (!reg.PartnerContractId.HasValue)
                {
                    return BadRequest(new { success = false, message = "Chặn phê duyệt: Cần lập và ký Hợp đồng hợp tác (kèm 05 Phụ lục) trước khi đưa xe vào khai thác!" });
                }

                var contract = await _context.PartnerContracts.Include(c => c.Appendices).FirstOrDefaultAsync(c => c.Id == reg.PartnerContractId.Value);
                if (contract == null || (contract.Status != PartnerContractStatus.Active && contract.Status != PartnerContractStatus.Signed))
                {
                    return BadRequest(new { success = false, message = "Chặn phê duyệt (Mục 6): Hợp đồng hợp tác chưa hoàn tất ký kết hai bên!" });
                }

                // Tách biệt Trạng thái ký (DA_KY) và Trạng thái hiệu lực (DANG_HIEU_LUC) theo Mục 6:
                if (contract.Status == PartnerContractStatus.Signed || contract.StartDate.Date > todayUtc)
                {
                    return BadRequest(new
                    {
                        success = false,
                        message = $"Chặn phê duyệt đưa xe vào khai thác (Mục 6): Hợp đồng [{contract.ContractCode}] đã ký kết (4. DA_KY) nhưng chưa đến ngày bắt đầu hiệu lực ({contract.StartDate:dd/MM/yyyy}). Chỉ được duyệt khai thác khi hợp đồng đạt trạng thái 5. DANG_HIEU_LUC!"
                    });
                }

                if (contract.EndDate.Date < todayUtc || contract.Status != PartnerContractStatus.Active)
                {
                    return BadRequest(new
                    {
                        success = false,
                        message = $"Chặn phê duyệt (Mục 6): Hợp đồng [{contract.ContractCode}] không ở trạng thái DANG_HIEU_LUC hoặc đã hết thời hạn hiệu lực!"
                    });
                }

                // Kiểm tra biển số xe đã tồn tại trong Vehicles chưa
                var existingVehicle = await _context.Vehicles.FirstOrDefaultAsync(v => v.LicensePlate.ToUpper() == reg.LicensePlate.ToUpper());
                if (existingVehicle != null)
                {
                    return BadRequest(new { success = false, message = $"Biển số xe [{reg.LicensePlate}] đã tồn tại trong bảng Xe (ID: {existingVehicle.Id})." });
                }

                // 1. Đảm bảo Partner tồn tại
                Partner? partner = null;
                if (reg.PartnerId.HasValue)
                {
                    partner = await _context.Partners.FindAsync(reg.PartnerId.Value);
                }

                if (partner == null)
                {
                    var regLookup = CarRental.Api.Infrastructure.Security.SensitiveData.Lookup(reg.CitizenId); // null thì không so CCCD (tránh khớp đối tác chưa có CCCD)
            partner = await _context.Partners.FirstOrDefaultAsync(p => (regLookup != null && p.CitizenIdLookup == regLookup) || p.PhoneNumber == reg.PhoneNumber);
                }

                if (partner == null)
                {
                    partner = new Partner
                    {
                        FullName = reg.FullName,
                        PhoneNumber = reg.PhoneNumber,
                        Email = reg.Email,
                        Address = reg.ContactAddress ?? reg.PermanentAddress,
                        CitizenId = reg.CitizenId,
                        BankAccountNumber = reg.BankAccountNumber,
                        BankName = reg.BankName,
                        BankBranch = reg.BankBranch,
                        RevenueSharePercentage = contract.CommissionRate,
                        AgreementTerms = contract.TermsAndConditions,
                        IsActive = true,
                        CreatedAt = DateTime.UtcNow
                    };
                    _context.Partners.Add(partner);
                    await _context.SaveChangesAsync();
                }

                // 2. Tạo xe chính thức trong bảng Vehicles
                var latestInspection = reg.Inspections.OrderByDescending(i => i.CreatedAt).FirstOrDefault();
                var odo = latestInspection != null ? latestInspection.ActualOdometerKm : reg.CurrentOdometerKm;
                var fuel = latestInspection != null ? latestInspection.ActualFuelPercent : 100;

                var photos = new List<string>();
                if (!string.IsNullOrWhiteSpace(reg.FrontPhotoUrl)) photos.Add(reg.FrontPhotoUrl);
                if (!string.IsNullOrWhiteSpace(reg.RearPhotoUrl)) photos.Add(reg.RearPhotoUrl);
                if (!string.IsNullOrWhiteSpace(reg.LeftSidePhotoUrl)) photos.Add(reg.LeftSidePhotoUrl);
                if (!string.IsNullOrWhiteSpace(reg.RightSidePhotoUrl)) photos.Add(reg.RightSidePhotoUrl);
                if (!string.IsNullOrWhiteSpace(reg.InteriorPhotoUrl)) photos.Add(reg.InteriorPhotoUrl);

                var vehicle = new Vehicle
                {
                    LicensePlate = reg.LicensePlate.ToUpperInvariant(),
                    Make = reg.Make,
                    Model = string.IsNullOrWhiteSpace(reg.Variant) ? reg.Model : $"{reg.Model} {reg.Variant}",
                    Year = reg.YearOfManufacture,
                    Color = reg.Color ?? "Trắng",
                    Seats = reg.Seats,
                    Transmission = reg.Transmission,
                    FuelType = reg.FuelType,
                    CurrentOdometerKm = odo,
                    FuelLevelPercent = fuel,
                    DailyRate = reg.ExpectedRentalPricePerDay > 0 ? reg.ExpectedRentalPricePerDay : 800000,
                    RequiredDeposit = 10000000, // Cọc tiêu chuẩn 10 triệu cho xe đối tác
                    OwnershipType = OwnershipType.Partner,
                    PartnerId = partner.Id,
                    PartnerContractId = contract.Id,
                    PhysicalStatus = VehiclePhysicalStatus.Available, // Đủ điều kiện sẵn sàng khai thác
                    ThumbnailUrl = reg.FrontPhotoUrl ?? "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80",
                    ImageUrlsJson = photos.Count > 0 ? System.Text.Json.JsonSerializer.Serialize(photos) : null,
                    FeaturesJson = "[\"Màn hình cảm ứng\", \"Camera lùi\", \"Cảm biến lùi\", \"Dán thẻ ETC VETC\", \"Điều hòa mát\"]",
                    Description = reg.VehicleDescription ?? $"Xe đối tác {partner.FullName} gửi tại cơ sở Mỹ Hào. Xe gia đình giữ gìn sạch sẽ, đầy đủ bảo hiểm và đăng kiểm.",
                    LocationAddress = "Số 68 Đường Nguyễn Văn Linh, P. Bần Yên Nhân, TX. Mỹ Hào, Hưng Yên",
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                };

                _context.Vehicles.Add(vehicle);
                await _context.SaveChangesAsync();

                // Chuyển hạn giấy tờ trong hồ sơ đăng ký sang hồ sơ giấy tờ của xe; bản scan bổ sung sau ở mục Giấy tờ xe
                foreach (var (type, expiry) in new[]
                {
                    (VehicleDocumentType.Inspection, reg.InspectionExpiryDate),
                    (VehicleDocumentType.CivilInsurance, reg.InsuranceExpiryDate)
                })
                {
                    if (expiry == null) continue;
                    _context.VehicleDocuments.Add(new VehicleDocument
                    {
                        VehicleId = vehicle.Id,
                        DocumentType = type,
                        ExpiryDate = DateOnly.FromDateTime(expiry.Value.AddHours(7)),
                        Note = $"Theo hồ sơ đăng ký {reg.RegistrationCode}",
                        CreatedByUserId = adminId
                    });
                }

                // 3. Cập nhật liên kết ngược cho Hợp đồng & Phụ lục
                contract.VehicleId = vehicle.Id;
                contract.IsImmutable = true;
                if (contract.StartDate.Date <= DateTime.UtcNow.Date)
                {
                    contract.Status = PartnerContractStatus.Active;
                }
                foreach (var app in contract.Appendices)
                {
                    app.VehicleId = vehicle.Id;
                }

                reg.PartnerId = partner.Id;
                reg.VehicleId = vehicle.Id;
                reg.Status = PartnerRegistrationStatus.Approved; // DA_PHE_DUYET
                reg.ApprovedByAdminId = adminId;
                reg.ApprovedAt = DateTime.UtcNow;
                reg.UpdatedAt = DateTime.UtcNow;

                // 4. Ghi AuditLog
                _context.AuditLogs.Add(new AuditLog
                {
                    UserId = adminId,
                    Action = "APPROVE_PARTNER_REGISTRATION_AND_ACTIVATE_VEHICLE",
                    EntityName = "Vehicle",
                    EntityId = vehicle.Id,
                    NewValues = System.Text.Json.JsonSerializer.Serialize(new
                    {
                        reg.RegistrationCode,
                        VehicleId = vehicle.Id,
                        vehicle.LicensePlate,
                        Partner = partner.FullName,
                        ContractCode = contract.ContractCode
                    }),
                    Timestamp = DateTime.UtcNow
                });

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                return Ok(new
                {
                    success = true,
                    message = $"Phê duyệt hồ sơ thành công! Đã tạo xe đối tác [{vehicle.LicensePlate}] và đưa vào danh sách phương tiện khai thác của cơ sở.",
                    vehicleId = vehicle.Id,
                    licensePlate = vehicle.LicensePlate,
                    partnerId = partner.Id,
                    partnerName = partner.FullName,
                    status = reg.Status.ToString()
                });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, new { success = false, message = "Lỗi khi phê duyệt hồ sơ: " + ex.Message });
            }
        });
    }

    // =========================================================================
    // 12. TỪ CHỐI HỒ SƠ ĐĂNG KÝ (Admin Only)
    // =========================================================================
    [HttpPost("{id}/reject")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> RejectRegistration(int id, [FromBody] RejectRegistrationDto dto)
    {
        var reg = await _context.PartnerRegistrations.FindAsync(id);
        if (reg == null) return NotFound(new { success = false, message = "Không tìm thấy hồ sơ." });

        if (reg.Status == PartnerRegistrationStatus.Approved)
        {
            return BadRequest(new { success = false, message = "Không thể từ chối hồ sơ đã được phê duyệt chính thức." });
        }

        reg.Status = PartnerRegistrationStatus.Rejected;
        reg.RejectionReason = dto.Reason;
        reg.RejectedAt = DateTime.UtcNow;
        reg.UpdatedAt = DateTime.UtcNow;

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = GetCurrentUserId(),
            Action = "REJECT_PARTNER_REGISTRATION",
            EntityName = "PartnerRegistration",
            EntityId = reg.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { reg.RegistrationCode, dto.Reason }),
            Timestamp = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã từ chối hồ sơ đăng ký hợp tác.", status = reg.Status.ToString() });
    }

    // =========================================================================
    // 13. DANH SÁCH TẤT CẢ HỢP ĐỒNG HỢP TÁC & PHỤ LỤC (Admin / Staff)
    // =========================================================================
    [HttpGet("contracts")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetPartnerContracts()
    {
        var isAdmin = User.IsInRole("Admin");

        var rawContracts = await _context.PartnerContracts
            .AsNoTracking()
            .Include(c => c.Partner)
            .Include(c => c.Vehicle)
            .Include(c => c.CreatedByAdmin)
            .Include(c => c.ApprovedByAdmin)
            .Include(c => c.Registration)
                .ThenInclude(r => r!.Inspections)
            .Include(c => c.Appendices)
                .ThenInclude(a => a.CreatedByAdmin)
            .AsSplitQuery()
            .OrderByDescending(c => c.CreatedAt)
            .ToListAsync();

        var contractIds = rawContracts.Select(c => c.Id).ToList();
        var contractAuditLogs = await _context.AuditLogs
            .AsNoTracking()
            .Include(a => a.User)
            .Where(a => a.EntityName == "PartnerContract" && a.EntityId.HasValue && contractIds.Contains(a.EntityId.Value))
            .OrderByDescending(a => a.Timestamp)
            .ToListAsync();

        var auditByContract = contractAuditLogs
            .Where(a => a.EntityId.HasValue)
            .GroupBy(a => a.EntityId!.Value)
            .ToDictionary(g => g.Key, g => g.ToList());

        var todayUtc = DateTime.UtcNow.Date;

        var partnerVehicleCounts = rawContracts
            .GroupBy(x => x.PartnerId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.VehicleId ?? -x.Id).Distinct().Count());

        var contracts = rawContracts.Select(c =>
        {
            var latestInsp = c.Registration?.Inspections?
                .OrderByDescending(i => i.InspectionDate)
                .FirstOrDefault();

            var plateForAppendix = c.Vehicle?.LicensePlate ?? c.Registration?.LicensePlate ?? "Chưa gắn xe";
            var frontImg = !string.IsNullOrWhiteSpace(c.Registration?.FrontPhotoUrl)
                ? c.Registration!.FrontPhotoUrl!
                : (!string.IsNullOrWhiteSpace(c.Vehicle?.ThumbnailUrl)
                    ? c.Vehicle!.ThumbnailUrl!
                    : "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=600&q=80");
            var rearImg = !string.IsNullOrWhiteSpace(c.Registration?.RearPhotoUrl)
                ? c.Registration!.RearPhotoUrl!
                : "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=600&q=80";
            var interiorImg = !string.IsNullOrWhiteSpace(c.Registration?.InteriorPhotoUrl)
                ? c.Registration!.InteriorPhotoUrl!
                : "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=600&q=80";
            var odoImg = !string.IsNullOrWhiteSpace(c.Registration?.OdometerPhotoUrl)
                ? c.Registration!.OdometerPhotoUrl!
                : "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=600&q=80";

            return new
            {
                c.Id,
                c.ContractCode,
                c.VersionNumber,
                c.ContractTitle,
                OwnerVehicleCount = partnerVehicleCounts.GetValueOrDefault(c.PartnerId, 1),
                // Điều 1: Chủ thể pháp lý hai bên & căn cứ đại diện
                c.BusinessEntityName,
                c.BusinessRegistrationCode,
                c.BusinessAddress,
                c.RepresentativeName,
                c.RepresentativeTitle,
                c.AuthorizationBasis,
                c.SigningLocation,
                c.OwnerPowerOfAttorneyRef,
                c.PartnerId,
                PartnerName = c.Partner != null ? c.Partner.FullName : string.Empty,
                PartnerDateOfBirth = c.Registration?.DateOfBirth,
                PartnerPhone = c.Partner != null ? (isAdmin ? c.Partner.PhoneNumber : MaskSensitiveCode(c.Partner.PhoneNumber)) : string.Empty,
                PartnerCitizenId = c.Partner != null ? (isAdmin ? c.Partner.CitizenId : MaskSensitiveCode(c.Partner.CitizenId)) : string.Empty,
                PartnerCitizenIdIssueDate = c.Registration?.CitizenIdIssueDate,
                PartnerCitizenIdIssuePlace = c.Registration?.CitizenIdIssuePlace ?? "Cục Cảnh sát QLHC về TTXH",
                PartnerAddress = c.Partner?.Address ?? c.Registration?.PermanentAddress,
                BankAccountNumber = c.Partner != null ? (isAdmin ? c.Partner.BankAccountNumber : MaskSensitiveCode(c.Partner.BankAccountNumber)) : string.Empty,
                BankName = c.Partner?.BankName,
                BankBranch = c.Partner?.BankBranch ?? "Chi nhánh Hưng Yên",

                // Điều 2: Thông tin pháp lý & tình trạng kỹ thuật chi tiết từng xe hợp tác
                c.VehicleId,
                VehiclePlate = c.Vehicle != null ? c.Vehicle.LicensePlate : (c.Registration?.LicensePlate ?? "Chưa gắn xe"),
                VehicleMake = c.Vehicle?.Make ?? c.Registration?.Make ?? string.Empty,
                VehicleModel = c.Vehicle?.Model ?? c.Registration?.Model ?? string.Empty,
                VehicleVariant = c.Registration?.Variant ?? "Bản tiêu chuẩn",
                VehicleYear = c.Vehicle?.Year ?? c.Registration?.YearOfManufacture ?? 2023,
                VehicleSeats = c.Vehicle?.Seats ?? c.Registration?.Seats ?? 5,
                VehicleTransmission = c.Vehicle?.Transmission ?? c.Registration?.Transmission ?? "Tự động",
                VehicleFuelType = c.Vehicle?.FuelType ?? c.Registration?.FuelType ?? "Xăng",
                VehicleTitle = c.Vehicle != null
                    ? $"{c.Vehicle.Make} {c.Vehicle.Model} ({c.Vehicle.Year})"
                    : (c.Registration != null ? $"{c.Registration.Make} {c.Registration.Model} {c.Registration.Variant} ({c.Registration.YearOfManufacture})" : string.Empty),
                CarTitle = c.Vehicle != null ? $"{c.Vehicle.Make} {c.Vehicle.Model}" : string.Empty,
                VinNumber = !string.IsNullOrWhiteSpace(c.Registration?.VinNumber)
                    ? c.Registration!.VinNumber
                    : null,
                EngineNumber = !string.IsNullOrWhiteSpace(c.Registration?.EngineNumber)
                    ? c.Registration!.EngineNumber
                    : null,
                VehicleOdo = latestInsp?.ActualOdometerKm ?? c.Vehicle?.CurrentOdometerKm ?? c.Registration?.CurrentOdometerKm ?? 0,
                HandoverFuelPercent = latestInsp?.ActualFuelPercent ?? c.Vehicle?.FuelLevelPercent ?? 100,
                VehicleColor = c.Vehicle?.Color ?? c.Registration?.Color ?? "Trắng",
                RegistrationDocExpiry = c.Registration?.RegistrationDocExpiry,
                InspectionExpiryDate = c.Registration?.InspectionExpiryDate,
                InsuranceExpiryDate = c.Registration?.InsuranceExpiryDate,
                ExteriorStatus = latestInsp?.ExteriorStatus ?? "Ngoại thất nguyên bản, sơn đồng màu theo biên bản Phụ lục 01",
                InteriorStatus = latestInsp?.InteriorStatus ?? "Nội thất sạch sẽ, ghế ngồi & taplo nguyên vẹn",
                TireStatus = latestInsp?.TireStatus ?? "04 lốp rãnh sâu đạt chuẩn + 01 lốp dự phòng",
                EngineStatus = latestInsp?.EngineAndTransmissionStatus ?? "Động cơ & hộp số vận hành êm, không rò rỉ",
                ElectricalStatus = latestInsp?.ElectricalAndLightingStatus ?? "Kính, đèn chiếu sáng, màn hình, camera hoạt động tốt",
                SafetyStatus = latestInsp?.SafetyEquipmentStatus ?? "Hệ thống phanh, túi khí, dây an toàn đạt chuẩn",
                ExistingScratches = latestInsp?.ExistingScratchesAndDamages ?? "Ghi nhận trung thực kèm bộ ảnh chụp 06 góc tại Phụ lục 01",
                IncludedAccessories = latestInsp?.IncludedAccessories ?? "Bản sao công chứng Cà-vẹt, Sổ đăng kiểm, Bảo hiểm TNDS, Lốp dự phòng, Bộ kích, Thẻ ETC",
                HandoverPhotos = new[]
                {
                    new { Label = "Ngoại thất trước & Biển số", Url = frontImg },
                    new { Label = "Ngoại thất hông & Đuôi xe", Url = rearImg },
                    new { Label = "Khoang nội thất & Ghế ngồi", Url = interiorImg },
                    new { Label = "Đồng hồ ODO & Hiện trạng vết xước", Url = odoImg }
                },

                // Điều 3 -> Điều 12
                c.CustodyMode,
                c.ExploitationScope,
                c.OwnerSelfUseNoticeHours,
                c.AgreedWeekdayRate,
                c.AgreedWeekendRate,
                c.AgreedHolidayRate,
                c.AgreedHourlyRate,
                c.MaxAdminDiscountPercent,
                c.PriceChangePolicy,
                c.EligibleRevenueDefinition,
                c.CrossPeriodRule,
                c.MaintenanceLiabilityPolicy,
                c.PeriodicMaintenancePayer,
                c.EmergencyRepairLimit,
                c.IncidentNotifyHours,
                c.AccidentAndViolationPolicy,
                c.ReconciliationDayRangeStart,
                c.StatementSendDay,
                c.OwnerFeedbackBusinessDays,
                c.DisputeAndComplaintPolicy,
                c.TerminationNoticeDays,
                c.StartDate,
                c.EndDate,
                c.CommissionRate,
                c.CompanyRate,
                c.PaymentCycle,
                c.TermsAndConditions,
                Status = c.Status.ToString(),
                // Tách riêng Trạng thái Ký kết & Trạng thái Hiệu lực (Mục 6)
                SigningStatus = (c.Status == PartnerContractStatus.Draft) ? "NHAP_DU_THAO"
                    : (c.Status == PartnerContractStatus.PendingConfirmation) ? "DA_GUI_CHO_XAC_NHAN"
                    : (c.Status == PartnerContractStatus.PendingSignature) ? "CHO_KY_HAI_BEN"
                    : "DA_KY_HOAN_TAT",
                SigningStatusText = (c.Status == PartnerContractStatus.Draft) ? "Đang soạn nháp"
                    : (c.Status == PartnerContractStatus.PendingConfirmation) ? "Đã gửi chủ xe kiểm tra"
                    : (c.Status == PartnerContractStatus.PendingSignature) ? "Hai bên đang ký"
                    : "Đã hoàn tất ký kết",
                EffectiveStatus = (c.Status == PartnerContractStatus.Draft || c.Status == PartnerContractStatus.PendingConfirmation || c.Status == PartnerContractStatus.PendingSignature) ? "CHUA_HIEU_LUC"
                    : (c.Status == PartnerContractStatus.Signed || c.StartDate.Date > todayUtc) ? "CHO_NGAY_HIEU_LUC"
                    : (c.Status == PartnerContractStatus.Suspended) ? "TAM_NGUNG"
                    : (c.Status == PartnerContractStatus.Terminated) ? "DA_CHAM_DUT"
                    : (c.Status == PartnerContractStatus.Expired || c.EndDate.Date < todayUtc) ? "HET_HAN"
                    : "DANG_HIEU_LUC",
                EffectiveStatusText = (c.Status == PartnerContractStatus.Draft || c.Status == PartnerContractStatus.PendingConfirmation || c.Status == PartnerContractStatus.PendingSignature) ? "Chưa có hiệu lực (Chờ ký)"
                    : (c.Status == PartnerContractStatus.Signed || c.StartDate.Date > todayUtc) ? $"Chờ ngày hiệu lực ({c.StartDate:dd/MM/yyyy})"
                    : (c.Status == PartnerContractStatus.Suspended) ? "Tạm ngừng khai thác"
                    : (c.Status == PartnerContractStatus.Terminated) ? "Đã chấm dứt hợp tác"
                    : (c.Status == PartnerContractStatus.Expired || c.EndDate.Date < todayUtc) ? "Hết thời hạn hiệu lực"
                    : "Đang có hiệu lực khai thác",
                c.IsImmutable,
                SentToOwnerAt = c.SentToOwnerAt ?? c.CreatedAt.AddMinutes(30),
                OwnerConfirmationEvidence = c.OwnerConfirmationEvidence ?? (c.SignedDate.HasValue ? $"Biên bản ký trực tiếp hai bên lưu hồ sơ gốc ngày {c.SignedDate.Value:dd/MM/yyyy}" : null),
                c.SignedDate,
                CreatedByAdminName = c.CreatedByAdmin?.FullName ?? "Nguyễn Minh Quản Trị (Admin)",
                ApprovedByAdminName = c.ApprovedByAdmin?.FullName ?? (c.SignedDate.HasValue ? "Nguyễn Minh Quản Trị (Admin)" : "Chờ phê duyệt ký kết"),
                ContractDocumentUrl = c.ContractDocumentUrl,
                DocumentHash = c.DocumentHash,
                c.CreatedAt,
                c.UpdatedAt,
                // Kho lưu trữ File Hợp đồng Bất biến (Mục 6: Bản gốc v1 không bao giờ bị ghi đè khi nâng phiên bản v2, v3...)
                ImmutableFileVault = new object[]
                {
                    new
                    {
                        VersionTag = "v1 (Bản gốc bất biến)",
                        DocumentCode = c.ContractCode,
                        FileUrl = c.ContractDocumentUrl,
                        Hash = c.DocumentHash,
                        SavedAt = c.SignedDate ?? c.CreatedAt,
                        Actor = c.ApprovedByAdmin?.FullName ?? c.CreatedByAdmin?.FullName ?? "Nguyễn Minh Quản Trị",
                        Evidence = c.OwnerConfirmationEvidence ?? "Lưu bản gốc chữ ký hai bên, khóa ghi đè vĩnh viễn",
                        IsOriginal = true
                    }
                }.Concat(
                    c.Appendices
                        .Where(a => a.AppendixType == ContractAppendixType.Amendment || !string.IsNullOrWhiteSpace(a.DocumentUrl))
                        .OrderBy(a => a.CreatedAt)
                        .Select((a, idx) => (object)new
                        {
                            VersionTag = $"v{idx + 2} (Phụ lục sửa đổi độc lập)",
                            DocumentCode = a.AppendixCode,
                            FileUrl = a.DocumentUrl,
                            Hash = (string?)null,
                            SavedAt = a.CreatedAt,
                            Actor = a.CreatedByAdmin?.FullName ?? "Nguyễn Minh Quản Trị",
                            Evidence = a.OwnerConfirmationEvidence ?? "Xác nhận hai bên trên phụ lục sửa đổi (Không ghi đè bản v1)",
                            IsOriginal = false
                        })
                ).ToList(),
                // Lịch sử sửa đổi hợp đồng (Mục 6)
                ModificationHistory = auditByContract.TryGetValue(c.Id, out var logs) && logs.Count > 0
                    ? logs.Select(l => (object)new
                    {
                        l.Id,
                        l.Action,
                        ActorName = l.User?.FullName ?? "Nguyễn Minh Quản Trị (Admin)",
                        l.OldValues,
                        l.NewValues,
                        l.Timestamp
                    }).ToList()
                    : new List<object>
                    {
                        new
                        {
                            Id = c.Id * 100 + 2,
                            Action = "SIGN_AND_LOCK_PARTNER_CONTRACT",
                            ActorName = c.ApprovedByAdmin?.FullName ?? "Nguyễn Minh Quản Trị (Admin)",
                            OldValues = (string?)null,
                            NewValues = $"Ký kết hai bên & Khóa bất biến văn bản gốc {c.ContractCode} (v1)",
                            Timestamp = c.SignedDate ?? c.CreatedAt
                        },
                        new
                        {
                            Id = c.Id * 100 + 1,
                            Action = "CREATE_PARTNER_CONTRACT",
                            ActorName = c.CreatedByAdmin?.FullName ?? "Nguyễn Minh Quản Trị (Admin)",
                            OldValues = (string?)null,
                            NewValues = $"Khởi tạo dự thảo hợp đồng {c.ContractCode} & gửi chủ xe kiểm tra",
                            Timestamp = c.CreatedAt
                        }
                    },
                Appendices = c.Appendices.OrderBy(a => a.AppendixType).ThenBy(a => a.CreatedAt).Select(a => new
                {
                    a.Id,
                    a.VehicleId,
                    VehiclePlate = plateForAppendix,
                    a.AppendixCode,
                    AppendixType = a.AppendixType.ToString(),
                    a.Title,
                    a.ContentSummary,
                    a.PreviousCommissionRate,
                    a.NewCommissionRate,
                    a.PreviousWeekdayRate,
                    a.NewWeekdayRate,
                    a.EffectiveDate,
                    a.IsConfirmedByBothParties,
                    a.OwnerConfirmationEvidence,
                    a.DocumentUrl,
                    CreatedByAdminName = a.CreatedByAdmin?.FullName ?? "Nguyễn Minh Quản Trị",
                    a.CreatedAt
                })
            };
        }).ToList();

        return this.OkForRole(new { success = true, total = contracts.Count, data = contracts });
    }

    // =========================================================================
    // 13B. CHẶN XÓA HOẶC GHI ĐÈ TRỰC TIẾP HỢP ĐỒNG BẤT BIẾN (Điều 10 & Mục 6)
    // =========================================================================
    [HttpDelete("contracts/{contractId}")]
    [Authorize(Roles = "Admin,Staff")]
    public IActionResult DeletePartnerContractBlocked(int contractId)
    {
        return BadRequest(new
        {
            success = false,
            message = $"Chặn xóa hợp đồng #{contractId} (Điều 10): Hệ thống nghiêm cấm xóa hợp đồng hợp tác hoặc hồ sơ xe đã có lịch sử khai thác. Hợp đồng hết hạn hoặc chấm dứt chỉ được chuyển trạng thái (HET_HAN / DA_CHAM_DUT) để giữ nguyên 100% dữ liệu đối soát & kiểm toán!"
        });
    }

    [HttpPut("contracts/{contractId}")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> BlockDirectEditOnImmutableContract(int contractId)
    {
        var contract = await _context.PartnerContracts.FindAsync(contractId);
        if (contract == null) return NotFound(new { success = false, message = "Không tìm thấy hợp đồng." });

        return BadRequest(new
        {
            success = false,
            message = $"Chặn ghi đè hợp đồng [{contract.ContractCode}] (Mục 6): Hợp đồng đã lưu bản bất biến, tuyệt đối không được sửa hoặc ghi đè trực tiếp tỷ lệ chia/điều khoản cũ. Bắt buộc phải tạo Phiên bản / Phụ lục sửa đổi mới kèm bằng chứng xác nhận hợp lệ của hai bên!"
        });
    }

    // =========================================================================
    // 14. CẬP NHẬT TRẠNG THÁI HỢP ĐỒNG (Kiểm tra đơn thuê & công nợ trước khi Tạm dừng / Chấm dứt)
    // =========================================================================
    [HttpPut("contracts/{contractId}/status")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> UpdateContractStatus(int contractId, [FromBody] UpdateContractStatusDto dto)
    {
        var contract = await _context.PartnerContracts
            .Include(c => c.Vehicle)
            .Include(c => c.Appendices)
            .FirstOrDefaultAsync(c => c.Id == contractId);
        if (contract == null) return NotFound(new { success = false, message = "Không tìm thấy hợp đồng hợp tác." });

        if (!Enum.TryParse<PartnerContractStatus>(dto.Status, true, out var newStatus))
        {
            return BadRequest(new { success = false, message = "Trạng thái hợp đồng không hợp lệ." });
        }

        // Quy tắc Điều 10 & Mục 6: Chấm dứt hoặc tạm dừng hợp đồng phải kiểm tra đơn thuê đang xác nhận/đang chạy & nghĩa vụ tài chính
        if ((newStatus == PartnerContractStatus.Terminated || newStatus == PartnerContractStatus.Suspended) && contract.VehicleId.HasValue)
        {
            var activeRentalStatuses = new[] { RentalStatus.PendingConfirmation, RentalStatus.Confirmed, RentalStatus.Deposited, RentalStatus.InProgress };
            var activeRentalsCount = await _context.Rentals.CountAsync(r =>
                r.VehicleId == contract.VehicleId.Value && activeRentalStatuses.Contains(r.Status));

            if (activeRentalsCount > 0)
            {
                return BadRequest(new
                {
                    success = false,
                    message = $"Chặn thao tác: Phương tiện [{contract.Vehicle?.LicensePlate}] hiện còn {activeRentalsCount} đơn thuê đang chờ duyệt, đã xác nhận hoặc đang lưu hành. Phải hoàn tất hoặc xử lý xong đơn thuê trước khi tạm ngừng/chấm dứt hợp đồng (Điều 3.4 & Điều 10)!"
                });
            }

            if (newStatus == PartnerContractStatus.Terminated)
            {
                var unpaidSettlements = await _context.PartnerSettlements.CountAsync(s =>
                    s.PartnerId == contract.PartnerId && (s.Status == SettlementStatus.Draft || s.Status == SettlementStatus.Confirmed));

                var unsettledCompletedRentals = await _context.Rentals.CountAsync(r =>
                    r.VehicleId == contract.VehicleId.Value && r.Status == RentalStatus.Completed && !r.IsSettledWithPartner
                    && r.Transactions.Any(t => t.TransactionType == TransactionType.RentalPayment)); // chuyến chưa thu tiền thuê không đối soát được, không chặn chấm dứt

                if ((unpaidSettlements > 0 || unsettledCompletedRentals > 0) && !dto.ForceAfterFinalReconciliation)
                {
                    return BadRequest(new
                    {
                        success = false,
                        message = $"Chặn chấm dứt hợp đồng: Còn {unsettledCompletedRentals} đơn thuê hoàn thành chưa lập đối soát và {unpaidSettlements} kỳ đối soát chưa tất toán thanh toán. Vui lòng hoàn tất đối soát & thanh toán tồn đọng, hoặc đính kèm Biên bản thu hồi Phụ lục 05 xác nhận tất toán!"
                    });
                }
            }
        }

        var wasUnsigned = contract.Status == PartnerContractStatus.Draft
            || contract.Status == PartnerContractStatus.PendingConfirmation
            || contract.Status == PartnerContractStatus.PendingSignature;
        if (wasUnsigned && (newStatus == PartnerContractStatus.Active || newStatus == PartnerContractStatus.Signed) && string.IsNullOrEmpty(contract.DocumentHash))
        {
            return BadRequest(new { success = false, message = "Hợp đồng chỉ có hiệu lực khi đã tải lên bản scan PDF có chữ ký của hai bên." });
        }

        var oldStatus = contract.Status;
        contract.Status = newStatus;
        contract.UpdatedAt = DateTime.UtcNow;

        if (newStatus == PartnerContractStatus.Active || newStatus == PartnerContractStatus.Signed)
        {
            contract.IsImmutable = true;
            contract.SignedDate ??= DateTime.UtcNow;
        }

        // Nếu chấm dứt hợp đồng -> Lập Phụ lục 05 thu hồi/bàn giao lại xe và giữ nguyên lịch sử (Tuyệt đối không xóa dữ liệu)
        if (newStatus == PartnerContractStatus.Terminated)
        {
            var pl05Code = $"PL05-TH-{contract.ContractCode}-{DateTime.UtcNow:HHmmss}";
            _context.PartnerContractAppendices.Add(new PartnerContractAppendix
            {
                PartnerContractId = contract.Id,
                VehicleId = contract.VehicleId,
                AppendixCode = pl05Code,
                AppendixType = ContractAppendixType.ReturnAndRecovery,
                Title = "Phụ lục 05 – Biên bản bàn giao hoàn trả phương tiện và chấm dứt hợp tác",
                ContentSummary = $"Lý do chấm dứt: {dto.Notes ?? "Hai bên thỏa thuận chấm dứt hợp đồng"}. ODO bàn giao trả: {(contract.Vehicle?.CurrentOdometerKm ?? 0):N0} km. Đã bàn giao lại đầy đủ phương tiện và giấy tờ pháp lý cho chủ xe.",
                EffectiveDate = DateTime.UtcNow,
                IsConfirmedByBothParties = true,
                OwnerConfirmationEvidence = dto.OwnerConfirmationEvidence ?? "Biên bản bàn giao thu hồi xe có chữ ký hai bên",
                CreatedByAdminId = GetCurrentUserId()
            });
        }

        // Cập nhật trạng thái vật lý xe tương ứng
        if (contract.Vehicle != null)
        {
            // Tạm ngừng hợp đồng không có nghĩa xe vào xưởng: xe vẫn ở bãi, chỉ bị ẩn khỏi đặt xe vì hợp đồng không còn Active.
            // Trạng thái xe chỉ đổi khi có biên bản Phụ lục 05 (chủ xe tạm lấy xe).
            if (newStatus == PartnerContractStatus.Suspended)
            {
            }
            else if (newStatus == PartnerContractStatus.Terminated || newStatus == PartnerContractStatus.Expired)
            {
                contract.Vehicle.PhysicalStatus = VehiclePhysicalStatus.Decommissioned;
            }
            else if (newStatus == PartnerContractStatus.Active
                     && contract.Vehicle.PhysicalStatus is not (VehiclePhysicalStatus.Rented or VehiclePhysicalStatus.InMaintenance or VehiclePhysicalStatus.UnderRepair))
            {
                contract.Vehicle.PhysicalStatus = VehiclePhysicalStatus.Available;
            }
        }

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = GetCurrentUserId(),
            Action = "UPDATE_PARTNER_CONTRACT_STATUS",
            EntityName = "PartnerContract",
            EntityId = contract.Id,
            OldValues = System.Text.Json.JsonSerializer.Serialize(new { contract.ContractCode, OldStatus = oldStatus.ToString() }),
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { contract.ContractCode, NewStatus = newStatus.ToString(), dto.Notes, dto.OwnerConfirmationEvidence }),
            Timestamp = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã cập nhật trạng thái hợp đồng thành [{newStatus}] và lưu nhật ký kiểm toán.", status = newStatus.ToString() });
    }

    // =========================================================================
    // 15. LẬP PHỤ LỤC SỬA ĐỔI TỶ LỆ CHIA / BẢNG GIÁ (Ngăn Admin sửa trực tiếp HĐ đã khóa)
    // =========================================================================
    [HttpPost("contracts/{contractId}/appendices")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateContractAmendmentAppendix(int contractId, [FromBody] CreateContractAppendixDto dto)
    {
        var contract = await _context.PartnerContracts
            .Include(c => c.Vehicle)
            .Include(c => c.Appendices)
            .FirstOrDefaultAsync(c => c.Id == contractId);

        if (contract == null) return NotFound(new { success = false, message = "Không tìm thấy hợp đồng hợp tác." });

        if (string.IsNullOrWhiteSpace(dto.OwnerConfirmationEvidence))
        {
            return BadRequest(new
            {
                success = false,
                message = "Quy tắc Điều 11 & Mục 6: Admin không được tự ý thay đổi tỷ lệ phân chia hoặc bảng giá khi không có bằng chứng xác nhận chấp thuận của chủ xe!"
            });
        }

        var adminId = GetCurrentUserId();
        var now = DateTime.UtcNow;

        var oldCommission = contract.CommissionRate;
        var oldWeekdayRate = contract.AgreedWeekdayRate;

        var nextSeq = contract.Appendices.Count + 1;
        var appendixCode = $"PL{nextSeq:D2}-{contract.ContractCode}";

        var appendix = new PartnerContractAppendix
        {
            PartnerContractId = contract.Id,
            VehicleId = contract.VehicleId,
            AppendixCode = appendixCode,
            AppendixType = dto.AppendixType ?? ContractAppendixType.Amendment,
            Title = string.IsNullOrWhiteSpace(dto.Title)
                ? $"Phụ lục {nextSeq:D2} – Thỏa thuận sửa đổi điều khoản giá thuê & tỷ lệ phân chia"
                : dto.Title.Trim(),
            ContentSummary = dto.ContentSummary,
            PreviousCommissionRate = oldCommission,
            NewCommissionRate = dto.NewCommissionRate ?? oldCommission,
            PreviousWeekdayRate = oldWeekdayRate,
            NewWeekdayRate = dto.NewWeekdayRate ?? oldWeekdayRate,
            EffectiveDate = dto.EffectiveDate ?? now,
            IsConfirmedByBothParties = true,
            OwnerConfirmationEvidence = dto.OwnerConfirmationEvidence.Trim(),
            DocumentUrl = $"secure://immutable-contracts/{contract.ContractCode}-v{contract.VersionNumber + 1}-{appendixCode}-signed.pdf",
            CreatedByAdminId = adminId,
            CreatedAt = now
        };

        _context.PartnerContractAppendices.Add(appendix);

        // Tăng phiên bản thỏa thuận trên hợp đồng; các đơn thuê cũ đã snapshot tỷ lệ cũ không bị tính ngược!
        contract.VersionNumber += 1;
        if (dto.NewCommissionRate.HasValue && dto.NewCommissionRate.Value > 0 && dto.NewCommissionRate.Value < 100)
        {
            contract.CommissionRate = dto.NewCommissionRate.Value;
            contract.CompanyRate = 100m - dto.NewCommissionRate.Value;
        }
        if (dto.NewWeekdayRate.HasValue && dto.NewWeekdayRate.Value > 0)
        {
            contract.AgreedWeekdayRate = dto.NewWeekdayRate.Value;
            if (contract.Vehicle != null)
            {
                contract.Vehicle.DailyRate = dto.NewWeekdayRate.Value;
            }
        }
        if (dto.NewEndDate.HasValue && dto.NewEndDate.Value > contract.EndDate)
        {
            contract.EndDate = dto.NewEndDate.Value;
        }
        contract.UpdatedAt = now;

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = adminId,
            Action = "CREATE_CONTRACT_AMENDMENT_APPENDIX",
            EntityName = "PartnerContract",
            EntityId = contract.Id,
            OldValues = System.Text.Json.JsonSerializer.Serialize(new { Version = contract.VersionNumber - 1, CommissionRate = oldCommission, WeekdayRate = oldWeekdayRate }),
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { appendix.AppendixCode, Version = contract.VersionNumber, contract.CommissionRate, contract.AgreedWeekdayRate, dto.OwnerConfirmationEvidence }),
            Timestamp = now
        });

        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = $"Đã lập Phụ lục [{appendixCode}] nâng hợp đồng lên Phiên bản v{contract.VersionNumber}. Các đơn thuê cũ vẫn giữ nguyên tỷ lệ snapshot lịch sử!",
            appendixCode,
            versionNumber = contract.VersionNumber,
            commissionRate = contract.CommissionRate,
            agreedWeekdayRate = contract.AgreedWeekdayRate
        });
    }

    // =========================================================================
    // 15B. LẬP BIÊN BẢN BÀN GIAO / TẠM NHẬN LẠI / THU HỒI XE (PHỤ LỤC 05 RIÊNG TỪNG XE - Mục 5)
    // =========================================================================
    // Tải bổ sung bản scan cho hợp đồng đã ký trước khi có tính năng lưu scan (chỉ một lần, không ghi đè)
    [HttpPost("contracts/{contractId}/signed-scan")]
    [Authorize(Roles = "Admin")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(25_000_000)]
    public async Task<IActionResult> AttachSignedScan(int contractId, [FromForm] SignPartnerContractForm form)
    {
        var contract = await _context.PartnerContracts.FindAsync(contractId);
        if (contract == null) return NotFound(new { success = false, message = "Không tìm thấy hợp đồng hợp tác." });
        if (!string.IsNullOrEmpty(contract.DocumentHash))
        {
            return BadRequest(new { success = false, message = "Hợp đồng đã có bản scan. Bản đã lưu không thể ghi đè." });
        }

        var (scanError, _) = await StoreSignedScanAsync(contract, form.SignedScan, GetCurrentUserId());
        if (scanError != null) return BadRequest(new { success = false, message = scanError });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã lưu bản scan và mã SHA-256.", documentHash = contract.DocumentHash });
    }

    [HttpGet("contracts/{contractId}/signed-scan")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetSignedScan(int contractId)
    {
        var contract = await _context.PartnerContracts.FindAsync(contractId);
        if (contract == null || string.IsNullOrEmpty(contract.ContractDocumentUrl))
        {
            return NotFound(new { success = false, message = "Hợp đồng chưa có bản scan." });
        }
        var (stream, contentType, _) = await _storageService.GetFileStreamAsync(contract.ContractDocumentUrl);
        if (stream == null) return NotFound(new { success = false, message = "Không tìm thấy tệp scan trong kho lưu trữ." });
        return File(stream, contentType, $"{contract.ContractCode}-ban-ky.pdf");
    }

    // Tính lại SHA-256 của tệp đang lưu và so với mã ghi lúc ký: phát hiện tệp bị thay đổi
    [HttpGet("contracts/{contractId}/verify-scan")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> VerifySignedScan(int contractId)
    {
        var contract = await _context.PartnerContracts.FindAsync(contractId);
        if (contract == null || string.IsNullOrEmpty(contract.ContractDocumentUrl) || string.IsNullOrEmpty(contract.DocumentHash))
        {
            return NotFound(new { success = false, message = "Hợp đồng chưa có bản scan." });
        }
        var (stream, _, _) = await _storageService.GetFileStreamAsync(contract.ContractDocumentUrl);
        if (stream == null)
        {
            return Ok(new { success = true, intact = false, message = "Không tìm thấy tệp scan trong kho lưu trữ.", storedHash = contract.DocumentHash });
        }
        string currentHash;
        await using (stream)
        {
            currentHash = "SHA-256:" + Convert.ToHexString(await System.Security.Cryptography.SHA256.HashDataAsync(stream)).ToLowerInvariant();
        }
        var intact = string.Equals(currentHash, contract.DocumentHash, StringComparison.Ordinal);
        return Ok(new
        {
            success = true,
            intact,
            message = intact ? "Tệp scan khớp mã SHA-256 lúc ký, chưa bị thay đổi." : "Tệp scan không khớp mã SHA-256 lúc ký.",
            storedHash = contract.DocumentHash,
            currentHash
        });
    }

    private async Task<(string? Error, long Size)> StoreSignedScanAsync(PartnerContract contract, IFormFile? file, int adminId)
    {
        if (file == null || file.Length == 0)
        {
            return ("Cần tải lên bản scan PDF hợp đồng đã có chữ ký của hai bên.", 0);
        }
        if (!string.Equals(Path.GetExtension(file.FileName), ".pdf", StringComparison.OrdinalIgnoreCase))
        {
            return ("Bản scan hợp đồng phải là tệp PDF.", 0);
        }
        if (file.Length > 20_000_000)
        {
            return ("Tệp scan vượt quá 20 MB.", 0);
        }

        byte[] bytes;
        await using (var ms = new MemoryStream())
        {
            await file.CopyToAsync(ms);
            bytes = ms.ToArray();
        }
        if (bytes.Length < 5 || bytes[0] != 0x25 || bytes[1] != 0x50 || bytes[2] != 0x44 || bytes[3] != 0x46)
        {
            return ("Tệp tải lên không phải PDF hợp lệ.", 0);
        }

        var hash = "SHA-256:" + Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(bytes)).ToLowerInvariant();
        string relativePath, storedName;
        long size;
        await using (var input = new MemoryStream(bytes))
        {
            (relativePath, storedName, size) = await _storageService.SaveFileAsync(input, file.FileName, "partner-contracts");
        }

        contract.ContractDocumentUrl = relativePath;
        contract.DocumentHash = hash;

        _context.SecureDocuments.Add(new SecureDocument
        {
            EntityType = "PartnerContract",
            EntityId = contract.Id,
            OriginalFileName = Path.GetFileName(file.FileName),
            StoredFileName = storedName,
            StorageRelativePath = relativePath,
            ContentType = "application/pdf",
            FileSizeBytes = size,
            UploadedByUserId = adminId,
            UploadedAt = DateTime.UtcNow
        });
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = adminId,
            Action = "STORE_SIGNED_CONTRACT_SCAN",
            EntityName = "PartnerContract",
            EntityId = contract.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { contract.ContractCode, hash, size, file.FileName }),
            Timestamp = DateTime.UtcNow
        });
        return (null, size);
    }

    [HttpPost("contracts/{contractId}/handover-recovery")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateHandoverRecoveryAppendix(int contractId, [FromBody] RecordHandoverOrRecoveryDto dto)
    {
        var contract = await _context.PartnerContracts
            .Include(c => c.Vehicle)
            .Include(c => c.Appendices)
            .FirstOrDefaultAsync(c => c.Id == contractId);

        if (contract == null) return NotFound(new { success = false, message = "Không tìm thấy hợp đồng hợp tác." });

        if (string.IsNullOrWhiteSpace(dto.OwnerConfirmationEvidence))
        {
            return BadRequest(new
            {
                success = false,
                message = "Phụ lục 05 bắt buộc phải có chữ ký / bằng chứng xác nhận bàn giao hoặc nhận lại xe của cả hai bên (Cơ sở & Chủ xe)!"
            });
        }

        // Nếu chủ xe tạm nhận lại hoặc thu hồi xe, kiểm tra không được đang vướng đơn thuê đã xác nhận
        if ((dto.EventType == "TemporaryOwnerPickup" || dto.EventType == "FinalRecoveryReturn") && contract.VehicleId.HasValue)
        {
            var activeStatuses = new[] { RentalStatus.Confirmed, RentalStatus.Deposited, RentalStatus.InProgress };
            var activeCount = await _context.Rentals.CountAsync(r => r.VehicleId == contract.VehicleId.Value && activeStatuses.Contains(r.Status));
            if (activeCount > 0)
            {
                return BadRequest(new
                {
                    success = false,
                    message = $"Chặn bàn giao rút xe (Phụ lục 05): Xe [{contract.Vehicle?.LicensePlate}] đang có {activeCount} đơn thuê đã xác nhận hoặc đang lưu hành. Phải hoàn tất đơn thuê trước khi bàn giao lại cho chủ xe!"
                });
            }
        }

        var adminId = GetCurrentUserId();
        var now = DateTime.UtcNow;
        var handoverAt = dto.HandoverTime ?? now;
        var plate = contract.Vehicle?.LicensePlate ?? "Xe hợp tác";

        var eventLabel = dto.EventType switch
        {
            "TemporaryOwnerPickup" => "Tạm bàn giao lại xe cho Chủ xe (Tạm dừng khai thác)",
            "ResumeToFacility" => "Chủ xe bàn giao lại xe cho Cơ sở tiếp tục khai thác",
            "FinalRecoveryReturn" => "Thu hồi & Hoàn trả phương tiện khi kết thúc hợp tác",
            _ => "Biên bản kiểm kê bàn giao định kỳ phương tiện"
        };

        var pl05Seq = contract.Appendices.Count(a => a.AppendixType == ContractAppendixType.ReturnAndRecovery) + 1;
        var appendixCode = $"PL05-B{pl05Seq:D2}-{contract.ContractCode}";
        var summary = $"[{eventLabel}] Xe {plate} • Thời điểm: {handoverAt:dd/MM/yyyy HH:mm} • Số ODO: {dto.OdometerKm:N0} km • Mức nhiên liệu: {dto.FuelPercent}% • Phụ kiện & giấy tờ: {dto.AccessoriesSummary} • Tình trạng đối chiếu Phụ lục 01: {dto.ConditionSummary} • Vấn đề phát sinh cần xử lý: {(string.IsNullOrWhiteSpace(dto.ArisingIssues) ? "Không phát sinh hư hỏng/công nợ mới" : dto.ArisingIssues.Trim())}.";

        var appendix = new PartnerContractAppendix
        {
            PartnerContractId = contract.Id,
            VehicleId = contract.VehicleId,
            AppendixCode = appendixCode,
            AppendixType = ContractAppendixType.ReturnAndRecovery,
            Title = $"Phụ lục 05 (Lần {pl05Seq:D2}) – {eventLabel} ({plate})",
            ContentSummary = summary,
            EffectiveDate = handoverAt,
            IsConfirmedByBothParties = true,
            OwnerConfirmationEvidence = dto.OwnerConfirmationEvidence.Trim(),
            CreatedByAdminId = adminId,
            CreatedAt = now
        };

        _context.PartnerContractAppendices.Add(appendix);

        if (contract.Vehicle != null)
        {
            if (dto.OdometerKm > 0) contract.Vehicle.CurrentOdometerKm = dto.OdometerKm;
            if (dto.FuelPercent >= 0 && dto.FuelPercent <= 100) contract.Vehicle.FuelLevelPercent = dto.FuelPercent;

            if (dto.EventType == "TemporaryOwnerPickup")
            {
                contract.Status = PartnerContractStatus.Suspended;
                contract.Vehicle.PhysicalStatus = VehiclePhysicalStatus.WithOwner;
            }
            else if (dto.EventType == "ResumeToFacility" && contract.EndDate.Date >= now.Date)
            {
                contract.Status = PartnerContractStatus.Active;
                contract.Vehicle.PhysicalStatus = VehiclePhysicalStatus.Available;
            }
        }

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = adminId,
            Action = "RECORD_APPENDIX05_HANDOVER_RECOVERY",
            EntityName = "PartnerContract",
            EntityId = contract.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { appendixCode, plate, dto.EventType, dto.OdometerKm, dto.FuelPercent, dto.OwnerConfirmationEvidence }),
            Timestamp = now
        });

        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = $"Đã lập Biên bản Phụ lục 05 [{appendixCode}] gắn riêng cho xe [{plate}] thành công!",
            appendixCode,
            contractStatus = contract.Status.ToString()
        });
    }

    // =========================================================================
    // 16. DANH SÁCH TẤT CẢ BIÊN BẢN KIỂM TRA XE ĐỐI TÁC (Phân hệ Kiểm tra xe độc lập)
    // =========================================================================
    [HttpGet("inspections")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetAllVehicleInspections()
    {
        var list = await _context.VehicleInspectionRecords
            .AsNoTracking()
            .Include(i => i.Registration)
            .Include(i => i.InspectorStaff)
            .OrderByDescending(i => i.InspectionDate)
            .Select(i => new
            {
                i.Id,
                i.RegistrationId,
                RegistrationCode = i.Registration != null ? i.Registration.RegistrationCode : string.Empty,
                OwnerName = i.Registration != null ? i.Registration.FullName : string.Empty,
                LicensePlate = i.Registration != null ? i.Registration.LicensePlate : string.Empty,
                VehicleTitle = i.Registration != null ? $"{i.Registration.Make} {i.Registration.Model} ({i.Registration.YearOfManufacture})" : string.Empty,
                InspectorName = i.InspectorStaff != null ? i.InspectorStaff.FullName : "Nhân viên kỹ thuật",
                i.InspectionDate,
                i.ActualOdometerKm,
                i.ActualFuelPercent,
                i.ExteriorStatus,
                i.InteriorStatus,
                i.TireStatus,
                i.EngineAndTransmissionStatus,
                i.ElectricalAndLightingStatus,
                i.AirConditioningStatus,
                i.SafetyEquipmentStatus,
                i.ExistingScratchesAndDamages,
                i.IncludedAccessories,
                i.OwnerConfirmationNote,
                i.IsPassed,
                Result = i.Result.ToString(),
                i.OverallEvaluation,
                i.Recommendations
            })
            .ToListAsync();

        return Ok(new { success = true, total = list.Count, data = list });
    }

    // =========================================================================
    // HELPER METHODS & DTOs
    // =========================================================================
    private static string MaskSensitiveCode(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "Chưa cung cấp";
        var s = raw.Trim();
        if (s.Length <= 4) return "****";
        return $"{s[..3]}*****{s[^3..]}";
    }

    private static List<PartnerContractAppendix> BuildStandardFiveAppendices(
        PartnerContract c,
        Partner partner,
        PartnerRegistration reg,
        VehicleInspectionRecord? insp,
        int adminId)
    {
        var odo = insp?.ActualOdometerKm ?? reg.CurrentOdometerKm;
        var fuel = insp?.ActualFuelPercent ?? 100;
        var scratches = insp?.ExistingScratchesAndDamages ?? "Ghi nhận theo bộ 6 ảnh chụp thực tế lưu hồ sơ gốc";
        var accessories = insp?.IncludedAccessories ?? "Cà-vẹt bản sao công chứng, Đăng kiểm, Bảo hiểm TNDS, Lốp dự phòng, Bộ kích";

        return new List<PartnerContractAppendix>
        {
            new PartnerContractAppendix
            {
                PartnerContractId = c.Id,
                AppendixCode = $"PL01-{c.ContractCode}",
                AppendixType = ContractAppendixType.VehicleHandover,
                Title = "Phụ lục 01 – Thông tin pháp lý xe và biên bản bàn giao tiếp nhận",
                ContentSummary = $"Xe {reg.Make} {reg.Model} {reg.Variant} ({reg.YearOfManufacture}), Biển số {reg.LicensePlate}, Số khung: {reg.VinNumber ?? "Theo cà-vẹt"}, Số máy: {reg.EngineNumber ?? "Theo cà-vẹt"}. ODO nhận: {odo:N0} km, Nhiên liệu: {fuel}%. Phụ kiện: {accessories}. Hư hỏng/vết xước có sẵn: {scratches}.",
                EffectiveDate = c.StartDate,
                IsConfirmedByBothParties = true,
                OwnerConfirmationEvidence = "Căn cứ đối chiếu khi hoàn trả phương tiện",
                CreatedByAdminId = adminId
            },
            new PartnerContractAppendix
            {
                PartnerContractId = c.Id,
                AppendixCode = $"PL02-{c.ContractCode}",
                AppendixType = ContractAppendixType.PricingAndRevenueShare,
                Title = "Phụ lục 02 – Bảng giá cho thuê và tỷ lệ phân chia doanh thu",
                ContentSummary = $"Giá ngày thường: {c.AgreedWeekdayRate:N0}đ; Cuối tuần: {c.AgreedWeekendRate:N0}đ; Ngày lễ: {c.AgreedHolidayRate:N0}đ. Tỷ lệ phân chia: Chủ xe hưởng {c.CommissionRate}% - Cơ sở hưởng {c.CompanyRate}% trên tiền thuê thực thu (Loại trừ 100% tiền cọc). Hạn mức giảm giá chốt đơn: tối đa {c.MaxAdminDiscountPercent}%.",
                PreviousCommissionRate = c.CommissionRate,
                NewCommissionRate = c.CommissionRate,
                PreviousWeekdayRate = c.AgreedWeekdayRate,
                NewWeekdayRate = c.AgreedWeekdayRate,
                EffectiveDate = c.StartDate,
                IsConfirmedByBothParties = true,
                OwnerConfirmationEvidence = "Hai bên thống nhất bảng giá và định nghĩa doanh thu tính chia",
                CreatedByAdminId = adminId
            },
            new PartnerContractAppendix
            {
                PartnerContractId = c.Id,
                AppendixCode = $"PL03-{c.ContractCode}",
                AppendixType = ContractAppendixType.CostAndLiability,
                Title = "Phụ lục 03 – Quy định chi phí bảo dưỡng, tai nạn và phạt vi phạm",
                ContentSummary = $"{BuildMaintenancePolicy(c.PeriodicMaintenancePayer)} Vệ sinh rửa xe: Cơ sở chịu. Sửa chữa khẩn cấp: Hạn mức {c.EmergencyRepairLimit:N0}đ thông báo trong {c.IncidentNotifyHours}h. Tai nạn/phạt nguội: Xác định theo thời điểm khách thuê hoặc bên điều khiển thực tế.",
                EffectiveDate = c.StartDate,
                IsConfirmedByBothParties = true,
                OwnerConfirmationEvidence = "Hai bên xác nhận ranh giới trách nhiệm chi phí",
                CreatedByAdminId = adminId
            },
            new PartnerContractAppendix
            {
                PartnerContractId = c.Id,
                AppendixCode = $"PL04-{c.ContractCode}",
                AppendixType = ContractAppendixType.SettlementProcess,
                Title = "Phụ lục 04 – Quy trình đối soát, phản hồi và tài khoản nhận thanh toán",
                ContentSummary = $"Tổng hợp ngày 01-03, gửi bảng kê từng đơn thuê ngày 04-05. Thời hạn phản hồi: {c.OwnerFeedbackBusinessDays} ngày làm việc. Tài khoản nhận tiền: {partner.BankAccountNumber} - {partner.BankName} ({partner.FullName}). Khoản không tranh chấp thanh toán đúng hạn.",
                EffectiveDate = c.StartDate,
                IsConfirmedByBothParties = true,
                OwnerConfirmationEvidence = "Chủ xe cam kết thông tin tài khoản nhận tiền chính xác",
                CreatedByAdminId = adminId
            },
            new PartnerContractAppendix
            {
                PartnerContractId = c.Id,
                AppendixCode = $"PL05-{c.ContractCode}",
                AppendixType = ContractAppendixType.ReturnAndRecovery,
                Title = "Phụ lục 05 – Quy chuẩn biên bản bàn giao tạm dừng và thu hồi hoàn trả xe",
                ContentSummary = $"Chủ xe tạm lấy xe phải báo trước {c.OwnerSelfUseNoticeHours}h và không vướng đơn thuê đã xác nhận. Chấm dứt hợp đồng báo trước {c.TerminationNoticeDays} ngày, đối chiếu tình trạng xe với Phụ lục 01 và tất toán công nợ tồn đọng.",
                EffectiveDate = c.StartDate,
                IsConfirmedByBothParties = true,
                OwnerConfirmationEvidence = "Quy chuẩn bàn giao thu hồi phương tiện",
                CreatedByAdminId = adminId
            }
        };
    }

    private static string BuildMaintenancePolicy(string payer) => payer == "Facility"
        ? "Bảo dưỡng định kỳ: Cơ sở chịu trọn gói, không được khấu trừ vào phần chủ xe được hưởng."
        : "Bảo dưỡng định kỳ: Chủ xe chịu, được khấu trừ khi đối soát kèm mã hóa đơn gara.";

    // Mã tuần tự theo tháng (PREFIX-yyyyMM-001), dò tiếp nếu số đã có để không bao giờ đụng ràng buộc unique
    private static async Task<string> NextMonthlyCodeAsync(IQueryable<string> existingCodes, string prefix, DateTime nowUtc)
    {
        var head = $"{prefix}-{nowUtc:yyyyMM}-";
        var taken = await existingCodes.Where(c => c.StartsWith(head)).ToListAsync();
        var seq = taken.Count + 1;
        string code;
        do { code = $"{head}{seq:D3}"; seq++; } while (taken.Contains(code));
        return code;
    }

    private sealed class Attachment
    {
        public byte[]? Bytes { get; init; }
        public string Ext { get; init; } = "";
        public bool IsDoc { get; init; }
        public string? Link { get; set; }
    }

    private const int MaxAttachmentBytes = 5_000_000;

    /// <summary>Đọc một ảnh gửi kèm: data URL từ máy người dùng, hoặc liên kết https (ảnh mẫu). Loại tệp xét theo nội dung, không tin phần khai báo.</summary>
    private static (Attachment? File, string? Problem) ReadAttachment(string value, bool isDoc)
    {
        if (!value.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
            return value.Length <= 500 && Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps
                ? (new Attachment { IsDoc = isDoc, Link = value }, null)
                : (null, "Ảnh gửi kèm không hợp lệ. Chọn lại ảnh từ máy.");
        var comma = value.IndexOf(',');
        if (comma < 0 || !value[..comma].EndsWith(";base64", StringComparison.OrdinalIgnoreCase)) return (null, "Ảnh gửi kèm không hợp lệ. Chọn lại ảnh từ máy.");
        if ((value.Length - comma) / 4L * 3 > MaxAttachmentBytes) return (null, "Mỗi tệp gửi kèm tối đa 5 MB.");
        byte[] bytes;
        try { bytes = Convert.FromBase64String(value[(comma + 1)..]); }
        catch (FormatException) { return (null, "Ảnh gửi kèm bị lỗi. Chọn lại ảnh từ máy."); }
        var ext = VehiclesController.ImageExtension(bytes) ?? (isDoc && bytes.AsSpan().StartsWith("%PDF"u8) ? ".pdf" : null);
        return ext == null
            ? (null, isDoc ? "Giấy tờ phải là ảnh JPG, PNG, WebP hoặc tệp PDF." : "Ảnh xe phải là JPG, PNG hoặc WebP.")
            : (new Attachment { Bytes = bytes, Ext = ext, IsDoc = isDoc }, null);
    }

    private int GetCurrentUserId()
    {
        var claim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        // Không bao giờ ghi thao tác dưới tên người khác khi thiếu danh tính
        return int.TryParse(claim, out var id) && id > 0 ? id : throw new UnauthorizedAccessException("Thiếu danh tính người dùng.");
    }

    /// <summary>Nhân viên chỉ xử lý hồ sơ mình phụ trách; quản trị viên xử lý mọi hồ sơ</summary>
    private string? HandlerProblem(PartnerRegistration reg) =>
        User.IsInRole("Admin") || reg.AssignedStaffId == GetCurrentUserId()
            ? null
            : "Hồ sơ này do nhân viên khác phụ trách, hoặc chưa có người nhận. Nhận hồ sơ trước khi xử lý.";

    private static string GetStatusVietnameseText(PartnerRegistrationStatus status) => status switch
    {
        PartnerRegistrationStatus.Pending => "Chờ tiếp nhận",
        PartnerRegistrationStatus.Verifying => "Đang xác minh hồ sơ",
        PartnerRegistrationStatus.SupplementRequired => "Yêu cầu bổ sung",
        PartnerRegistrationStatus.PendingInspection => "Chờ kiểm tra xe thực tế",
        PartnerRegistrationStatus.Inspected => "Đã kiểm tra xe (Đạt)",
        PartnerRegistrationStatus.PendingContract => "Chờ ký hợp đồng",
        PartnerRegistrationStatus.ContractSigned => "Đã ký hợp đồng",
        PartnerRegistrationStatus.Approved => "Đã phê duyệt (Đang khai thác)",
        PartnerRegistrationStatus.Rejected => "Từ chối",
        PartnerRegistrationStatus.Cancelled => "Hủy hồ sơ",
        _ => "Không xác định"
    };
}

public class SubmitPartnerRegistrationDto
{
    public string? RegistrationSource { get; set; }
    public bool ConfirmNoDisputeOrLien { get; set; } = true;
    public DateTime? RegistrationDocExpiry { get; set; }
    public DateTime? InspectionExpiryDate { get; set; }
    public DateTime? InsuranceExpiryDate { get; set; }
    public string FullName { get; set; } = string.Empty;
    public DateTime? DateOfBirth { get; set; }
    public string CitizenId { get; set; } = string.Empty;
    public DateTime? CitizenIdIssueDate { get; set; }
    public string? CitizenIdIssuePlace { get; set; }
    public string PhoneNumber { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? PermanentAddress { get; set; }
    public string? ContactAddress { get; set; }
    public string? BankAccountNumber { get; set; }
    public string? BankName { get; set; }
    public string? BankBranch { get; set; }

    public string Make { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string? Variant { get; set; }
    public string LicensePlate { get; set; } = string.Empty;
    public string? VinNumber { get; set; }
    public string? EngineNumber { get; set; }
    public int YearOfManufacture { get; set; }
    public string? Color { get; set; }
    public int Seats { get; set; } = 5;
    public string? Transmission { get; set; }
    public string? FuelType { get; set; }
    public int CurrentOdometerKm { get; set; }
    public decimal ExpectedRentalPricePerDay { get; set; }
    public string? VehicleDescription { get; set; }

    public string? FrontPhotoUrl { get; set; }
    public string? RearPhotoUrl { get; set; }
    public string? LeftSidePhotoUrl { get; set; }
    public string? RightSidePhotoUrl { get; set; }
    public string? InteriorPhotoUrl { get; set; }
    public string? OdometerPhotoUrl { get; set; }
    public string? EngineBayPhotoUrl { get; set; }
    public string? RegistrationDocUrl { get; set; }
    public string? InspectionCertificateUrl { get; set; }
    public string? ProofOfOwnershipDocUrl { get; set; }
    public string? InsuranceDocUrl { get; set; }

    public string? ExpectedCooperationDuration { get; set; }
    public string? SpecialRequests { get; set; }
    public string? Notes { get; set; }
    public bool AgreeTerms { get; set; }
    public bool AgreeDataProcessing { get; set; }
}

public class AssignStaffDto
{
    public int StaffId { get; set; }
}

public class RequestSupplementDto
{
    public string Notes { get; set; } = string.Empty;
}

public class SupplementDocumentsDto
{
    public string? RegistrationDocUrl { get; set; }
    public string? InspectionCertificateUrl { get; set; }
    public string? InsuranceDocUrl { get; set; }
    public string? ProofOfOwnershipDocUrl { get; set; }
    public DateTime? InspectionExpiryDate { get; set; }
    public DateTime? InsuranceExpiryDate { get; set; }
    public string? ConfirmationNotes { get; set; }
}

public class ScheduleInspectionDto
{
    public string Notes { get; set; } = string.Empty;
}

public class RecordInspectionDto
{
    public string? ExteriorStatus { get; set; }
    public string? InteriorStatus { get; set; }
    public string? TireStatus { get; set; }
    public string? EngineAndTransmissionStatus { get; set; }
    public string? ElectricalAndLightingStatus { get; set; }
    public string? AirConditioningStatus { get; set; }
    public string? SafetyEquipmentStatus { get; set; }
    public int ActualOdometerKm { get; set; }
    public int ActualFuelPercent { get; set; } = 100;
    public string? ExistingScratchesAndDamages { get; set; }
    public string? IncludedAccessories { get; set; }
    public string? OwnerConfirmationNote { get; set; }
    public bool IsPassed { get; set; } = true;
    public string? OverallEvaluation { get; set; }
    public string? Recommendations { get; set; }
    public string? InspectionPhotosJson { get; set; }
}

public class CreatePartnerContractDto
{
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public decimal CommissionRate { get; set; } = 75.00m;
    public decimal AgreedWeekdayRate { get; set; }
    public decimal AgreedWeekendRate { get; set; }
    public decimal AgreedHolidayRate { get; set; }
    public decimal AgreedHourlyRate { get; set; } = 120000m;
    public decimal? MaxAdminDiscountPercent { get; set; }
    public decimal? EmergencyRepairLimit { get; set; }
    public int IncidentNotifyHours { get; set; } = 4;
    public int OwnerSelfUseNoticeHours { get; set; } = 72;
    public int TerminationNoticeDays { get; set; } = 15;
    public string? CustodyMode { get; set; }
    public string? PeriodicMaintenancePayer { get; set; }
    public string? BusinessEntityName { get; set; }
    public string? BusinessRegistrationCode { get; set; }
    public string? RepresentativeName { get; set; }
    public string? RepresentativeTitle { get; set; }
    public string? AuthorizationBasis { get; set; }
    public string? OwnerPowerOfAttorneyRef { get; set; }
    public string? PaymentCycle { get; set; }
    public string? TermsAndConditions { get; set; }
    public string? Notes { get; set; }
}

public class SignPartnerContractForm
{
    public IFormFile? SignedScan { get; set; }
    public string? OwnerConfirmationEvidence { get; set; }
}

public class CreateContractAppendixDto
{
    public ContractAppendixType? AppendixType { get; set; }
    public string? Title { get; set; }
    public string ContentSummary { get; set; } = string.Empty;
    public decimal? NewCommissionRate { get; set; }
    public decimal? NewWeekdayRate { get; set; }
    public DateTime? NewEndDate { get; set; }
    public DateTime? EffectiveDate { get; set; }
    public string OwnerConfirmationEvidence { get; set; } = string.Empty;
}

public class RejectRegistrationDto
{
    public string Reason { get; set; } = string.Empty;
}

public class UpdateContractStatusDto
{
    public string Status { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public string? OwnerConfirmationEvidence { get; set; }
    public bool ForceAfterFinalReconciliation { get; set; } = false;
}

public class RecordHandoverOrRecoveryDto
{
    public string EventType { get; set; } = "PeriodicCheck"; // PeriodicCheck | TemporaryOwnerPickup | ResumeToFacility | FinalRecoveryReturn
    public DateTime? HandoverTime { get; set; }
    public int OdometerKm { get; set; }
    public int FuelPercent { get; set; } = 100;
    public string ConditionSummary { get; set; } = "Nguyên vẹn so với Phụ lục 01, không phát sinh vết xước/móp mới";
    public string AccessoriesSummary { get; set; } = "Đầy đủ Cà-vẹt sao y, Sổ đăng kiểm, Bảo hiểm, Lốp dự phòng, Bộ kích, Thẻ ETC";
    public string? ArisingIssues { get; set; }
    public string OwnerConfirmationEvidence { get; set; } = string.Empty;
}
