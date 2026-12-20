using System.Security.Claims;
using System.Text.Json;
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
[Route("api/[controller]")]
[Authorize(Roles = "Admin,Staff")]
public class PartnersController : ControllerBase
{
    private readonly CarRentalDbContext _context;

    public PartnersController(CarRentalDbContext context)
    {
        _context = context;
    }

    // =========================================================================
    // 1. DANH SÁCH CHỦ XE ĐỐI TÁC (Áp dụng PDPL Masking theo Luật 91/2025/QH15)
    // =========================================================================
    [HttpGet]
    public async Task<IActionResult> GetPartners()
    {
        var isAdmin = User.IsInRole("Admin");

        var rawPartners = await _context.Partners
            .AsNoTracking()
            .Include(p => p.PartnerVehicles)
            .Include(p => p.Contracts)
            .Include(p => p.Settlements)
            .Where(p => p.IsActive)
            .ToListAsync();

        var partners = rawPartners.Select(p => new
        {
            p.Id,
            p.FullName,
            PhoneNumber = isAdmin ? p.PhoneNumber : MaskCode(p.PhoneNumber),
            p.Email,
            p.Address,
            CitizenId = isAdmin ? p.CitizenId : MaskCode(p.CitizenId),
            BankAccountNumber = isAdmin ? p.BankAccountNumber : MaskCode(p.BankAccountNumber),
            p.BankName,
            p.BankBranch,
            p.RevenueSharePercentage,
            p.AgreementTerms,
            VehicleCount = p.PartnerVehicles.Count(v => v.IsActive),
            ActiveContractCount = p.Contracts.Count(c => c.Status == PartnerContractStatus.Active),
            TotalSettledPaid = !isAdmin ? (decimal?)null : p.Settlements.Where(s => s.Status == SettlementStatus.Paid).Sum(s => s.NetPayableAmount),
            PendingSettlementCount = !isAdmin ? (int?)null : p.Settlements.Count(s => s.Status == SettlementStatus.Draft || s.Status == SettlementStatus.Confirmed),
            Vehicles = p.PartnerVehicles.Where(v => v.IsActive).Select(v => new
            {
                v.Id,
                v.LicensePlate,
                v.Make,
                v.Model,
                v.Year,
                v.DailyRate,
                v.CurrentOdometerKm,
                v.PartnerContractId,
                PhysicalStatus = v.PhysicalStatus.ToString()
            })
        }).ToList();

        return this.OkForRole(new { success = true, total = partners.Count, data = partners });
    }

    // =========================================================================
    // 1B. CHẶN SỬA TRỰC TIẾP TỶ LỆ CHIA TRÊN HỒ SƠ ĐỐI TÁC (Enforce Mục 6)
    // =========================================================================
    [HttpPut("{id}")]
    [Authorize(Roles = "Admin")]
    public IActionResult BlockDirectPartnerAgreementModification(int id)
    {
        return BadRequest(new
        {
            success = false,
            message = "Chặn tự ý sửa thỏa thuận (Mục 6): Hệ thống không cho phép sửa trực tiếp tỷ lệ phân chia trên hồ sơ đối tác. Bắt buộc phải lập Phụ lục nâng phiên bản hợp đồng kèm bằng chứng xác nhận hợp lệ của chủ xe!"
        });
    }

    // =========================================================================
    // 2. HỒ SƠ 360° CHỦ XE: Chủ xe -> Xe đối tác -> Hợp đồng & 5 Phụ lục -> Đơn thuê -> Doanh thu -> Đối soát -> Thanh toán -> Sự cố/Khiếu nại
    // =========================================================================
    [HttpGet("{id}/360")]
    public async Task<IActionResult> GetPartner360Profile(int id)
    {
        var isAdmin = User.IsInRole("Admin");

        var partner = await _context.Partners
            .AsNoTracking()
            .Include(p => p.PartnerVehicles)
            .Include(p => p.Contracts).ThenInclude(c => c.Appendices)
            .Include(p => p.Registrations).ThenInclude(r => r.Inspections)
            .FirstOrDefaultAsync(p => p.Id == id);

        if (partner == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy hồ sơ chủ xe đối tác." });
        }

        var vehicleIds = partner.PartnerVehicles.Select(v => v.Id).ToList();

        var rentals = await _context.Rentals
            .AsNoTracking()
            .Include(r => r.Vehicle)
            .Include(r => r.Customer)
            .Include(r => r.PartnerContract)
            .Where(r => vehicleIds.Contains(r.VehicleId))
            .OrderByDescending(r => r.StartDate)
            .Select(r => new
            {
                r.Id,
                r.BookingCode,
                r.VehicleId,
                LicensePlate = r.Vehicle != null ? r.Vehicle.LicensePlate : string.Empty,
                VehicleTitle = r.Vehicle != null ? $"{r.Vehicle.Make} {r.Vehicle.Model}" : string.Empty,
                ContractCode = r.PartnerContract != null ? r.PartnerContract.ContractCode : "Theo HĐ xe",
                CustomerName = r.Customer != null ? r.Customer.FullName : "Khách thuê",
                r.StartDate,
                r.EndDate,
                r.RentalDays,
                r.DailyRateSnapshot,
                Status = r.Status.ToString(),
                r.BaseRentalFee,
                EligibleRentalRevenue = r.BaseRentalFee > 0 ? r.BaseRentalFee : 0m,
                r.DepositAmount, // Hiển thị rõ cọc bị loại trừ khỏi căn cứ chia
                CommissionRateSnapshot = r.PartnerCommissionRateSnapshot ?? partner.RevenueSharePercentage,
                PartnerShareAmount = r.PartnerShareAmount > 0 ? r.PartnerShareAmount : (r.Status == RentalStatus.Completed ? r.BaseRentalFee * ((r.PartnerCommissionRateSnapshot ?? partner.RevenueSharePercentage) / 100m) : 0m),
                CompanyShareAmount = r.CompanyShareAmount > 0 ? r.CompanyShareAmount : (r.Status == RentalStatus.Completed ? r.BaseRentalFee * ((100m - (r.PartnerCommissionRateSnapshot ?? partner.RevenueSharePercentage)) / 100m) : 0m),
                r.IsSettledWithPartner
            })
            .ToListAsync();

        var settlements = await _context.PartnerSettlements
            .AsNoTracking()
            .Include(s => s.Details).ThenInclude(d => d.Rental).ThenInclude(r => r!.Vehicle)
            .Include(s => s.DeductionItems)
            .Include(s => s.CreatedByUser)
            .Include(s => s.ConfirmedByAdmin)
            .Include(s => s.PaidByStaff)
            .Where(s => s.PartnerId == id)
            .OrderByDescending(s => s.CreatedAt)
            .Select(s => new
            {
                s.Id,
                s.SettlementCode,
                StartDate = s.PeriodStartDate,
                EndDate = s.PeriodEndDate,
                s.PeriodStartDate,
                s.PeriodEndDate,
                s.TotalRentalRevenue,
                s.RevenueShareRate,
                s.SharedAmount,
                s.Deductions,
                s.AdvanceAmount,
                s.PriorAdjustmentAmount,
                s.DisputedHoldAmount,
                NetPayable = s.NetPayableAmount,
                s.NetPayableAmount,
                Status = s.Status.ToString(),
                s.IsLocked,
                CreatedByName = s.CreatedByUser != null ? s.CreatedByUser.FullName : "Hệ thống",
                ConfirmedByName = s.ConfirmedByAdmin != null ? s.ConfirmedByAdmin.FullName : null,
                PaidByName = s.PaidByStaff != null ? s.PaidByStaff.FullName : null,
                s.SentToOwnerAt,
                s.FeedbackDeadlineAt,
                s.OwnerConfirmationNote,
                s.PaymentMethodName,
                PaymentReceiptCode = s.PaymentReceiptReference,
                s.PaymentReceiptReference,
                s.PaymentVoucherUrl,
                s.PaidAt,
                s.Notes,
                s.CreatedAt,
                Details = s.Details.Select(d => new
                {
                    d.Id,
                    d.RentalId,
                    BookingCode = d.Rental!.BookingCode ?? $"#{d.RentalId}",
                    LicensePlate = d.Rental!.Vehicle != null ? d.Rental.Vehicle.LicensePlate : string.Empty,
                    d.RentalRevenue,
                    d.SharedAmount,
                    d.DeductionAmount,
                    d.Notes
                }),
                DeductionItems = s.DeductionItems.Select(di => new
                {
                    di.Id,
                    Category = di.Category.ToString(),
                    di.Description,
                    di.ContractualBasis,
                    di.Amount,
                    di.VoucherReference,
                    di.VoucherDocumentUrl,
                    di.IsOwnerApproved
                })
            })
            .ToListAsync();

        var incidents = await _context.PartnerVehicleIncidents
            .AsNoTracking()
            .Include(i => i.Vehicle)
            .Where(i => i.PartnerId == id)
            .OrderByDescending(i => i.OccurredAt)
            .ToListAsync();

        var disputes = await _context.PartnerDisputeRecords
            .AsNoTracking()
            .Where(d => d.PartnerId == id)
            .OrderByDescending(d => d.ReportedAt)
            .ToListAsync();

        if (isAdmin)
        {
            _context.AuditLogs.Add(new AuditLog
            {
                UserId = GetCurrentUserId(),
                Action = "ACCESS_SENSITIVE_PARTNER_PII_360",
                EntityName = "PartnerRegistration",
                EntityId = partner.Id,
                NewValues = JsonSerializer.Serialize(new { Partner = partner.FullName, LegalBasis = "Luật BVDLCN 91/2025/QH15 - Admin truy xuất hồ sơ đối soát & pháp lý gốc" }),
                Timestamp = DateTime.UtcNow
            });
            await _context.SaveChangesAsync();
        }

        return this.OkForRole(new
        {
            success = true,
            data = new
            {
                Owner = new
                {
                    partner.Id,
                    partner.FullName,
                    PhoneNumber = isAdmin ? partner.PhoneNumber : MaskCode(partner.PhoneNumber),
                    partner.Email,
                    partner.Address,
                    CitizenId = isAdmin ? partner.CitizenId : MaskCode(partner.CitizenId),
                    BankAccountNumber = isAdmin ? partner.BankAccountNumber : MaskCode(partner.BankAccountNumber),
                    partner.BankName,
                    partner.BankBranch,
                    partner.RevenueSharePercentage,
                    partner.AgreementTerms,
                    partner.CreatedAt
                },
                Vehicles = partner.PartnerVehicles.Select(v =>
                {
                    var vContract = partner.Contracts
                        .OrderByDescending(c => c.CreatedAt)
                        .FirstOrDefault(c => c.VehicleId == v.Id || c.Id == v.PartnerContractId);

                    return new
                    {
                        v.Id,
                        v.LicensePlate,
                        v.Make,
                        v.Model,
                        v.Year,
                        v.Color,
                        v.Seats,
                        v.CurrentOdometerKm,
                        v.FuelLevelPercent,
                        v.DailyRate,
                        PhysicalStatus = v.PhysicalStatus.ToString(),
                        v.PartnerContractId,
                        ContractCode = vContract?.ContractCode,
                        ContractVersion = vContract?.VersionNumber ?? 1,
                        ContractStatus = vContract?.Status.ToString() ?? "Chưa có HĐ",
                        CustodyMode = vContract?.CustodyMode ?? "FacilityCustody",
                        PeriodicMaintenancePayer = vContract?.PeriodicMaintenancePayer ?? "Owner",
                        CommissionRate = vContract?.CommissionRate ?? partner.RevenueSharePercentage,
                        CompanyRate = vContract?.CompanyRate ?? (100m - partner.RevenueSharePercentage),
                        AgreedWeekdayRate = vContract?.AgreedWeekdayRate ?? v.DailyRate,
                        AgreedWeekendRate = vContract?.AgreedWeekendRate ?? (v.DailyRate + 100000m),
                        AgreedHolidayRate = vContract?.AgreedHolidayRate ?? (v.DailyRate + 300000m),
                        Appendices = (vContract?.Appendices ?? Array.Empty<PartnerContractAppendix>())
                            .OrderBy(a => a.AppendixType)
                            .ThenBy(a => a.CreatedAt)
                            .Select(a => new
                            {
                                a.Id,
                                a.AppendixCode,
                                AppendixType = a.AppendixType.ToString(),
                                a.Title,
                                a.ContentSummary,
                                a.EffectiveDate,
                                a.OwnerConfirmationEvidence
                            })
                            .ToList()
                    };
                }),
                Contracts = partner.Contracts.OrderByDescending(c => c.CreatedAt).Select(c =>
                {
                    var matchedVehicle = partner.PartnerVehicles.FirstOrDefault(v => v.Id == c.VehicleId || v.PartnerContractId == c.Id);
                    return new
                    {
                        c.Id,
                        c.ContractCode,
                        c.VersionNumber,
                        c.VehicleId,
                        VehiclePlate = matchedVehicle?.LicensePlate ?? "Chưa gắn xe",
                        VehicleTitle = matchedVehicle != null ? $"{matchedVehicle.Make} {matchedVehicle.Model} ({matchedVehicle.Year})" : "Phương tiện hợp tác",
                        c.StartDate,
                        c.EndDate,
                        c.CommissionRate,
                        c.CompanyRate,
                        c.AgreedWeekdayRate,
                        c.AgreedWeekendRate,
                        c.AgreedHolidayRate,
                        c.MaxAdminDiscountPercent,
                        c.CustodyMode,
                        Status = c.Status.ToString(),
                        c.IsImmutable,
                        c.SignedDate,
                        c.OwnerConfirmationEvidence,
                        AppendixCount = c.Appendices.Count,
                        Appendices = c.Appendices.OrderBy(a => a.AppendixType).Select(a => new
                        {
                            a.Id,
                            a.AppendixCode,
                            AppendixType = a.AppendixType.ToString(),
                            a.Title,
                            a.ContentSummary,
                            a.EffectiveDate,
                            a.OwnerConfirmationEvidence
                        })
                    };
                }),
                Rentals = rentals,
                // Nhân viên không xem số tiền chia và đối soát của chủ xe
                FinancialChainSummary = !isAdmin ? null : new
                {
                    TotalCompletedTrips = rentals.Count(r => r.Status == "Completed"),
                    TotalEligibleRentalRevenue = rentals.Where(r => r.Status == "Completed").Sum(r => r.BaseRentalFee),
                    TotalExcludedDeposits = rentals.Sum(r => r.DepositAmount),
                    TotalOwnerGrossShare = rentals.Where(r => r.Status == "Completed").Sum(r => r.PartnerShareAmount),
                    TotalCompanyGrossShare = rentals.Where(r => r.Status == "Completed").Sum(r => r.CompanyShareAmount),
                    TotalDeductions = settlements.Sum(s => s.Deductions),
                    TotalPaidToOwner = settlements.Where(s => s.Status == "Paid").Sum(s => s.NetPayableAmount),
                    UnsettledRentalCount = rentals.Count(r => r.Status == "Completed" && !r.IsSettledWithPartner)
                },
                Settlements = isAdmin ? settlements : null,
                Incidents = incidents.Select(i => new
                {
                    i.Id,
                    i.IncidentCode,
                    LicensePlate = i.Vehicle?.LicensePlate ?? "",
                    IncidentType = i.IncidentType.ToString(),
                    i.OccurredAt,
                    i.OwnerNotifiedAt,
                    i.Summary,
                    i.ResponsibleParty,
                    i.EstimatedTotalLoss,
                    i.InsuranceCoveredAmount,
                    i.CustomerCompensatedAmount,
                    i.OwnerLiabilityAmount,
                    i.EvidenceReference,
                    i.Status
                }),
                Disputes = disputes.Select(d => new
                {
                    d.Id,
                    d.DisputeCode,
                    d.Title,
                    d.OwnerReason,
                    d.DisputedAmount,
                    Status = d.Status.ToString(),
                    d.FacilityResponse,
                    d.ResolutionMinutes,
                    d.AgreedAdjustmentNextPeriod,
                    d.ReportedAt,
                    d.ResolvedAt
                })
            }
        });
    }

    // =========================================================================
    // 3. DANH SÁCH ĐỐI SOÁT (Toàn hệ thống hoặc theo Chủ xe) KÈM TỪNG ĐƠN THUÊ & CHỨNG TỪ KHẤU TRỪ
    // =========================================================================
    [Authorize(Roles = "Admin")]
    [HttpGet("all-settlements")]
    public async Task<IActionResult> GetAllSettlements()
    {
        var isAdmin = User.IsInRole("Admin");

        var rawList = await _context.PartnerSettlements
            .AsNoTracking()
            .Include(s => s.Partner)
            .Include(s => s.Details).ThenInclude(d => d.Rental).ThenInclude(r => r!.Vehicle)
            .Include(s => s.DeductionItems)
            .Include(s => s.CreatedByUser)
            .Include(s => s.ConfirmedByAdmin)
            .Include(s => s.PaidByStaff)
            .OrderByDescending(s => s.CreatedAt)
            .ToListAsync();

        var data = rawList.Select(s => MapSettlementDto(s, isAdmin)).ToList();
        return Ok(new { success = true, total = data.Count, data });
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("{id}/settlements")]
    public async Task<IActionResult> GetPartnerSettlements(int id)
    {
        var isAdmin = User.IsInRole("Admin");
        var partner = await _context.Partners.FindAsync(id);
        if (partner == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đối tác." });
        }

        var rawList = await _context.PartnerSettlements
            .AsNoTracking()
            .Include(s => s.Partner)
            .Include(s => s.Details).ThenInclude(d => d.Rental).ThenInclude(r => r!.Vehicle)
            .Include(s => s.DeductionItems)
            .Include(s => s.CreatedByUser)
            .Include(s => s.ConfirmedByAdmin)
            .Include(s => s.PaidByStaff)
            .Where(s => s.PartnerId == id)
            .OrderByDescending(s => s.CreatedAt)
            .ToListAsync();

        var settlements = rawList.Select(s => MapSettlementDto(s, isAdmin)).ToList();
        return Ok(new { success = true, partnerName = partner.FullName, data = settlements });
    }

    // =========================================================================
    // 4. LẬP BẢNG ĐỐI SOÁT CHI TIẾT TỪNG ĐƠN THUÊ + BẮT BUỘC CHỨNG TỪ KHẤU TRỪ (Điều 8 & Mục 6)
    // =========================================================================
    [Authorize(Roles = "Admin")]
    [Authorize(Roles = "Admin")]
    [HttpPost("{id}/create-settlement")]
    public async Task<IActionResult> CreateSettlement(int id, [FromBody] CreateSettlementRequest request)
    {
        var partner = await _context.Partners
            .Include(p => p.PartnerVehicles)
            .FirstOrDefaultAsync(p => p.Id == id);

        if (partner == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy đối tác." });
        }

        // Mọi con số do máy chủ tự tính; người lập chỉ được khai các khoản có chứng từ
        const decimal MaxMoney = 1_000_000_000m;
        if (request.AdvanceAmount < 0 || request.AdvanceAmount > MaxMoney || request.DisputedHoldAmount < 0 || request.DisputedHoldAmount > MaxMoney || request.Deductions < 0 || request.Deductions > MaxMoney)
            return BadRequest(new { success = false, message = "Tạm ứng, khoản giữ lại và khấu trừ phải từ 0 đến 1 tỷ đồng." });
        if (request.AdvanceAmount > 0 && (request.AdvanceVoucherRef?.Trim().Length ?? 0) is < 3 or > 100)
            return BadRequest(new { success = false, message = "Khoản đã tạm ứng phải kèm số phiếu chi hoặc mã UNC đã chi cho chủ xe." });
        if (request.DisputedHoldAmount > 0 && !await _context.PartnerDisputeRecords.AnyAsync(d => d.PartnerId == id && (d.Status == PartnerDisputeStatus.Open || d.Status == PartnerDisputeStatus.UnderReview)))
            return BadRequest(new { success = false, message = "Chỉ được giữ lại tiền khi chủ xe có khiếu nại đang mở." });
        request.PriorAdjustmentAmount = 0; // điều chỉnh kỳ trước do máy chủ tự gom từ các kỳ và khiếu nại đã giải quyết
        var partnerVehicleIds = partner.PartnerVehicles.Select(v => v.Id).ToHashSet();
        foreach (var item in request.DeductionItems ?? new List<DeductionItemRequest>())
        {
            if (item.Category is < DeductionCategory.PeriodicMaintenance or > DeductionCategory.TrafficFine)
                return BadRequest(new { success = false, message = "Loại khấu trừ không hợp lệ. Tạm ứng nhập ở ô riêng, điều chỉnh kỳ trước do hệ thống tự tính." });
            if (item.Amount <= 0 || item.Amount > MaxMoney)
                return BadRequest(new { success = false, message = "Mỗi khoản khấu trừ phải lớn hơn 0 và không quá 1 tỷ đồng." });
            if ((item.Description?.Trim().Length ?? 0) is < 5 or > 300 || (item.ContractualBasis?.Trim().Length ?? 0) is < 5 or > 300 || (item.VoucherReference?.Trim().Length ?? 0) is < 3 or > 100)
                return BadRequest(new { success = false, message = "Mỗi khoản khấu trừ cần nội dung, căn cứ hợp đồng (5 đến 300 ký tự) và số chứng từ (3 đến 100 ký tự)." });
            if (item.VehicleId.HasValue && !partnerVehicleIds.Contains(item.VehicleId.Value))
                return BadRequest(new { success = false, message = "Xe của khoản khấu trừ không thuộc chủ xe này." });
            item.Description = item.Description!.Trim(); item.ContractualBasis = item.ContractualBasis!.Trim(); item.VoucherReference = item.VoucherReference!.Trim();
        }

        // Điều 8: đối soát và thanh toán hàng tháng. Kỳ là một tháng dương lịch đã kết thúc (giờ Việt Nam).
        var vnOffset = TimeSpan.FromHours(7);
        var nowVn = DateTime.UtcNow + vnOffset;
        DateTime monthStartVn;
        if (!string.IsNullOrWhiteSpace(request.Period))
        {
            if (!DateTime.TryParseExact(request.Period, "yyyy-MM", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out monthStartVn))
            {
                return BadRequest(new { success = false, message = "Kỳ đối soát phải có dạng năm-tháng, ví dụ 2026-11." });
            }
        }
        else
        {
            monthStartVn = new DateTime((request.StartDate + vnOffset).Year, (request.StartDate + vnOffset).Month, 1);
        }
        var monthEndVn = monthStartVn.AddMonths(1);
        if (monthEndVn > nowVn.Date)
        {
            return BadRequest(new { success = false, message = $"Tháng {monthStartVn:MM/yyyy} chưa kết thúc. Đối soát được lập từ ngày 01 của tháng sau." });
        }
        request.StartDate = monthStartVn - vnOffset;
        request.EndDate = monthEndVn - vnOffset - TimeSpan.FromTicks(1);

        // Chống trùng theo khoảng ngày giao nhau (dữ liệu cũ có kỳ ghi 00:00 hoặc 17:00 hôm trước, so mốc giờ sẽ lọt)
        var periodStart = request.StartDate;
        var periodEnd = request.EndDate;
        var duplicate = await _context.PartnerSettlements.AnyAsync(s =>
            s.PartnerId == id && s.Status != SettlementStatus.Cancelled
            && s.PeriodStartDate <= periodEnd && s.PeriodEndDate >= periodStart.AddHours(8));
        if (duplicate)
        {
            return BadRequest(new { success = false, message = $"Chủ xe này đã có bảng đối soát tháng {monthStartVn:MM/yyyy}." });
        }

        // Quy tắc Mục 6: Mọi khoản khấu trừ chi phí bắt buộc phải có Loại chi phí, Căn cứ hợp đồng, Số tiền và Số chứng từ!
        var structuredDeductions = request.DeductionItems ?? new List<DeductionItemRequest>();
        if (request.Deductions > 0 && structuredDeductions.Count == 0)
        {
            if (string.IsNullOrWhiteSpace(request.DeductionVoucherRef) || string.IsNullOrWhiteSpace(request.DeductionBasis))
            {
                return BadRequest(new
                {
                    success = false,
                    message = "Chặn khấu trừ không căn cứ (Điều 8 & Mục 6): Mọi khoản khấu trừ chi phí chủ xe chịu bắt buộc phải kê khai rõ Loại chi phí, Căn cứ điều khoản hợp đồng và Mã hóa đơn/chứng từ!"
                });
            }

            structuredDeductions.Add(new DeductionItemRequest
            {
                Category = DeductionCategory.PeriodicMaintenance,
                Description = request.Notes ?? "Chi phí bảo dưỡng/sửa chữa theo thỏa thuận",
                ContractualBasis = request.DeductionBasis,
                Amount = request.Deductions,
                VoucherReference = request.DeductionVoucherRef
            });
        }

        foreach (var item in structuredDeductions)
        {
            if (item.Amount != 0 && (string.IsNullOrWhiteSpace(item.ContractualBasis) || string.IsNullOrWhiteSpace(item.VoucherReference)))
            {
                return BadRequest(new
                {
                    success = false,
                    message = $"Khoản khấu trừ [{item.Description}] thiếu Căn cứ hợp đồng hoặc Mã chứng từ/hóa đơn hợp lệ!"
                });
            }
        }

        // Phụ lục 03: bảo dưỡng định kỳ chỉ được trừ khi hợp đồng ghi chủ xe chịu khoản này
        var partnerContracts = await _context.PartnerContracts
            .Where(c => c.PartnerId == id && c.IsImmutable)
            .Select(c => new { c.ContractCode, c.VehicleId, c.PeriodicMaintenancePayer, c.OwnerFeedbackBusinessDays })
            .ToListAsync();
        foreach (var item in structuredDeductions.Where(x => x.Category == DeductionCategory.PeriodicMaintenance && x.Amount > 0))
        {
            var applicable = item.VehicleId.HasValue
                ? partnerContracts.Where(c => c.VehicleId == item.VehicleId).ToList()
                : partnerContracts;
            if (applicable.Count == 0) continue;
            var facilityPays = applicable.Where(c => c.PeriodicMaintenancePayer == "Facility").ToList();
            if (facilityPays.Count == applicable.Count)
            {
                return BadRequest(new
                {
                    success = false,
                    message = $"Hợp đồng {string.Join(", ", facilityPays.Select(c => c.ContractCode))} quy định cơ sở chịu bảo dưỡng định kỳ (Phụ lục 03). Không được trừ khoản này vào phần chủ xe được hưởng."
                });
            }
            if (facilityPays.Count > 0)
            {
                return BadRequest(new { success = false, message = "Chủ xe có hợp đồng mỗi xe một quy định bảo dưỡng khác nhau. Hãy chọn xe cho khoản bảo dưỡng định kỳ." });
            }
        }

        if (request.AdvanceAmount > 0)
        {
            structuredDeductions.Add(new DeductionItemRequest
            {
                Category = DeductionCategory.AdvancePayment,
                Description = "Đã tạm ứng cho chủ xe trong kỳ",
                ContractualBasis = "Điều 8 - Tạm ứng trừ vào kỳ đối soát",
                Amount = request.AdvanceAmount,
                VoucherReference = request.AdvanceVoucherRef!.Trim()
            });
            request.AdvanceAmount = 0; // đã đưa vào danh sách khoản trừ, tránh trừ hai lần
        }

        var currentUserId = GetCurrentUserId();
        var vehicleIds = partner.PartnerVehicles.Select(v => v.Id).ToList();

        // Lấy các đơn thuê xe đã hoàn thành trong kỳ của các xe thuộc đối tác (Điều 5: Đơn vắt qua 2 kỳ ghi nhận vào kỳ hoàn tất quyết toán CompletedAt/EndDate)
        var completedRentals = await _context.Rentals
            .Include(r => r.Vehicle)
            .Where(r => vehicleIds.Contains(r.VehicleId)
                        && r.Status == RentalStatus.Completed
                        && !r.IsSettledWithPartner
                        && !_context.PartnerSettlementDetails.Any(d => d.RentalId == r.Id)
                        && r.Transactions.Any(t => t.TransactionType == TransactionType.RentalPayment)
                        // Lấy cả đơn của các tháng trước còn sót (chưa nằm trong kỳ nào), để chủ xe không bị mất tiền
                        && (r.CompletedAt ?? r.EndDate) <= request.EndDate)
            .ToListAsync();

        // Bồi thường hư hỏng thu của khách trên xe ký gửi là tiền sửa xe của chủ xe: trả lại đủ cho chủ xe
        var settledRentalIds = completedRentals.Select(r => r.Id).ToList();
        var damageByRental = await _context.VehicleDamages
            .Where(d => d.RentalId != null && settledRentalIds.Contains(d.RentalId.Value) && d.CompensationChargedToCustomer > 0)
            .GroupBy(d => d.RentalId!.Value)
            .Select(g => new { RentalId = g.Key, Amount = g.Sum(x => x.CompensationChargedToCustomer) })
            .ToDictionaryAsync(x => x.RentalId, x => x.Amount);
        var damageTotal = damageByRental.Values.Sum();

        // Tự động gom các bút toán điều chỉnh kỳ sau từ các khiếu nại đã giải quyết (ResolvedAgreed) chưa áp dụng
        var resolvedDisputesWithAdj = await _context.PartnerDisputeRecords
            .Where(d => d.PartnerId == id && d.Status == PartnerDisputeStatus.ResolvedAgreed && d.AgreedAdjustmentNextPeriod != 0)
            .ToListAsync();

        decimal priorAdjustment = request.PriorAdjustmentAmount;
        var carriedIn = await _context.PartnerSettlements
            .Where(x => x.PartnerId == id && x.Status != SettlementStatus.Cancelled && x.CarryForwardAmount < 0 && x.CarryForwardAppliedInId == null)
            .ToListAsync();
        foreach (var prev in carriedIn)
        {
            priorAdjustment += prev.CarryForwardAmount;
            structuredDeductions.Add(new DeductionItemRequest
            {
                Category = DeductionCategory.PriorPeriodAdjustment,
                Description = $"Kết chuyển phần chủ xe còn nợ từ kỳ {prev.SettlementCode}",
                ContractualBasis = "Điều 8 - Khoản khấu trừ vượt phần được chia chuyển sang kỳ sau",
                Amount = -prev.CarryForwardAmount,
                VoucherReference = prev.SettlementCode
            });
        }
        foreach (var disp in resolvedDisputesWithAdj)
        {
            priorAdjustment += disp.AgreedAdjustmentNextPeriod;
            structuredDeductions.Add(new DeductionItemRequest
            {
                Category = DeductionCategory.PriorPeriodAdjustment,
                Description = $"Bút toán điều chỉnh theo biên bản giải quyết khiếu nại #{disp.DisputeCode}",
                ContractualBasis = "Điều 9 & Điều 12 - Biên bản đối chiếu thống nhất kỳ trước",
                Amount = -disp.AgreedAdjustmentNextPeriod, // Dương là cộng thêm cho chủ xe
                VoucherReference = disp.DisputeCode
            });
            disp.AgreedAdjustmentNextPeriod = 0; // Đã kết chuyển xong
        }

        // TỔNG DOANH THU THUẦN ĐỦ ĐIỀU KIỆN TÍNH CHIA (ĐIỀU 5: TIỀN THUÊ THỰC THU SAU GIẢM GIÁ HỢP LỆ, LOẠI TRỪ 100% TIỀN CỌC, PHÍ GIAO XE & TIỀN PHẠT)
        var totalRentalRevenue = completedRentals.Sum(r => Math.Max(0, r.BaseRentalFee));
        var defaultShareRate = partner.RevenueSharePercentage;

        decimal sharedAmount = 0m;
        foreach (var r in completedRentals)
        {
            var eligibleTripRevenue = Math.Max(0, r.BaseRentalFee);
            var rateForTrip = r.PartnerCommissionRateSnapshot ?? defaultShareRate;
            var itemShared = (r.PartnerShareAmount > 0)
                ? r.PartnerShareAmount
                : Math.Round(eligibleTripRevenue * (rateForTrip / 100.00m), 0);
            sharedAmount += itemShared;
        }

        var totalValidDeductions = structuredDeductions
            .Where(x => x.Category != DeductionCategory.PriorPeriodAdjustment && x.Category != DeductionCategory.AdvancePayment)
            .Sum(x => x.Amount);

        var advanceAmount = request.AdvanceAmount + structuredDeductions
            .Where(x => x.Category == DeductionCategory.AdvancePayment)
            .Sum(x => x.Amount);

        var disputedHold = request.DisputedHoldAmount;
        if (disputedHold > sharedAmount + damageTotal)
            return BadRequest(new { success = false, message = $"Khoản giữ lại {disputedHold:N0} đ lớn hơn phần chủ xe được hưởng kỳ này ({sharedAmount + damageTotal:N0} đ)." });
        var rawNet = sharedAmount + damageTotal - totalValidDeductions - advanceAmount + priorAdjustment - disputedHold;
        var netPayable = Math.Max(0, rawNet);
        var carryForward = Math.Min(0, rawNet); // không làm mất khoản chủ xe còn nợ

        var now = DateTime.UtcNow;
        var settlementCode = await NextMonthlyCodeAsync(_context.PartnerSettlements.Select(x => x.SettlementCode), "DS", now);

        var settlement = new PartnerSettlement
        {
            SettlementCode = settlementCode,
            PartnerId = partner.Id,
            PeriodStartDate = request.StartDate,
            PeriodEndDate = request.EndDate,
            TotalRentalRevenue = totalRentalRevenue,
            RevenueShareRate = defaultShareRate,
            SharedAmount = sharedAmount,
            Deductions = totalValidDeductions,
            AdvanceAmount = advanceAmount,
            PriorAdjustmentAmount = priorAdjustment,
            DisputedHoldAmount = disputedHold,
            DamageCompensationAmount = damageTotal,
            NetPayableAmount = netPayable,
            CarryForwardAmount = carryForward,
            Status = SettlementStatus.Draft,
            IsLocked = false,
            CreatedByUserId = currentUserId,
            SentToOwnerAt = now,
            FeedbackDeadlineAt = AddBusinessDays(now, partnerContracts.Select(c => c.OwnerFeedbackBusinessDays).DefaultIfEmpty(5).Max()), // Điều 8: ngày làm việc
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? $"Đối soát tháng {monthStartVn:MM/yyyy}" : request.Notes,
            CreatedAt = now
        };

        foreach (var r in completedRentals)
        {
            var eligibleTripRevenue = Math.Max(0, r.BaseRentalFee);
            var rateForTrip = r.PartnerCommissionRateSnapshot ?? defaultShareRate;
            var itemShared = (r.PartnerShareAmount > 0)
                ? r.PartnerShareAmount
                : Math.Round(eligibleTripRevenue * (rateForTrip / 100.00m), 0);

            settlement.Details.Add(new PartnerSettlementDetail
            {
                RentalId = r.Id,
                RentalRevenue = eligibleTripRevenue,
                SharedAmount = itemShared,
                DeductionAmount = 0,
                DamageCredit = damageByRental.GetValueOrDefault(r.Id),
                Notes = $"Đơn #{r.BookingCode} • Xe {r.Vehicle?.LicensePlate} • Tỷ lệ snapshot thời điểm thuê: {rateForTrip}% (Cọc {r.DepositAmount:N0}đ đã loại trừ)"
                    + ((r.CompletedAt ?? r.EndDate) < request.StartDate ? $" • Đơn hoàn tất {(r.CompletedAt ?? r.EndDate) + vnOffset:dd/MM/yyyy}, kỳ trước còn sót, gộp vào kỳ này" : "")
            });

            r.IsSettledWithPartner = true;
        }

        foreach (var di in structuredDeductions)
        {
            settlement.DeductionItems.Add(new PartnerSettlementDeduction
            {
                VehicleId = di.VehicleId,
                Category = di.Category,
                Description = di.Description,
                ContractualBasis = di.ContractualBasis,
                Amount = di.Amount,
                VoucherReference = di.VoucherReference,
                VoucherDocumentUrl = di.VoucherDocumentUrl,
                IsOwnerApproved = false, // chỉ thành "đã đồng ý" khi chốt kèm xác nhận của chủ xe
                CreatedByUserId = currentUserId,
                CreatedAt = now
            });
        }

        _context.PartnerSettlements.Add(settlement);

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = currentUserId,
            Action = "CREATE_PARTNER_SETTLEMENT",
            EntityName = "PartnerSettlement",
            EntityId = partner.Id,
            NewValues = JsonSerializer.Serialize(new
            {
                settlementCode,
                Partner = partner.FullName,
                TripsCount = completedRentals.Count,
                totalRentalRevenue,
                sharedAmount,
                damageTotal,
                totalValidDeductions,
                advanceAmount,
                priorAdjustment,
                netPayable,
                carryForward
            }),
            Timestamp = now
        });

        await _context.SaveChangesAsync();

        if (carriedIn.Count > 0)
        {
            foreach (var prev in carriedIn) prev.CarryForwardAppliedInId = settlement.Id;
            await _context.SaveChangesAsync();
        }

        return Ok(new
        {
            success = true,
            message = $"Đã lập bảng đối soát tháng {monthStartVn:MM/yyyy} [{settlementCode}] gồm {completedRentals.Count} đơn thuê và {structuredDeductions.Count} khoản chi phí. Hạn chủ xe phản hồi: {(settlement.FeedbackDeadlineAt!.Value + vnOffset):dd/MM/yyyy}." + (carryForward < 0 ? $" Chủ xe còn nợ {-carryForward:N0} đ, kết chuyển sang kỳ sau." : ""),
            settlementId = settlement.Id,
            settlementCode = settlement.SettlementCode,
            totalRentalRevenue,
            sharedAmount,
            netPayable
        });
    }

    // =========================================================================
    // 4b. HUỶ BẢNG ĐỐI SOÁT CHƯA CHI TRẢ (lập nhầm, trùng kỳ): mở khoá các chuyến để lập lại
    // =========================================================================
    [HttpPost("settlements/{id}/cancel")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CancelSettlement(int id, [FromBody] CancelSettlementRequest request)
    {
        var settlement = await _context.PartnerSettlements
            .Include(x => x.Details)
            .Include(x => x.DeductionItems)
            .FirstOrDefaultAsync(x => x.Id == id);
        if (settlement == null) return NotFound(new { success = false, message = "Không tìm thấy bảng đối soát." });

        if (settlement.Status == SettlementStatus.Paid)
        {
            return BadRequest(new { success = false, message = "Bảng đối soát đã chi trả không huỷ được; sai sót xử lý bằng khiếu nại và bút toán điều chỉnh kỳ sau." });
        }
        if (settlement.Status == SettlementStatus.Cancelled)
        {
            return BadRequest(new { success = false, message = "Bảng đối soát này đã huỷ." });
        }
        if (string.IsNullOrWhiteSpace(request?.Reason) || request.Reason.Trim().Length < 10)
        {
            return BadRequest(new { success = false, message = "Ghi lý do huỷ (ít nhất 10 ký tự) để lưu vào nhật ký." });
        }
        if (settlement.CarryForwardAppliedInId != null)
        {
            return BadRequest(new { success = false, message = "Khoản kết chuyển của bảng này đã được kỳ sau sử dụng; huỷ kỳ sau trước." });
        }

        var rentalIds = settlement.Details.Select(d => d.RentalId).ToList();
        var rentals = await _context.Rentals.Where(r => rentalIds.Contains(r.Id)).ToListAsync();
        foreach (var r in rentals) r.IsSettledWithPartner = false;
        _context.PartnerSettlementDetails.RemoveRange(settlement.Details);

        // trả lại các khoản kết chuyển và bút toán khiếu nại mà bảng này đã dùng
        var carried = await _context.PartnerSettlements.Where(x => x.CarryForwardAppliedInId == id).ToListAsync();
        foreach (var prev in carried) prev.CarryForwardAppliedInId = null;
        var disputeCodes = settlement.DeductionItems
            .Where(d => d.Category == DeductionCategory.PriorPeriodAdjustment && d.VoucherReference != null)
            .GroupBy(d => d.VoucherReference!)
            .ToDictionary(g => g.Key, g => g.Sum(d => d.Amount));
        if (disputeCodes.Count > 0)
        {
            var disputes = await _context.PartnerDisputeRecords.Where(d => disputeCodes.Keys.Contains(d.DisputeCode)).ToListAsync();
            foreach (var d in disputes) d.AgreedAdjustmentNextPeriod = -disputeCodes[d.DisputeCode];
        }

        var adminId = GetCurrentUserId();
        settlement.Status = SettlementStatus.Cancelled;
        settlement.IsLocked = true;
        settlement.CancelledAt = DateTime.UtcNow;
        settlement.CancellationReason = request.Reason.Trim();
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = adminId,
            Action = "CANCEL_PARTNER_SETTLEMENT",
            EntityName = "PartnerSettlement",
            EntityId = settlement.Id,
            NewValues = JsonSerializer.Serialize(new { settlement.SettlementCode, reason = settlement.CancellationReason, releasedTrips = rentalIds }),
            Timestamp = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã huỷ bảng đối soát {settlement.SettlementCode}; {rentalIds.Count} chuyến được mở lại để lập kỳ khác." });
    }

    // =========================================================================
    // 5. CHỐT & KHÓA BẢNG ĐỐI SOÁT (Lưu Snapshot công thức + Cảnh báo phân tách nhiệm vụ)
    // =========================================================================
    [HttpPost("settlements/{id}/confirm")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ConfirmSettlement(int id, [FromBody] ConfirmSettlementRequest? req = null)
    {
        var settlement = await _context.PartnerSettlements
            .Include(s => s.Details)
            .Include(s => s.DeductionItems)
            .FirstOrDefaultAsync(s => s.Id == id);

        if (settlement == null) return NotFound(new { success = false, message = "Không tìm thấy bảng đối soát." });

        if (settlement.IsLocked || settlement.Status == SettlementStatus.Paid)
        {
            return BadRequest(new { success = false, message = "Bảng đối soát này đã được chốt khóa sổ trước đó. Không thể sửa trực tiếp!" });
        }

        var adminId = GetCurrentUserId();
        var now = DateTime.UtcNow;

        // Người lập không tự chốt bảng của mình
        if (settlement.CreatedByUserId == adminId)
            return StatusCode(403, new { success = false, message = "Bạn là người lập bảng này. Một quản trị viên khác phải kiểm tra và chốt." });
        if (await _context.PartnerDisputeRecords.AnyAsync(d => d.SettlementId == id && (d.Status == PartnerDisputeStatus.Open || d.Status == PartnerDisputeStatus.UnderReview)))
            return BadRequest(new { success = false, message = "Chủ xe đang khiếu nại bảng này. Giải quyết khiếu nại trước khi chốt." });

        // Bằng chứng chủ xe đồng ý: phản hồi thật qua một kênh, hoặc đã quá hạn phản hồi mà không khiếu nại (Điều 8)
        var channels = new[] { "Zalo", "Điện thoại", "Trực tiếp", "Email", "Văn bản" };
        var channel = req?.OwnerResponseChannel?.Trim();
        var note = req?.OwnerConfirmationNote?.Trim();
        string ownerEvidence;
        if (!string.IsNullOrEmpty(channel))
        {
            if (!channels.Contains(channel)) return BadRequest(new { success = false, message = "Kênh xác nhận phải là Zalo, Điện thoại, Trực tiếp, Email hoặc Văn bản." });
            if (note == null || note.Length < 15 || note.Length > 1000) return BadRequest(new { success = false, message = "Ghi lại chủ xe đã xác nhận thế nào (15 đến 1.000 ký tự), ví dụ ai xác nhận, lúc nào." });
            ownerEvidence = note;
            settlement.OwnerResponseChannel = channel;
            settlement.OwnerRespondedAt = now;
        }
        else if (settlement.FeedbackDeadlineAt.HasValue && settlement.FeedbackDeadlineAt.Value < now)
        {
            ownerEvidence = $"Chủ xe không phản hồi đến hạn {settlement.FeedbackDeadlineAt.Value.AddHours(7):dd/MM/yyyy}; số liệu được coi là đã đồng ý theo Điều 8."
                + (string.IsNullOrEmpty(note) ? "" : " " + note);
            settlement.OwnerResponseChannel = "Quá hạn phản hồi";
        }
        else
        {
            return BadRequest(new { success = false, message = $"Chưa có xác nhận của chủ xe và chưa hết hạn phản hồi ({settlement.FeedbackDeadlineAt?.AddHours(7):dd/MM/yyyy}). Ghi lại kênh và nội dung chủ xe đã xác nhận." });
        }

        // Lưu ảnh chụp bất biến dữ liệu giao dịch và công thức tính tại thời điểm chốt (Mục 6)
        var snapshot = new
        {
            LockedAtUtc = now,
            Formula = "NetPayable = SharedAmount + DamageCompensationAmount - ValidDeductions - AdvanceAmount + PriorAdjustmentAmount - DisputedHoldAmount",
            OwnerEvidence = ownerEvidence,
            settlement.OwnerResponseChannel,
            CreatedBy = settlement.CreatedByUserId,
            ConfirmedBy = adminId,
            settlement.TotalRentalRevenue,
            CompanyPortion = settlement.TotalRentalRevenue - settlement.SharedAmount,
            OwnerPortion = settlement.SharedAmount,
            settlement.DamageCompensationAmount,
            settlement.Deductions,
            settlement.AdvanceAmount,
            settlement.PriorAdjustmentAmount,
            settlement.DisputedHoldAmount,
            settlement.NetPayableAmount,
            TripCount = settlement.Details.Count,
            DeductionVouchers = settlement.DeductionItems.Select(x => new { x.Description, x.Amount, x.VoucherReference, x.ContractualBasis })
        };

        settlement.Status = SettlementStatus.Confirmed;
        settlement.IsLocked = true;
        foreach (var item in settlement.DeductionItems) item.IsOwnerApproved = true;
        settlement.ConfirmedByAdminId = adminId;
        settlement.OwnerConfirmationNote = ownerEvidence;
        settlement.CalculationSnapshotJson = JsonSerializer.Serialize(snapshot);

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = adminId,
            Action = "LOCK_AND_CONFIRM_PARTNER_SETTLEMENT",
            EntityName = "PartnerSettlement",
            EntityId = settlement.Id,
            NewValues = settlement.CalculationSnapshotJson,
            Timestamp = now
        });

        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = "Đã chốt khóa sổ bảng đối soát và chụp Snapshot công thức tính bất biến! Mọi chênh lệch phát sinh sau thời điểm này phải lập bút toán điều chỉnh ở kỳ sau."
        });
    }

    // =========================================================================
    // 6. CHẶN SỬA ĐỐI SOÁT ĐÃ KHÓA (Enforce Mục 6)
    // =========================================================================
    [HttpPut("settlements/{id}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> BlockDirectEditOnLockedSettlement(int id)
    {
        var settlement = await _context.PartnerSettlements.FindAsync(id);
        if (settlement == null) return NotFound(new { success = false, message = "Không tìm thấy bảng đối soát." });

        if (settlement.IsLocked || settlement.Status != SettlementStatus.Draft)
        {
            return BadRequest(new
            {
                success = false,
                message = "Quy tắc Mục 6: Bảng đối soát đã khóa sổ hoặc đã thanh toán tuyệt đối KHÔNG được sửa trực tiếp! Vui lòng mở hồ sơ Khiếu nại/Điều chỉnh để kết chuyển bút toán điều chỉnh sang kỳ đối soát tiếp theo."
            });
        }

        return Ok(new { success = true });
    }

    // =========================================================================
    // 7. XÁC NHẬN THANH TOÁN CHỦ XE (Bắt buộc Mã giao dịch / Chứng từ UNC - Mục 6)
    // =========================================================================
    [HttpPost("settlements/{id}/pay")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> PaySettlement(int id, [FromBody] PaySettlementRequest request)
    {
        var settlement = await _context.PartnerSettlements
            .Include(s => s.Partner)
            .FirstOrDefaultAsync(s => s.Id == id);

        if (settlement == null) return NotFound(new { success = false, message = "Không tìm thấy bảng đối soát." });

        if (settlement.Status == SettlementStatus.Paid)
        {
            return BadRequest(new { success = false, message = "Bảng đối soát này đã được thanh toán hoàn tất trước đó!" });
        }

        if (settlement.Status != SettlementStatus.Confirmed)
        {
            return BadRequest(new { success = false, message = "Phải chốt xác nhận số liệu đối soát trước khi xác nhận chi trả thanh toán!" });
        }

        var receiptRef = request.ReceiptReference?.Trim();
        if (receiptRef == null || receiptRef.Length < 6 || receiptRef.Length > 100)
        {
            return BadRequest(new { success = false, message = "Nhập mã giao dịch ngân hàng (UNC) hoặc số phiếu chi, 6 đến 100 ký tự." });
        }
        var cash = request.PaymentMethodName?.StartsWith("Tiền mặt", StringComparison.OrdinalIgnoreCase) == true;
        if ((request.Notes?.Length ?? 0) > 500) return BadRequest(new { success = false, message = "Ghi chú tối đa 500 ký tự." });
        if (await _context.PartnerSettlements.AnyAsync(s => s.Id != id && s.PaymentReceiptReference == receiptRef)
            || await _context.OperatingExpenses.AnyAsync(e => e.ReferenceCode == receiptRef && e.VoidedAt == null))
        {
            return BadRequest(new { success = false, message = $"Chứng từ {receiptRef} đã dùng cho một khoản chi khác." });
        }

        var adminId = GetCurrentUserId();
        var now = DateTime.UtcNow;

        // Tiền ra phải nằm trong sổ chi: một dòng chi trả chủ xe gắn với bảng đối soát
        if (settlement.NetPayableAmount > 0)
        {
            await ExpenseLedger.AddAsync(_context, ExpenseCategory.PartnerPayout, settlement.NetPayableAmount,
                cash ? PaymentMethod.Cash : PaymentMethod.BankTransferManual, receiptRef,
                $"Chi trả chủ xe {settlement.Partner?.FullName} theo bảng {settlement.SettlementCode}", adminId, now, settlementId: settlement.Id);
        }

        settlement.Status = SettlementStatus.Paid;
        settlement.IsLocked = true;
        settlement.PaidAt = now;
        settlement.PaidByStaffId = adminId;
        settlement.PaymentMethodName = cash ? "Tiền mặt" : "Chuyển khoản ngân hàng";
        settlement.PaymentReceiptReference = receiptRef;
        settlement.PaymentVoucherUrl = request.PaymentVoucherUrl;
        settlement.Notes = string.IsNullOrWhiteSpace(request.Notes) ? settlement.Notes : $"{settlement.Notes} | Thanh toán: {request.Notes}";

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = adminId,
            Action = "PAY_PARTNER_SETTLEMENT",
            EntityName = "PartnerSettlement",
            EntityId = settlement.Id,
            NewValues = JsonSerializer.Serialize(new
            {
                settlement.SettlementCode,
                Partner = settlement.Partner?.FullName,
                Amount = settlement.NetPayableAmount,
                settlement.PaymentMethodName,
                settlement.PaymentReceiptReference,
                PaidAt = now
            }),
            Timestamp = now
        });

        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = $"Đã ghi nhận thanh toán {settlement.NetPayableAmount:N0} VNĐ cho chủ xe {settlement.Partner?.FullName} (Chứng từ: {settlement.PaymentReceiptReference})!",
            receiptCode = settlement.PaymentReceiptReference,
            paidAt = settlement.PaidAt
        });
    }

    // =========================================================================
    // 8. QUẢN LÝ SỰ CỐ, TAI NẠN & VI PHẠM GIAO THÔNG XE ĐỐI TÁC (Điều 7)
    // =========================================================================
    [HttpGet("incidents")]
    public async Task<IActionResult> GetPartnerIncidents()
    {
        var list = await _context.PartnerVehicleIncidents
            .AsNoTracking()
            .Include(i => i.Partner)
            .Include(i => i.Vehicle)
            .Include(i => i.Rental)
            .OrderByDescending(i => i.OccurredAt)
            .Select(i => new
            {
                i.Id,
                i.IncidentCode,
                i.PartnerId,
                PartnerName = i.Partner != null ? i.Partner.FullName : "",
                i.VehicleId,
                LicensePlate = i.Vehicle != null ? i.Vehicle.LicensePlate : "",
                VehicleTitle = i.Vehicle != null ? $"{i.Vehicle.Make} {i.Vehicle.Model}" : "",
                BookingCode = i.RentalId != null ? i.Rental!.BookingCode : null,
                IncidentType = i.IncidentType.ToString(),
                i.OccurredAt,
                i.OwnerNotifiedAt,
                i.Summary,
                i.ResponsibleParty,
                i.EstimatedTotalLoss,
                i.InsuranceCoveredAmount,
                i.InsuranceDeductibleAmount,
                i.CustomerCompensatedAmount,
                i.OwnerLiabilityAmount,
                i.EvidenceReference,
                i.Status,
                i.CreatedAt
            })
            .ToListAsync();

        return Ok(new { success = true, total = list.Count, data = list });
    }

    [HttpPost("incidents")]
    public async Task<IActionResult> CreatePartnerIncident([FromBody] CreatePartnerIncidentDto dto)
    {
        var vehicle = await _context.Vehicles.FindAsync(dto.VehicleId);
        if (vehicle == null || !vehicle.PartnerId.HasValue)
        {
            return BadRequest(new { success = false, message = "Phương tiện không hợp lệ hoặc không phải xe đối tác." });
        }
        decimal[] amounts = { dto.EstimatedTotalLoss, dto.InsuranceCoveredAmount, dto.InsuranceDeductibleAmount, dto.CustomerCompensatedAmount, dto.OwnerLiabilityAmount };
        if (amounts.Any(a => a < 0 || a > 10_000_000_000m))
            return BadRequest(new { success = false, message = "Các khoản tiền sự cố từ 0 đến 10 tỷ đồng." });
        if (string.IsNullOrWhiteSpace(dto.Summary) || dto.Summary.Length > 1000 || (dto.EvidenceReference?.Length ?? 0) > 500 || (dto.ResponsibleParty?.Length ?? 0) > 100)
            return BadRequest(new { success = false, message = "Ghi tóm tắt sự cố (tối đa 1.000 ký tự); chứng cứ 500 ký tự." });
        if (dto.OccurredAt is { } occurred && (occurred > DateTime.UtcNow.AddMinutes(5) || occurred < DateTime.UtcNow.AddYears(-1)))
            return BadRequest(new { success = false, message = "Thời điểm xảy ra sự cố không hợp lý." });
        if (dto.RentalId.HasValue && !await _context.Rentals.AnyAsync(r => r.Id == dto.RentalId && r.VehicleId == vehicle.Id))
            return BadRequest(new { success = false, message = "Đơn thuê không thuộc xe này." });

        var now = DateTime.UtcNow;
        var code = await NextMonthlyCodeAsync(_context.PartnerVehicleIncidents.Select(i => i.IncidentCode), "SC", now);

        var incident = new PartnerVehicleIncident
        {
            IncidentCode = code,
            PartnerId = vehicle.PartnerId.Value,
            VehicleId = vehicle.Id,
            RentalId = dto.RentalId,
            IncidentType = dto.IncidentType,
            OccurredAt = dto.OccurredAt ?? now,
            OwnerNotifiedAt = dto.NotifyOwnerImmediately ? now : null,
            Summary = dto.Summary,
            ResponsibleParty = dto.ResponsibleParty ?? "Khách thuê",
            EstimatedTotalLoss = dto.EstimatedTotalLoss,
            InsuranceCoveredAmount = dto.InsuranceCoveredAmount,
            InsuranceDeductibleAmount = dto.InsuranceDeductibleAmount,
            CustomerCompensatedAmount = dto.CustomerCompensatedAmount,
            OwnerLiabilityAmount = dto.OwnerLiabilityAmount,
            EvidenceReference = string.IsNullOrWhiteSpace(dto.EvidenceReference) ? null : dto.EvidenceReference.Trim(),
            Status = "Open",
            CreatedByUserId = GetCurrentUserId(),
            CreatedAt = now
        };

        _context.PartnerVehicleIncidents.Add(incident);

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = GetCurrentUserId(),
            Action = "REPORT_PARTNER_VEHICLE_INCIDENT",
            EntityName = "PartnerVehicleIncident",
            EntityId = vehicle.Id,
            NewValues = JsonSerializer.Serialize(new { code, vehicle.LicensePlate, Type = dto.IncidentType.ToString(), dto.Summary, OwnerNotified = dto.NotifyOwnerImmediately }),
            Timestamp = now
        });

        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã lập hồ sơ sự cố/vi phạm [{code}] và ghi nhận bằng chứng thông báo cho chủ xe!", incidentCode = code });
    }

    // =========================================================================
    // 9. KHIẾU NẠI ĐỐI SOÁT & NHẬT KÝ KIỂM TOÁN LỊCH SỬ XỬ LÝ (Điều 9, Điều 12 & Phân hệ 8)
    // =========================================================================
    [HttpGet("disputes")]
    public async Task<IActionResult> GetPartnerDisputes()
    {
        var list = await _context.PartnerDisputeRecords
            .AsNoTracking()
            .Include(d => d.Partner)
            .Include(d => d.Settlement)
            .OrderByDescending(d => d.ReportedAt)
            .Select(d => new
            {
                d.Id,
                d.DisputeCode,
                d.PartnerId,
                PartnerName = d.Partner != null ? d.Partner.FullName : "",
                d.SettlementId,
                SettlementCode = d.Settlement != null ? d.Settlement.SettlementCode : null,
                d.Title,
                d.OwnerReason,
                d.DisputedAmount,
                Status = d.Status.ToString(),
                d.FacilityResponse,
                d.ResolutionMinutes,
                d.AgreedAdjustmentNextPeriod,
                d.ReportedAt,
                d.ResponseDeadlineAt,
                d.ResolvedAt
            })
            .ToListAsync();

        return Ok(new { success = true, total = list.Count, data = list });
    }

    [HttpPost("disputes")]
    public async Task<IActionResult> CreatePartnerDispute([FromBody] CreatePartnerDisputeDto dto)
    {
        var partner = await _context.Partners.FindAsync(dto.PartnerId);
        if (partner == null) return NotFound(new { success = false, message = "Không tìm thấy chủ xe." });
        if (string.IsNullOrWhiteSpace(dto.Title)) return BadRequest(new { success = false, message = "Nhập nội dung khiếu nại." });
        if (dto.DisputedAmount < 0) return BadRequest(new { success = false, message = "Số tiền khiếu nại không được âm." });
        PartnerSettlement? disputedSettlement = null;
        if (dto.SettlementId.HasValue)
        {
            disputedSettlement = await _context.PartnerSettlements.FindAsync(dto.SettlementId.Value);
            // Kỳ đối soát phải đúng của chủ xe đang khiếu nại
            if (disputedSettlement == null || disputedSettlement.PartnerId != partner.Id)
            {
                return BadRequest(new { success = false, message = "Kỳ đối soát được chọn không thuộc chủ xe này." });
            }
            if (dto.DisputedAmount > disputedSettlement.SharedAmount)
            {
                return BadRequest(new { success = false, message = $"Số tiền khiếu nại không được lớn hơn phần chủ xe được chia của kỳ ({disputedSettlement.SharedAmount:N0} đ)." });
            }
        }
        if (dto.PartnerContractId.HasValue && !await _context.PartnerContracts.AnyAsync(c => c.Id == dto.PartnerContractId.Value && c.PartnerId == partner.Id))
        {
            return BadRequest(new { success = false, message = "Hợp đồng được chọn không thuộc chủ xe này." });
        }
        // Treo tiền làm đổi số chi trả của kỳ, nên chỉ Admin được làm
        var holdsMoney = disputedSettlement != null && dto.DisputedAmount > 0 && !disputedSettlement.IsLocked && disputedSettlement.Status == SettlementStatus.Draft;
        if (holdsMoney && !User.IsInRole("Admin"))
        {
            return StatusCode(403, new { success = false, message = "Khiếu nại có treo tiền kỳ đối soát chỉ Admin được ghi. Nhân viên ghi khiếu nại không kèm số tiền, Admin sẽ xem xét." });
        }
        var now = DateTime.UtcNow;
        var code = await NextMonthlyCodeAsync(_context.PartnerDisputeRecords.Select(d => d.DisputeCode), "KN", now);

        var dispute = new PartnerDisputeRecord
        {
            DisputeCode = code,
            PartnerId = dto.PartnerId,
            SettlementId = dto.SettlementId,
            PartnerContractId = dto.PartnerContractId,
            Title = dto.Title,
            OwnerReason = dto.OwnerReason,
            DisputedAmount = dto.DisputedAmount,
            Status = PartnerDisputeStatus.Open,
            ReportedAt = now,
            ResponseDeadlineAt = now.AddDays(3)
        };

        // Nếu bảng đối soát vẫn đang ở trạng thái Draft, tạm treo khoản tranh chấp để phần không tranh chấp vẫn được chi trả đúng hạn (Điều 9)
        if (holdsMoney)
        {
            var st = disputedSettlement!;
            {
                st.DisputedHoldAmount += dto.DisputedAmount;
                st.NetPayableAmount = Math.Max(0, st.SharedAmount - st.Deductions - st.AdvanceAmount + st.PriorAdjustmentAmount - st.DisputedHoldAmount);
            }
        }

        _context.PartnerDisputeRecords.Add(dispute);

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = GetCurrentUserId(),
            Action = "CREATE_PARTNER_DISPUTE",
            EntityName = "PartnerDisputeRecord",
            EntityId = partner.Id,
            NewValues = JsonSerializer.Serialize(new { code, Partner = partner.FullName, dto.Title, dto.DisputedAmount }),
            Timestamp = now
        });

        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã ghi nhận phản hồi/khiếu nại [{code}] của chủ xe. Phần tiền không tranh chấp vẫn được đảm bảo thanh toán đúng hạn!", disputeCode = code });
    }

    [HttpPut("disputes/{id}/resolve")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ResolvePartnerDispute(int id, [FromBody] ResolvePartnerDisputeDto dto)
    {
        var dispute = await _context.PartnerDisputeRecords.FindAsync(id);
        if (dispute == null) return NotFound(new { success = false, message = "Không tìm thấy hồ sơ khiếu nại." });

        var adminId = GetCurrentUserId();
        var now = DateTime.UtcNow;

        dispute.FacilityResponse = dto.FacilityResponse;
        dispute.ResolutionMinutes = dto.ResolutionMinutes;
        dispute.AgreedAdjustmentNextPeriod = dto.AgreedAdjustmentNextPeriod;
        dispute.Status = dto.IsAgreed ? PartnerDisputeStatus.ResolvedAgreed : PartnerDisputeStatus.Escalated;
        dispute.ResolvedAt = now;
        dispute.HandledByAdminId = adminId;

        _context.AuditLogs.Add(new AuditLog
        {
            UserId = adminId,
            Action = "RESOLVE_PARTNER_DISPUTE",
            EntityName = "PartnerDisputeRecord",
            EntityId = dispute.Id,
            NewValues = JsonSerializer.Serialize(new { dispute.DisputeCode, Status = dispute.Status.ToString(), dto.ResolutionMinutes, dto.AgreedAdjustmentNextPeriod }),
            Timestamp = now
        });

        await _context.SaveChangesAsync();
        return Ok(new
        {
            success = true,
            message = dto.AgreedAdjustmentNextPeriod != 0
                ? $"Đã lập biên bản thống nhất xử lý khiếu nại! Bút toán điều chỉnh ({dto.AgreedAdjustmentNextPeriod:N0} VNĐ) sẽ tự động kết chuyển vào kỳ đối soát tiếp theo."
                : "Đã lưu biên bản xử lý khiếu nại thành công."
        });
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("governance-audit-logs")]
    public async Task<IActionResult> GetPartnerGovernanceAuditLogs()
    {
        var partnerEntities = new[]
        {
            "PartnerRegistration", "VehicleInspectionRecord", "PartnerContract",
            "PartnerSettlement", "PartnerVehicleIncident", "PartnerDisputeRecord", "Vehicle"
        };

        var logs = await _context.AuditLogs
            .AsNoTracking()
            .Include(a => a.User)
            .Where(a => partnerEntities.Contains(a.EntityName))
            .OrderByDescending(a => a.Timestamp)
            .Take(100)
            .Select(a => new
            {
                a.Id,
                a.Action,
                a.EntityName,
                a.EntityId,
                ActorName = a.User != null ? a.User.FullName : "Khách công khai / Hệ thống",
                ActorRole = a.User != null ? a.User.Role.ToString() : "Public",
                a.OldValues,
                a.NewValues,
                a.Timestamp
            })
            .ToListAsync();

        return Ok(new { success = true, total = logs.Count, data = logs });
    }

    // =========================================================================
    // HELPER METHODS
    // =========================================================================
    private static DateTime AddBusinessDays(DateTime start, int days)
    {
        var d = start;
        var added = 0;
        while (added < Math.Max(1, days))
        {
            d = d.AddDays(1);
            if (d.DayOfWeek != DayOfWeek.Saturday && d.DayOfWeek != DayOfWeek.Sunday) added++;
        }
        return d;
    }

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

    private int GetCurrentUserId()
    {
        var claim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return int.TryParse(claim, out var id) && id > 0 ? id : throw new UnauthorizedAccessException("Thiếu danh tính người dùng.");
    }

    private static string MaskCode(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "Chưa cập nhật";
        var s = raw.Trim();
        if (s.Length <= 4) return "****";
        return $"{s[..3]}*****{s[^3..]}";
    }

    private static object MapSettlementDto(PartnerSettlement s, bool isAdmin) => new
    {
        s.Id,
        s.SettlementCode,
        s.PartnerId,
        PartnerName = s.Partner?.FullName ?? "",
        PartnerPhone = isAdmin ? (s.Partner?.PhoneNumber ?? "") : MaskCode(s.Partner?.PhoneNumber),
        BankName = s.Partner?.BankName ?? "",
        BankAccountNumber = isAdmin ? (s.Partner?.BankAccountNumber ?? "") : MaskCode(s.Partner?.BankAccountNumber),
        StartDate = s.PeriodStartDate,
        EndDate = s.PeriodEndDate,
        s.PeriodStartDate,
        s.PeriodEndDate,
        s.TotalRentalRevenue,
        CompanyPortion = s.TotalRentalRevenue - s.SharedAmount,
        s.RevenueShareRate,
        s.SharedAmount,
        s.Deductions,
        s.AdvanceAmount,
        s.PriorAdjustmentAmount,
        s.DisputedHoldAmount,
        s.DamageCompensationAmount,
        s.OwnerResponseChannel,
        s.OwnerRespondedAt,
        s.CreatedByUserId,
        s.ConfirmedByAdminId,
        NetPayable = s.NetPayableAmount,
        s.NetPayableAmount,
        Status = s.Status.ToString(),
        s.IsLocked,
        CreatedByName = s.CreatedByUser?.FullName ?? "Hệ thống",
        ConfirmedByName = s.ConfirmedByAdmin?.FullName,
        PaidByName = s.PaidByStaff?.FullName,
        s.SentToOwnerAt,
        s.FeedbackDeadlineAt,
        s.OwnerConfirmationNote,
        s.CalculationSnapshotJson,
        s.PaymentMethodName,
        PaymentReceiptCode = s.PaymentReceiptReference,
        s.PaymentReceiptReference,
        s.PaymentVoucherUrl,
        s.PaidAt,
        s.Notes,
        s.CreatedAt,
        TripCount = s.Details.Count,
        Details = s.Details.Select(d => new
        {
            d.Id,
            d.RentalId,
            BookingCode = d.Rental?.BookingCode ?? $"#{d.RentalId}",
            LicensePlate = d.Rental?.Vehicle?.LicensePlate ?? "",
            d.RentalRevenue,
            d.SharedAmount,
            d.DeductionAmount,
            d.DamageCredit,
            d.Notes
        }),
        DeductionItems = s.DeductionItems.Select(di => new
        {
            di.Id,
            Category = di.Category.ToString(),
            di.Description,
            di.ContractualBasis,
            di.Amount,
            di.VoucherReference,
            di.VoucherDocumentUrl
        })
    };
}

public class PaySettlementRequest
{
    public string? PaymentMethodName { get; set; }
    public string? ReceiptReference { get; set; }
    public string? PaymentVoucherUrl { get; set; }
    public string? Notes { get; set; }
}

public class ConfirmSettlementRequest
{
    public string? OwnerConfirmationNote { get; set; }
    public string? OwnerResponseChannel { get; set; }
}

public class DeductionItemRequest
{
    public int? VehicleId { get; set; }
    public DeductionCategory Category { get; set; } = DeductionCategory.PeriodicMaintenance;
    public string Description { get; set; } = string.Empty;
    public string ContractualBasis { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public string VoucherReference { get; set; } = string.Empty;
    public string? VoucherDocumentUrl { get; set; }
}

public class CreateSettlementRequest
{
    public string? Period { get; set; } // yyyy-MM, tháng dương lịch đã kết thúc
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public decimal? CustomShareRate { get; set; }
    public decimal Deductions { get; set; } = 0;
    public string? DeductionBasis { get; set; }
    public string? DeductionVoucherRef { get; set; }
    public decimal AdvanceAmount { get; set; } = 0;
    public string? AdvanceVoucherRef { get; set; }
    public decimal PriorAdjustmentAmount { get; set; } = 0;
    public decimal DisputedHoldAmount { get; set; } = 0;
    public List<DeductionItemRequest>? DeductionItems { get; set; }
    public string? Notes { get; set; }
}

public class CreatePartnerIncidentDto
{
    public int VehicleId { get; set; }
    public int? RentalId { get; set; }
    public PartnerIncidentType IncidentType { get; set; } = PartnerIncidentType.TrafficAccident;
    public DateTime? OccurredAt { get; set; }
    public bool NotifyOwnerImmediately { get; set; } = true;
    public string Summary { get; set; } = string.Empty;
    public string? ResponsibleParty { get; set; }
    public decimal EstimatedTotalLoss { get; set; }
    public decimal InsuranceCoveredAmount { get; set; }
    public decimal InsuranceDeductibleAmount { get; set; }
    public decimal CustomerCompensatedAmount { get; set; }
    public decimal OwnerLiabilityAmount { get; set; }
    public string? EvidenceReference { get; set; }
}

public class CreatePartnerDisputeDto
{
    public int PartnerId { get; set; }
    public int? SettlementId { get; set; }
    public int? PartnerContractId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string OwnerReason { get; set; } = string.Empty;
    public decimal DisputedAmount { get; set; }
}

public class ResolvePartnerDisputeDto
{
    public bool IsAgreed { get; set; } = true;
    public string FacilityResponse { get; set; } = string.Empty;
    public string ResolutionMinutes { get; set; } = string.Empty;
    public decimal AgreedAdjustmentNextPeriod { get; set; } = 0;
}

public class CancelSettlementRequest
{
    public string Reason { get; set; } = string.Empty;
}
