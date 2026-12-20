using CarRental.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;

namespace CarRental.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Admin,Staff")]
public class ReportsController : ControllerBase
{
    private readonly CarRentalDbContext _context;

    public ReportsController(CarRentalDbContext context)
    {
        _context = context;
    }

    /// <summary>
    /// Số liệu bảng điều phối. from/to (giờ Việt Nam, yyyy-MM-dd) lọc dòng tiền theo thời điểm giao dịch;
    /// cọc đang giữ luôn tính đến hiện tại vì đó là số dư, không phải phát sinh trong kỳ.
    /// </summary>
    [HttpGet("summary")]
    public async Task<IActionResult> GetDashboardSummary([FromQuery] DateTime? from, [FromQuery] DateTime? to)
    {
        var fromUtc = from?.Date.AddHours(-7);
        var toUtc = to?.Date.AddDays(1).AddHours(-7);
        if (fromUtc.HasValue && toUtc.HasValue && fromUtc >= toUtc)
        {
            return BadRequest(new { success = false, message = "Khoảng ngày không hợp lệ." });
        }

        var totalVehicles = await _context.Vehicles.CountAsync(v => v.IsActive);
        var companyVehicles = await _context.Vehicles.CountAsync(v => v.IsActive && v.OwnershipType == OwnershipType.Company);
        var partnerVehicles = await _context.Vehicles.CountAsync(v => v.IsActive && v.OwnershipType == OwnershipType.Partner);

        var activeRentals = await _context.Rentals.CountAsync(r => r.Status == RentalStatus.InProgress);
        var pendingBookings = await _context.Rentals.CountAsync(r => r.Status == RentalStatus.PendingConfirmation);
        var confirmedBookings = await _context.Rentals.CountAsync(r => r.Status == RentalStatus.Confirmed || r.Status == RentalStatus.Deposited);
        var depositReportsWaiting = await _context.Rentals.CountAsync(r => r.Status == RentalStatus.Confirmed && r.DepositReportedAt != null);

        var nowUtc = DateTime.UtcNow;
        // Đếm theo xe, không theo đơn; xe đã có biên bản nhận lại thì không còn ở ngoài
        var outQuery = _context.Rentals.Where(r => r.Status == RentalStatus.InProgress && !r.HandoverRecords.Any(h => h.HandoverType == HandoverType.Return));
        var vehiclesOut = await outQuery.Select(r => r.VehicleId).Distinct().CountAsync();
        var overdueVehicles = await outQuery.Where(r => r.EndDate < nowUtc.AddHours(-1)).Select(r => r.VehicleId).Distinct().CountAsync();

        var depositReconcileWaiting = await _context.Rentals.CountAsync(r => r.DepositReconcilePending);
        var noShows = await _context.Rentals.CountAsync(r => r.Status == RentalStatus.Deposited && r.StartDate < nowUtc.AddHours(-2));

        var periodQuery = _context.Rentals.AsQueryable();
        if (fromUtc.HasValue) periodQuery = periodQuery.Where(r => r.CreatedAt >= fromUtc);
        if (toUtc.HasValue) periodQuery = periodQuery.Where(r => r.CreatedAt < toUtc);
        var bookingsInPeriod = await periodQuery.CountAsync();
        var cancelledInPeriod = await periodQuery.CountAsync(r => r.Status == RentalStatus.Cancelled || r.Status == RentalStatus.Rejected);

        // Tổng theo loại giao dịch do SQL tính, không tải cả bảng vào bộ nhớ
        var txQuery = _context.FinancialTransactions.AsNoTracking();
        if (fromUtc.HasValue) txQuery = txQuery.Where(t => t.TransactionTime >= fromUtc);
        if (toUtc.HasValue) txQuery = txQuery.Where(t => t.TransactionTime < toUtc);
        var byType = await txQuery.GroupBy(t => t.TransactionType).Select(g => new { Type = g.Key, Amount = g.Sum(t => t.Amount) }).ToListAsync();
        decimal Sum(params TransactionType[] types) => byType.Where(x => types.Contains(x.Type)).Sum(x => x.Amount);

        var rentalRevenue = Sum(TransactionType.RentalPayment);
        // Phụ phí thu thêm + bồi thường + phần cọc bị đối trừ vào phiếu phạt (đã thành thu nhập của cơ sở)
        var extraFeeRevenue = Sum(TransactionType.ExtraFeePayment, TransactionType.DamageCompensation, TransactionType.DepositDeduction);
        var totalActualRevenue = rentalRevenue + extraFeeRevenue;

        // Phần tiền thuê phải chia cho chủ xe ký gửi, theo tỷ lệ chốt trên từng đơn; chưa trừ chi phí của chủ xe khi đối soát
        var partnerShare = await txQuery.Where(t => t.TransactionType == TransactionType.RentalPayment && t.Rental!.IsPartnerVehicle).SumAsync(t => (t.Rental!.TotalAmount > 0 ? t.Amount * t.Rental.PartnerShareAmount / t.Rental.TotalAmount : 0m));
        var companyRevenue = totalActualRevenue - partnerShare;

        var totalDepositReceived = Sum(TransactionType.DepositPayment);
        var totalDepositRefunded = Sum(TransactionType.DepositRefund);
        var totalDepositDeducted = Sum(TransactionType.DepositDeduction);

        // Số dư cọc đang giữ: toàn thời gian
        var balance = await _context.FinancialTransactions.AsNoTracking()
            .Where(t => t.TransactionType == TransactionType.DepositPayment || t.TransactionType == TransactionType.DepositRefund || t.TransactionType == TransactionType.DepositDeduction)
            .SumAsync(t => t.TransactionType == TransactionType.DepositPayment ? t.Amount : -t.Amount);
        var currentHoldingDeposit = balance;

        return Ok(new
        {
            success = true,
            facility = "Cơ sở Mỹ Hào, Hưng Yên",
            fleet = new
            {
                totalVehicles,
                companyVehicles,
                partnerVehicles
            },
            orders = new
            {
                pendingBookings,
                depositReportsWaiting,
                overdueVehicles,
                vehiclesOut,
                depositReconcileWaiting,
                noShows,
                bookingsInPeriod,
                cancelledInPeriod,
                confirmedBookings,
                activeRentals
            },
            // Số tiền chỉ dành cho Admin; nhân viên chỉ nhận số vận hành
            financialSummary = !User.IsInRole("Admin") ? null : new
            {
                accountingRule = "QUY TẮC KẾ TOÁN BẮT BUỘC: Tiền cọc là khoản công nợ giữ hộ phải hoàn/đối trừ, KHÔNG TÍNH VÀO DOANH THU.",
                formula = "Doanh thu thực tế = Tiền thuê (RentalPayment) + Phụ phí, bồi thường, cọc đối trừ (ExtraFeePayment, DamageCompensation, DepositDeduction)",
                period = new { from = from?.ToString("yyyy-MM-dd"), to = to?.ToString("yyyy-MM-dd") },
                totalActualRevenue,
                rentalRevenue,
                extraFeeRevenue,
                partnerShare,
                companyRevenue,
                depositTracking = new
                {
                    totalDepositReceived,
                    totalDepositRefunded,
                    totalDepositDeducted,
                    currentHoldingDeposit
                }
            }
        });
    }

    /// <summary>Tiền thu từ khách theo tháng (giờ Việt Nam), tách phần cơ sở và phần phải chia cho chủ xe.</summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("revenue-by-month")]
    public async Task<IActionResult> GetRevenueByMonth()
    {
        var today = DateTime.UtcNow.AddHours(7).Date;
        var first = new DateTime(today.Year, today.Month, 1).AddMonths(-5);
        var fromUtc = first.AddHours(-7);
        var rows = await _context.FinancialTransactions.AsNoTracking()
            .Where(t => t.TransactionTime >= fromUtc
                        && (t.TransactionType == TransactionType.RentalPayment || t.TransactionType == TransactionType.ExtraFeePayment
                            || t.TransactionType == TransactionType.DamageCompensation || t.TransactionType == TransactionType.DepositDeduction))
            .Select(t => new
            {
                At = t.TransactionTime.AddHours(7),
                t.Amount,
                Share = t.TransactionType == TransactionType.RentalPayment && t.Rental!.IsPartnerVehicle ? (t.Rental!.TotalAmount > 0 ? t.Amount * t.Rental.PartnerShareAmount / t.Rental.TotalAmount : 0m) : 0m
            })
            .GroupBy(t => new { t.At.Year, t.At.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, Total = g.Sum(x => x.Amount), Partner = g.Sum(x => x.Share) })
            .ToListAsync();
        var data = Enumerable.Range(0, 6).Select(i => first.AddMonths(i)).Select(m =>
        {
            var row = rows.FirstOrDefault(r => r.Year == m.Year && r.Month == m.Month);
            return new { year = m.Year, month = m.Month, company = (row?.Total ?? 0) - (row?.Partner ?? 0), partner = row?.Partner ?? 0 };
        });
        return Ok(new { success = true, data });
    }

    /// <summary>Bản sao lưu gần nhất, để quản trị biết ngay khi việc sao lưu bị hỏng.</summary>
    [HttpGet("backup")]
    [Authorize(Roles = "Admin")]
    public IActionResult GetBackupStatus([FromServices] BackupService backup) =>
        Ok(new
        {
            success = true,
            lastAt = backup.LastCompletedUtc(),
            failed = backup.LastError != null,
            // Quá 26 giờ chưa có bản mới là có vấn đề dù không báo lỗi (máy tắt, dịch vụ dừng)
            stale = backup.LastCompletedUtc() is not { } last || DateTime.UtcNow - last > TimeSpan.FromHours(26),
            mirrorConfigured = backup.MirrorFolder != null,
            mirrorLastAt = backup.LastMirrorUtc(),
            mirrorFailed = backup.MirrorError != null
        });

    private static readonly TimeSpan Vn = TimeSpan.FromHours(7);

    /// <summary>Lọc sổ giao dịch theo kỳ giờ Việt Nam, loại, người thu, xe.</summary>
    private IQueryable<Domain.Entities.FinancialTransaction> LedgerQuery(DateTime? from, DateTime? to, TransactionType? type, int? staffId, int? vehicleId, bool includeVoided = false)
    {
        var q = includeVoided ? _context.FinancialTransactions.IgnoreQueryFilters().AsNoTracking() : _context.FinancialTransactions.AsNoTracking().AsQueryable();
        if (from.HasValue) { var f = from.Value.Date - Vn; q = q.Where(t => t.TransactionTime >= f); }
        if (to.HasValue) { var e = to.Value.Date.AddDays(1) - Vn; q = q.Where(t => t.TransactionTime < e); }
        if (type.HasValue) q = q.Where(t => t.TransactionType == type.Value);
        if (staffId.HasValue) q = q.Where(t => t.RecordedByStaffId == staffId.Value);
        if (vehicleId.HasValue) q = q.Where(t => t.Rental!.VehicleId == vehicleId.Value);
        return q;
    }

    /// <summary>Sổ giao dịch thật (FinancialTransactions), có phân trang; tổng tính trên toàn bộ dòng khớp bộ lọc.</summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("transactions")]
    public async Task<IActionResult> GetTransactions([FromQuery] DateTime? from, [FromQuery] DateTime? to, [FromQuery] TransactionType? type,
        [FromQuery] int? staffId, [FromQuery] int? vehicleId, [FromQuery] int page = 1, [FromQuery] int pageSize = 50, [FromQuery] bool includeVoided = false)
    {
        if (from.HasValue && to.HasValue && from.Value.Date > to.Value.Date)
            return BadRequest(new { success = false, message = "Từ ngày phải trước đến ngày." });
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 10, 200);
        var q = LedgerQuery(from, to, type, staffId, vehicleId, includeVoided);
        var total = await q.CountAsync();

        var rows = await q.OrderByDescending(t => t.TransactionTime).ThenByDescending(t => t.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(t => new
            {
                t.Id,
                t.TransactionCode,
                Type = t.TransactionType.ToString(),
                t.Amount,
                PaymentMethod = t.PaymentMethod.ToString(),
                t.ReferenceCode,
                t.Notes,
                t.TransactionTime,
                t.RentalId,
                BookingCode = t.Rental!.BookingCode,
                LicensePlate = t.Rental.Vehicle!.LicensePlate,
                CustomerName = t.Rental.Customer!.FullName,
                RecordedBy = t.RecordedByStaff != null ? t.RecordedByStaff.FullName : null,
                t.VoidedAt,
                t.VoidReason
            })
            .ToListAsync();

        var byType = await q.Where(t => t.VoidedAt == null).GroupBy(t => t.TransactionType).Select(g => new { g.Key, Total = g.Sum(t => t.Amount) }).ToListAsync();
        decimal Sum(params TransactionType[] k) => byType.Where(x => k.Contains(x.Key)).Sum(x => x.Total);
        var allTime = await _context.FinancialTransactions.AsNoTracking()
            .GroupBy(t => t.TransactionType)
            .Select(g => new { g.Key, Total = g.Sum(t => t.Amount) })
            .ToListAsync();
        decimal All(TransactionType k) => allTime.Where(x => x.Key == k).Sum(x => x.Total);

        return Ok(new
        {
            success = true,
            total,
            page,
            pageSize,
            totals = new
            {
                rentRevenue = Sum(TransactionType.RentalPayment),
                feeRevenue = Sum(TransactionType.ExtraFeePayment, TransactionType.DamageCompensation, TransactionType.DepositDeduction),
                depositIn = Sum(TransactionType.DepositPayment),
                depositRefunded = Sum(TransactionType.DepositRefund),
                depositDeducted = Sum(TransactionType.DepositDeduction),
                holdingNow = All(TransactionType.DepositPayment) - All(TransactionType.DepositRefund) - All(TransactionType.DepositDeduction)
            },
            data = rows
        });
    }

    /// <summary>Xuất sổ giao dịch theo bộ lọc ra tệp CSV (mở bằng Excel).</summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("transactions/export")]
    public async Task<IActionResult> ExportTransactions([FromQuery] DateTime? from, [FromQuery] DateTime? to, [FromQuery] TransactionType? type,
        [FromQuery] int? staffId, [FromQuery] int? vehicleId)
    {
        var rows = await LedgerQuery(from, to, type, staffId, vehicleId)
            .OrderBy(t => t.TransactionTime).ThenBy(t => t.Id)
            .Take(50_000)
            .Select(t => new
            {
                t.TransactionCode, t.TransactionType, t.Amount, t.PaymentMethod, t.ReferenceCode, t.Notes, t.TransactionTime,
                t.Rental!.BookingCode, Plate = t.Rental.Vehicle!.LicensePlate, Customer = t.Rental.Customer!.FullName,
                Staff = t.RecordedByStaff != null ? t.RecordedByStaff.FullName : ""
            })
            .ToListAsync();
        var sb = new System.Text.StringBuilder();
        sb.AppendLine("Mã giao dịch,Thời điểm,Loại,Số tiền,Hình thức,Chứng từ,Đơn thuê,Biển số,Khách hàng,Người ghi,Ghi chú");
        static string Csv(string? v)
        {
            v ??= "";
            // Chặn công thức khi mở bằng Excel
            if (v.Length > 0 && "=+-@".Contains(v[0])) v = "'" + v;
            return "\"" + v.Replace("\"", "\"\"") + "\"";
        }
        foreach (var r in rows)
        {
            sb.AppendLine(string.Join(",", Csv(r.TransactionCode), Csv((r.TransactionTime + Vn).ToString("dd/MM/yyyy HH:mm")), Csv(TypeName(r.TransactionType)),
                r.Amount.ToString("0", System.Globalization.CultureInfo.InvariantCulture), Csv(r.PaymentMethod == PaymentMethod.Cash ? "Tiền mặt" : "Chuyển khoản"),
                Csv(r.ReferenceCode), Csv(r.BookingCode), Csv(r.Plate), Csv(r.Customer), Csv(r.Staff), Csv(r.Notes)));
        }
        _context.AuditLogs.Add(new Domain.Entities.AuditLog
        {
            UserId = CurrentUserId(),
            Action = "EXPORT_TRANSACTIONS",
            EntityName = "FinancialTransaction",
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { from, to, type, staffId, vehicleId, Rows = rows.Count }),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        var bytes = System.Text.Encoding.UTF8.GetPreamble().Concat(System.Text.Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
        return File(bytes, "text/csv; charset=utf-8", $"so-giao-dich-{DateTime.UtcNow.Add(Vn):yyyyMMdd-HHmm}.csv");
    }

    private static string TypeName(TransactionType t) => t switch
    {
        TransactionType.RentalPayment => "Tiền thuê",
        TransactionType.DepositPayment => "Nhận cọc",
        TransactionType.DepositRefund => "Hoàn cọc",
        TransactionType.DepositDeduction => "Trừ cọc",
        TransactionType.ExtraFeePayment => "Phụ phí",
        TransactionType.DamageCompensation => "Bồi thường",
        _ => t.ToString()
    };

    /// <summary>
    /// Lãi lỗ theo kỳ (giờ Việt Nam): doanh thu − phần chủ xe ký gửi − chi phí vận hành,
    /// kèm dòng tiền thu chi và kết quả từng xe.
    /// </summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("profit-loss")]
    public async Task<IActionResult> GetProfitLoss([FromQuery] DateTime? from, [FromQuery] DateTime? to)
    {
        var todayVn = DateTime.UtcNow.Add(Vn).Date;
        var fromVn = (from ?? new DateTime(todayVn.Year, todayVn.Month, 1)).Date;
        var toVn = (to ?? todayVn).Date;
        if (fromVn > toVn) return BadRequest(new { success = false, message = "Từ ngày phải trước đến ngày." });
        if ((toVn - fromVn).TotalDays > 366) return BadRequest(new { success = false, message = "Mỗi lần xem tối đa một năm." });
        var fromUtc = fromVn - Vn;
        var toUtc = toVn.AddDays(1) - Vn;

        var tx = _context.FinancialTransactions.AsNoTracking().Where(t => t.TransactionTime >= fromUtc && t.TransactionTime < toUtc);
        var byType = await tx.GroupBy(t => t.TransactionType).Select(g => new { g.Key, Total = g.Sum(t => t.Amount) }).ToListAsync();
        decimal Sum(params TransactionType[] k) => byType.Where(x => k.Contains(x.Key)).Sum(x => x.Total);
        var rent = Sum(TransactionType.RentalPayment);
        var fees = Sum(TransactionType.ExtraFeePayment, TransactionType.DamageCompensation, TransactionType.DepositDeduction);
        var revenue = rent + fees;

        // Phần chủ xe: tỷ lệ chốt trên từng đơn xe ký gửi có thu tiền thuê trong kỳ
        var partnerShare = await tx.Where(t => t.TransactionType == TransactionType.RentalPayment && t.Rental!.IsPartnerVehicle)
            .SumAsync(t => (decimal?)(t.Rental!.TotalAmount > 0 ? t.Amount * t.Rental.PartnerShareAmount / t.Rental.TotalAmount : 0m)) ?? 0;
        // Bồi thường hư hỏng xe ký gửi là tiền của chủ xe, cơ sở chỉ thu hộ. Tính theo ngày THU tiền (cùng mốc với doanh thu):
        // tiền bồi thường và tiền trừ cọc của đơn xe ký gửi trước hết dùng trả phần hư hỏng đã tính cho khách.
        var damageByVehicle = new Dictionary<int, decimal>();
        var partnerDamage = 0m;
        var damagedPartnerRentals = await _context.VehicleDamages.AsNoTracking()
            .Where(d => d.RentalId != null && d.Rental!.IsPartnerVehicle && d.CompensationChargedToCustomer > 0)
            .GroupBy(d => new { RentalId = d.RentalId!.Value, d.Rental!.VehicleId })
            .Select(g => new { g.Key.RentalId, g.Key.VehicleId, Charged = g.Sum(d => d.CompensationChargedToCustomer) })
            .ToListAsync();
        if (damagedPartnerRentals.Count > 0)
        {
            var ids = damagedPartnerRentals.Select(x => x.RentalId).ToList();
            var collected = await _context.FinancialTransactions.AsNoTracking()
                .Where(t => ids.Contains(t.RentalId) && t.TransactionTime < toUtc
                            && (t.TransactionType == TransactionType.DamageCompensation || t.TransactionType == TransactionType.DepositDeduction))
                .GroupBy(t => t.RentalId)
                .Select(g => new { RentalId = g.Key, Before = g.Sum(t => t.TransactionTime < fromUtc ? t.Amount : 0m), During = g.Sum(t => t.TransactionTime >= fromUtc ? t.Amount : 0m) })
                .ToListAsync();
            foreach (var d in damagedPartnerRentals)
            {
                var c = collected.FirstOrDefault(x => x.RentalId == d.RentalId);
                if (c == null) continue;
                var owner = Math.Clamp(d.Charged - c.Before, 0, c.During);
                partnerDamage += owner;
                damageByVehicle[d.VehicleId] = damageByVehicle.GetValueOrDefault(d.VehicleId) + owner;
            }
        }

        var exp = _context.OperatingExpenses.AsNoTracking().Where(e => e.VoidedAt == null && e.ExpenseDate >= fromUtc && e.ExpenseDate < toUtc);
        var expByCat = await exp.GroupBy(e => e.Category).Select(g => new { g.Key, Total = g.Sum(e => e.Amount), Count = g.Count() }).ToListAsync();
        var operatingCost = expByCat.Where(x => x.Key != ExpenseCategory.PartnerPayout).Sum(x => x.Total);
        var payouts = expByCat.Where(x => x.Key == ExpenseCategory.PartnerPayout).Sum(x => x.Total);
        // Khấu hao đường thẳng của xe cơ sở, chia theo số ngày trong kỳ
        var fleet = await _context.Vehicles.AsNoTracking()
            .Where(v => v.OwnershipType == OwnershipType.Company)
            .Select(v => new { v.Id, v.LicensePlate, v.PurchasePrice, v.PurchaseDate, v.UsefulLifeMonths, v.ResidualValue })
            .ToListAsync();
        var depreciationByVehicle = fleet.Where(v => v.PurchasePrice != null && v.PurchaseDate != null)
            .ToDictionary(v => v.Id, v => Depreciation(v.PurchasePrice!.Value, v.ResidualValue, v.PurchaseDate!.Value, v.UsefulLifeMonths, fromVn, toVn.AddDays(1)));
        var depreciation = depreciationByVehicle.Values.Sum();
        var missingPurchasePrice = fleet.Where(v => v.PurchasePrice == null).Select(v => v.LicensePlate).OrderBy(x => x).ToList();
        var profit = revenue - partnerShare - partnerDamage - operatingCost - depreciation;

        // Dòng tiền thật: trừ cọc không phải tiền mới vào quỹ
        var cashIn = Sum(TransactionType.RentalPayment, TransactionType.ExtraFeePayment, TransactionType.DamageCompensation, TransactionType.DepositPayment);
        var cashOut = Sum(TransactionType.DepositRefund) + operatingCost + payouts;

        var vehicles = await _context.Vehicles.AsNoTracking()
            .Select(v => new { v.Id, v.LicensePlate, v.Make, v.Model, Partner = v.OwnershipType == OwnershipType.Partner })
            .ToListAsync();
        var revByVehicle = await tx.Where(t => t.TransactionType == TransactionType.RentalPayment || t.TransactionType == TransactionType.ExtraFeePayment
                                               || t.TransactionType == TransactionType.DamageCompensation || t.TransactionType == TransactionType.DepositDeduction)
            .GroupBy(t => t.Rental!.VehicleId)
            .Select(g => new
            {
                VehicleId = g.Key,
                Revenue = g.Sum(t => t.Amount),
                Share = g.Sum(t => t.TransactionType == TransactionType.RentalPayment && t.Rental!.IsPartnerVehicle ? (t.Rental!.TotalAmount > 0 ? t.Amount * t.Rental.PartnerShareAmount / t.Rental.TotalAmount : 0m) : 0m),
                Trips = g.Where(t => t.TransactionType == TransactionType.RentalPayment).Select(t => t.RentalId).Distinct().Count()
            })
            .ToListAsync();
        var costByVehicle = await exp.Where(e => e.VehicleId != null && e.Category != ExpenseCategory.PartnerPayout)
            .GroupBy(e => e.VehicleId!.Value).Select(g => new { VehicleId = g.Key, Cost = g.Sum(e => e.Amount) }).ToListAsync();
        var byVehicle = vehicles.Select(v =>
        {
            var r = revByVehicle.FirstOrDefault(x => x.VehicleId == v.Id);
            var c = costByVehicle.FirstOrDefault(x => x.VehicleId == v.Id)?.Cost ?? 0;
            var rev = r?.Revenue ?? 0; var share = (r?.Share ?? 0) + damageByVehicle.GetValueOrDefault(v.Id);
            var dep = Math.Round(depreciationByVehicle.GetValueOrDefault(v.Id), 0);
            return new { vehicleId = v.Id, v.LicensePlate, name = $"{v.Make} {v.Model}", partner = v.Partner, trips = r?.Trips ?? 0, revenue = rev, partnerShare = share, cost = c, depreciation = dep, profit = rev - share - c - dep };
        }).Where(x => x.revenue != 0 || x.cost != 0 || x.depreciation != 0).OrderByDescending(x => x.profit).ToList();

        var payableOutstanding = await _context.PartnerSettlements.AsNoTracking()
            .Where(s => s.Status == SettlementStatus.Confirmed).SumAsync(s => (decimal?)s.NetPayableAmount) ?? 0;
        var draftSettlements = await _context.PartnerSettlements.AsNoTracking().CountAsync(s => s.Status == SettlementStatus.Draft);

        return Ok(new
        {
            success = true,
            period = new { from = fromVn.ToString("yyyy-MM-dd"), to = toVn.ToString("yyyy-MM-dd") },
            revenue = new { rent, fees, total = revenue },
            partnerShare,
            partnerDamage,
            expenses = expByCat.Where(x => x.Key != ExpenseCategory.PartnerPayout)
                .Select(x => new { category = x.Key.ToString(), name = ExpenseLedger.CategoryName(x.Key), amount = x.Total, count = x.Count })
                .OrderByDescending(x => x.amount),
            operatingCost,
            depreciation = Math.Round(depreciation, 0),
            missingPurchasePrice,
            profit = Math.Round(profit, 0),
            cash = new { cashIn, cashOut, net = cashIn - cashOut, depositRefunds = Sum(TransactionType.DepositRefund), partnerPayouts = payouts },
            partnerPayable = new { confirmedUnpaid = payableOutstanding, draftSettlements },
            byVehicle
        });
    }

    /// <summary>Khấu hao đường thẳng trong khoảng [from, to) theo ngày.</summary>
    public static decimal Depreciation(decimal price, decimal residual, DateTime start, int months, DateTime from, DateTime to)
    {
        var end = start.Date.AddMonths(months);
        var a = from > start.Date ? from : start.Date;
        var b = to < end ? to : end;
        if (b <= a) return 0;
        var perDay = (price - residual) / (decimal)(end - start.Date).TotalDays;
        return perDay * (decimal)(b - a).TotalDays;
    }

    /// <summary>
    /// Tiền cọc đang giữ của khách: nhận cọc − hoàn cọc − trừ cọc, từng đơn. Đơn đã kết thúc mà còn giữ cọc là khoản phải xử lý.
    /// </summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("deposits-held")]
    public async Task<IActionResult> GetDepositsHeld()
    {
        var rows = await HeldDepositsQuery();
        var now = DateTime.UtcNow;
        var data = rows.Select(r =>
        {
            var closed = r.Status is RentalStatus.Completed or RentalStatus.Cancelled or RentalStatus.Rejected;
            var since = r.CompletedAt ?? r.EndDate;
            return new
            {
                r.RentalId, r.BookingCode, r.CustomerName, r.CustomerPhone, r.LicensePlate,
                status = r.Status.ToString(), r.StartDate, r.EndDate, r.CompletedAt,
                r.Received, r.Refunded, r.Deducted, held = r.Received - r.Refunded - r.Deducted,
                // Đơn đã đóng mà còn tiền cọc: phải hoàn hoặc ghi trừ cọc
                overdue = closed,
                daysSinceEnd = closed ? Math.Max(0, (int)(now - since).TotalDays) : 0
            };
        }).OrderByDescending(x => x.overdue).ThenByDescending(x => x.daysSinceEnd).ThenBy(x => x.EndDate).ToList();
        var negative = data.Where(x => x.held < 0).Select(x => x.BookingCode).ToList();
        return Ok(new
        {
            success = true,
            total = data.Sum(x => x.held),
            activeTotal = data.Where(x => !x.overdue).Sum(x => x.held),
            overdueTotal = data.Where(x => x.overdue).Sum(x => x.held),
            overdueCount = data.Count(x => x.overdue),
            negative,
            data
        });
    }

    private record HeldRow(int RentalId, string BookingCode, string CustomerName, string CustomerPhone, string LicensePlate, RentalStatus Status,
        DateTime StartDate, DateTime EndDate, DateTime? CompletedAt, decimal Received, decimal Refunded, decimal Deducted);

    private async Task<List<HeldRow>> HeldDepositsQuery()
    {
        var sums = await _context.FinancialTransactions.AsNoTracking()
            .Where(t => t.TransactionType == TransactionType.DepositPayment || t.TransactionType == TransactionType.DepositRefund || t.TransactionType == TransactionType.DepositDeduction)
            .GroupBy(t => t.RentalId)
            .Select(g => new
            {
                RentalId = g.Key,
                Received = g.Sum(t => t.TransactionType == TransactionType.DepositPayment ? t.Amount : 0m),
                Refunded = g.Sum(t => t.TransactionType == TransactionType.DepositRefund ? t.Amount : 0m),
                Deducted = g.Sum(t => t.TransactionType == TransactionType.DepositDeduction ? t.Amount : 0m)
            })
            .Where(x => x.Received - x.Refunded - x.Deducted != 0)
            .ToListAsync();
        var ids = sums.Select(x => x.RentalId).ToList();
        var rentals = await _context.Rentals.AsNoTracking().Where(r => ids.Contains(r.Id))
            .Select(r => new { r.Id, r.BookingCode, Customer = r.Customer!.FullName, Phone = r.Customer.PhoneNumber, Plate = r.Vehicle!.LicensePlate, r.Status, r.StartDate, r.EndDate, r.CompletedAt })
            .ToListAsync();
        return sums.Join(rentals, s => s.RentalId, r => r.Id, (s, r) =>
            new HeldRow(r.Id, r.BookingCode, r.Customer, r.Phone, r.Plate, r.Status, r.StartDate, r.EndDate, r.CompletedAt, s.Received, s.Refunded, s.Deducted)).ToList();
    }

    // ===================================================================== Xuất CSV (mở bằng Excel)

    private static string Csv(string? v)
    {
        v ??= "";
        // Chặn công thức khi mở bằng Excel
        if (v.Length > 0 && "=+-@".Contains(v[0])) v = "'" + v;
        return "\"" + v.Replace("\"", "\"\"") + "\"";
    }

    private static string Money(decimal v) => Math.Round(v, 0).ToString("0", System.Globalization.CultureInfo.InvariantCulture);

    private async Task<IActionResult> CsvFileAsync(System.Text.StringBuilder sb, string name, string action, object filter)
    {
        _context.AuditLogs.Add(new Domain.Entities.AuditLog
        {
            UserId = CurrentUserId(),
            Action = action,
            EntityName = "Report",
            NewValues = System.Text.Json.JsonSerializer.Serialize(filter),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        var bytes = System.Text.Encoding.UTF8.GetPreamble().Concat(System.Text.Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
        return File(bytes, "text/csv; charset=utf-8", $"{name}-{DateTime.UtcNow.Add(Vn):yyyyMMdd-HHmm}.csv");
    }

    /// <summary>Báo cáo lãi lỗ ra CSV: phần tổng và từng xe</summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("profit-loss/export")]
    public async Task<IActionResult> ExportProfitLoss([FromQuery] DateTime? from, [FromQuery] DateTime? to)
    {
        if (await GetProfitLoss(from, to) is not OkObjectResult { Value: { } body }) return BadRequest(new { success = false, message = "Khoảng ngày không hợp lệ." });
        var j = System.Text.Json.JsonSerializer.SerializeToElement(body);
        decimal D(System.Text.Json.JsonElement e) => e.GetDecimal();
        var sb = new System.Text.StringBuilder();
        var period = j.GetProperty("period");
        sb.AppendLine($"Báo cáo lãi lỗ,{Csv(period.GetProperty("from").GetString())},{Csv(period.GetProperty("to").GetString())}");
        sb.AppendLine("Khoản mục,Số tiền");
        var rev = j.GetProperty("revenue");
        sb.AppendLine($"Tiền thuê xe,{Money(D(rev.GetProperty("rent")))}");
        sb.AppendLine($"Phụ phí; bồi thường; cọc bị trừ,{Money(D(rev.GetProperty("fees")))}");
        sb.AppendLine($"Tổng doanh thu,{Money(D(rev.GetProperty("total")))}");
        sb.AppendLine($"Phần chia chủ xe ký gửi,-{Money(D(j.GetProperty("partnerShare")))}");
        sb.AppendLine($"Bồi thường hư hỏng trả chủ xe,-{Money(D(j.GetProperty("partnerDamage")))}");
        foreach (var e in j.GetProperty("expenses").EnumerateArray())
            sb.AppendLine($"{Csv("Chi phí: " + e.GetProperty("name").GetString())},-{Money(D(e.GetProperty("amount")))}");
        sb.AppendLine($"Khấu hao xe cơ sở,-{Money(D(j.GetProperty("depreciation")))}");
        sb.AppendLine($"Lãi trong kỳ,{Money(D(j.GetProperty("profit")))}");
        sb.AppendLine();
        sb.AppendLine("Biển số,Xe,Xe ký gửi,Chuyến,Doanh thu,Phần chủ xe,Chi phí,Khấu hao,Lãi");
        foreach (var v in j.GetProperty("byVehicle").EnumerateArray())
            sb.AppendLine(string.Join(",", Csv(v.GetProperty("LicensePlate").GetString()), Csv(v.GetProperty("name").GetString()), v.GetProperty("partner").GetBoolean() ? "Có" : "Không",
                v.GetProperty("trips").GetInt32(), Money(D(v.GetProperty("revenue"))), Money(D(v.GetProperty("partnerShare"))), Money(D(v.GetProperty("cost"))),
                Money(D(v.GetProperty("depreciation"))), Money(D(v.GetProperty("profit")))));
        return await CsvFileAsync(sb, "lai-lo", "EXPORT_PROFIT_LOSS", new { from, to });
    }

    /// <summary>Danh sách bảng đối soát chủ xe ra CSV</summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("settlements/export")]
    public async Task<IActionResult> ExportSettlements()
    {
        var rows = await _context.PartnerSettlements.AsNoTracking().OrderByDescending(x => x.PeriodStartDate).ThenBy(x => x.SettlementCode)
            .Select(x => new
            {
                x.SettlementCode, Partner = x.Partner!.FullName, x.PeriodStartDate, x.PeriodEndDate, x.TotalRentalRevenue, x.RevenueShareRate, x.SharedAmount,
                x.Deductions, x.DamageCompensationAmount, x.NetPayableAmount, x.Status, x.PaidAt, x.PaymentReceiptReference, Trips = x.Details.Count
            }).ToListAsync();
        var sb = new System.Text.StringBuilder();
        sb.AppendLine("Mã đối soát,Chủ xe,Từ ngày,Đến ngày,Số chuyến,Doanh thu,Tỷ lệ chủ xe (%),Phần chủ xe,Khấu trừ,Bồi thường trả chủ xe,Còn phải trả,Trạng thái,Ngày chi,Chứng từ chi");
        foreach (var r in rows)
            sb.AppendLine(string.Join(",", Csv(r.SettlementCode), Csv(r.Partner), r.PeriodStartDate.ToString("dd/MM/yyyy"), r.PeriodEndDate.ToString("dd/MM/yyyy"), r.Trips,
                Money(r.TotalRentalRevenue), r.RevenueShareRate.ToString("0.##", System.Globalization.CultureInfo.InvariantCulture), Money(r.SharedAmount), Money(r.Deductions),
                Money(r.DamageCompensationAmount), Money(r.NetPayableAmount),
                Csv(r.Status switch { SettlementStatus.Draft => "Dự thảo", SettlementStatus.Confirmed => "Đã chốt", SettlementStatus.Paid => "Đã chi", _ => "Đã huỷ" }),
                r.PaidAt.HasValue ? (r.PaidAt.Value + Vn).ToString("dd/MM/yyyy") : "", Csv(r.PaymentReceiptReference)));
        return await CsvFileAsync(sb, "doi-soat-chu-xe", "EXPORT_SETTLEMENTS", new { Rows = rows.Count });
    }

    /// <summary>Đội xe ra CSV: thông tin, giá, chủ sở hữu, khấu hao luỹ kế đến hôm nay</summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("vehicles/export")]
    public async Task<IActionResult> ExportVehicles()
    {
        var rows = await _context.Vehicles.AsNoTracking().OrderBy(v => v.LicensePlate)
            .Select(v => new
            {
                v.LicensePlate, v.Make, v.Model, v.Year, v.Seats, v.PhysicalStatus, v.OwnershipType, Partner = v.Partner != null ? v.Partner.FullName : "",
                v.DailyRate, v.RequiredDeposit, v.CurrentOdometerKm, v.PurchasePrice, v.PurchaseDate, v.UsefulLifeMonths, v.ResidualValue
            }).ToListAsync();
        var today = DateTime.UtcNow.Add(Vn).Date.AddDays(1);
        var sb = new System.Text.StringBuilder();
        sb.AppendLine("Biển số,Hãng,Mẫu,Năm,Số chỗ,Tình trạng,Sở hữu,Chủ xe,Giá thuê ngày,Tiền cọc,Số km,Nguyên giá,Ngày bắt đầu khấu hao,Tháng khấu hao,Khấu hao luỹ kế,Giá trị còn lại");
        foreach (var v in rows)
        {
            var acc = v.PurchasePrice != null && v.PurchaseDate != null ? Depreciation(v.PurchasePrice.Value, v.ResidualValue, v.PurchaseDate.Value, v.UsefulLifeMonths, v.PurchaseDate.Value, today) : 0;
            sb.AppendLine(string.Join(",", Csv(v.LicensePlate), Csv(v.Make), Csv(v.Model), v.Year, v.Seats,
                Csv(v.PhysicalStatus switch { VehiclePhysicalStatus.Available => "Sẵn sàng", VehiclePhysicalStatus.Rented => "Đang cho thuê", VehiclePhysicalStatus.InMaintenance => "Bảo dưỡng", VehiclePhysicalStatus.UnderRepair => "Sửa chữa", VehiclePhysicalStatus.Decommissioned => "Ngừng khai thác", _ => "Chủ xe giữ" }),
                v.OwnershipType == OwnershipType.Partner ? "Ký gửi" : "Cơ sở", Csv(v.Partner), Money(v.DailyRate), Money(v.RequiredDeposit), v.CurrentOdometerKm,
                v.PurchasePrice.HasValue ? Money(v.PurchasePrice.Value) : "", v.PurchaseDate?.ToString("dd/MM/yyyy") ?? "", v.UsefulLifeMonths,
                v.PurchasePrice.HasValue ? Money(acc) : "", v.PurchasePrice.HasValue ? Money(v.PurchasePrice.Value - acc) : ""));
        }
        return await CsvFileAsync(sb, "doi-xe", "EXPORT_VEHICLES", new { Rows = rows.Count });
    }

    /// <summary>
    /// Chỉ số làm việc của nhân viên, quản trị trong kỳ: đơn phụ trách, đơn hoàn tất, thời gian duyệt đơn, giao nhận xe,
    /// tiền ghi sổ, giao dịch bị huỷ, chốt quỹ và chênh lệch quỹ, bàn giao ca. Dùng để nhìn khối lượng việc, không phải để xếp hạng tự động.
    /// </summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("staff-performance")]
    public async Task<IActionResult> GetStaffPerformance([FromQuery] DateTime? from, [FromQuery] DateTime? to)
    {
        var todayVn = DateTime.UtcNow.Add(Vn).Date;
        var fromVn = (from ?? new DateTime(todayVn.Year, todayVn.Month, 1)).Date;
        var toVn = (to ?? todayVn).Date;
        if (fromVn > toVn) return BadRequest(new { success = false, message = "Từ ngày phải trước đến ngày." });
        if ((toVn - fromVn).TotalDays > 366) return BadRequest(new { success = false, message = "Mỗi lần xem tối đa một năm." });
        var f = fromVn - Vn; var t = toVn.AddDays(1) - Vn;

        var staff = await _context.Users.AsNoTracking().Where(u => u.Role == UserRole.Staff || u.Role == UserRole.Admin)
            .Select(u => new { u.Id, u.FullName, u.Username, Role = u.Role.ToString(), u.IsActive }).ToListAsync();

        var assigned = await _context.Rentals.AsNoTracking().Where(r => r.AssignedStaffId != null && r.CreatedAt >= f && r.CreatedAt < t)
            .GroupBy(r => r.AssignedStaffId!.Value).Select(g => new { Id = g.Key, N = g.Count() }).ToListAsync();
        var completed = await _context.Rentals.AsNoTracking().Where(r => r.AssignedStaffId != null && r.Status == RentalStatus.Completed && r.CompletedAt >= f && r.CompletedAt < t)
            .GroupBy(r => r.AssignedStaffId!.Value).Select(g => new { Id = g.Key, N = g.Count() }).ToListAsync();
        var confirmTimes = await _context.Rentals.AsNoTracking().Where(r => r.AssignedStaffId != null && r.ConfirmedAt != null && r.ConfirmedAt >= f && r.ConfirmedAt < t)
            .Select(r => new { Id = r.AssignedStaffId!.Value, r.CreatedAt, ConfirmedAt = r.ConfirmedAt!.Value }).ToListAsync();
        var handovers = await _context.VehicleHandoverRecords.AsNoTracking().Where(h => h.StaffId != null && h.HandoverTime >= f && h.HandoverTime < t)
            .GroupBy(h => new { Id = h.StaffId!.Value, h.HandoverType }).Select(g => new { g.Key.Id, g.Key.HandoverType, N = g.Count() }).ToListAsync();
        var money = await _context.FinancialTransactions.IgnoreQueryFilters().AsNoTracking().Where(x => x.RecordedByStaffId != null && x.TransactionTime >= f && x.TransactionTime < t)
            .GroupBy(x => x.RecordedByStaffId!.Value)
            .Select(g => new { Id = g.Key, Count = g.Count(x => x.VoidedAt == null), Amount = g.Sum(x => x.VoidedAt == null ? x.Amount : 0m), Voided = g.Count(x => x.VoidedAt != null) })
            .ToListAsync();
        var closings = await _context.CashShiftClosings.AsNoTracking().Where(c => c.BusinessDate >= fromVn && c.BusinessDate <= toVn)
            .GroupBy(c => c.StaffId).Select(g => new { Id = g.Key, N = g.Count(), Diff = g.Sum(c => c.Difference < 0 ? -c.Difference : c.Difference) }).ToListAsync();
        var shiftOut = await _context.ShiftHandovers.AsNoTracking().Where(h => h.CreatedAt >= f && h.CreatedAt < t)
            .GroupBy(h => h.FromStaffId).Select(g => new { Id = g.Key, N = g.Count() }).ToListAsync();
        var actions = await _context.AuditLogs.AsNoTracking().Where(l => l.UserId != null && l.Timestamp >= f && l.Timestamp < t)
            .GroupBy(l => l.UserId!.Value).Select(g => new { Id = g.Key, N = g.Count() }).ToListAsync();

        var data = staff.Select(u =>
        {
            var times = confirmTimes.Where(x => x.Id == u.Id).Select(x => (x.ConfirmedAt - x.CreatedAt).TotalMinutes).Where(m => m >= 0).ToList();
            var m = money.FirstOrDefault(x => x.Id == u.Id);
            var c = closings.FirstOrDefault(x => x.Id == u.Id);
            return new
            {
                userId = u.Id, u.FullName, u.Username, role = u.Role, u.IsActive,
                assignedRentals = assigned.FirstOrDefault(x => x.Id == u.Id)?.N ?? 0,
                completedRentals = completed.FirstOrDefault(x => x.Id == u.Id)?.N ?? 0,
                // Trung vị số phút từ lúc khách đặt tới lúc đơn được xác nhận
                medianConfirmMinutes = times.Count == 0 ? (double?)null : Math.Round(times.OrderBy(x => x).ElementAt(times.Count / 2), 0),
                deliveries = handovers.Where(x => x.Id == u.Id && x.HandoverType == HandoverType.Delivery).Sum(x => x.N),
                returns = handovers.Where(x => x.Id == u.Id && x.HandoverType == HandoverType.Return).Sum(x => x.N),
                transactions = m?.Count ?? 0,
                amountRecorded = m?.Amount ?? 0,
                voidedTransactions = m?.Voided ?? 0,
                cashClosings = c?.N ?? 0,
                cashDifference = c?.Diff ?? 0,
                shiftHandovers = shiftOut.FirstOrDefault(x => x.Id == u.Id)?.N ?? 0,
                actions = actions.FirstOrDefault(x => x.Id == u.Id)?.N ?? 0
            };
        }).OrderByDescending(x => x.IsActive).ThenBy(x => x.role).ThenByDescending(x => x.completedRentals).ToList();

        return Ok(new { success = true, period = new { from = fromVn.ToString("yyyy-MM-dd"), to = toVn.ToString("yyyy-MM-dd") }, data });
    }

    /// <summary>Xe của cơ sở và thông số khấu hao, kèm khấu hao luỹ kế đến hôm nay</summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("depreciation")]
    public async Task<IActionResult> GetDepreciation()
    {
        var today = DateTime.UtcNow.Add(Vn).Date.AddDays(1);
        var monthStart = new DateTime(today.AddDays(-1).Year, today.AddDays(-1).Month, 1);
        var rows = await _context.Vehicles.AsNoTracking().Where(v => v.OwnershipType == OwnershipType.Company).OrderBy(v => v.LicensePlate)
            .Select(v => new { v.Id, v.LicensePlate, v.Make, v.Model, v.Year, v.PurchasePrice, v.PurchaseDate, v.UsefulLifeMonths, v.ResidualValue })
            .ToListAsync();
        var data = rows.Select(v =>
        {
            var has = v.PurchasePrice != null && v.PurchaseDate != null;
            var acc = has ? Depreciation(v.PurchasePrice!.Value, v.ResidualValue, v.PurchaseDate!.Value, v.UsefulLifeMonths, v.PurchaseDate.Value, today) : 0;
            var thisMonth = has ? Depreciation(v.PurchasePrice!.Value, v.ResidualValue, v.PurchaseDate!.Value, v.UsefulLifeMonths, monthStart, monthStart.AddMonths(1)) : 0;
            return new
            {
                vehicleId = v.Id, v.LicensePlate, name = $"{v.Make} {v.Model} {v.Year}", v.PurchasePrice,
                purchaseDate = v.PurchaseDate?.ToString("yyyy-MM-dd"), v.UsefulLifeMonths, v.ResidualValue,
                accumulated = Math.Round(acc, 0), bookValue = has ? Math.Round(v.PurchasePrice!.Value - acc, 0) : (decimal?)null, thisMonth = Math.Round(thisMonth, 0)
            };
        }).ToList();
        return Ok(new { success = true, data });
    }

    public class DepreciationDto
    {
        public decimal? PurchasePrice { get; set; }
        public DateTime? PurchaseDate { get; set; }
        public int UsefulLifeMonths { get; set; } = 96;
        public decimal ResidualValue { get; set; }
    }

    /// <summary>Nhập hoặc xoá nguyên giá, ngày bắt đầu, thời gian khấu hao của một xe cơ sở</summary>
    [Authorize(Roles = "Admin")]
    [HttpPut("depreciation/{vehicleId:int}")]
    public async Task<IActionResult> SetDepreciation(int vehicleId, [FromBody] DepreciationDto dto)
    {
        var v = await _context.Vehicles.FindAsync(vehicleId);
        if (v == null) return NotFound(new { success = false, message = "Không tìm thấy xe." });
        if (v.OwnershipType != OwnershipType.Company) return BadRequest(new { success = false, message = "Xe ký gửi là tài sản của chủ xe, cơ sở không tính khấu hao." });
        if (dto.UsefulLifeMonths is < 12 or > 240) return BadRequest(new { success = false, message = "Thời gian khấu hao từ 12 đến 240 tháng." });
        if (dto.PurchasePrice != null)
        {
            if (dto.PurchasePrice <= 0 || dto.PurchasePrice > 50_000_000_000m) return BadRequest(new { success = false, message = "Nguyên giá phải lớn hơn 0." });
            if (dto.PurchaseDate == null) return BadRequest(new { success = false, message = "Nhập ngày bắt đầu khấu hao." });
            if (dto.PurchaseDate.Value.Date > DateTime.UtcNow.Add(Vn).Date) return BadRequest(new { success = false, message = "Ngày bắt đầu khấu hao không được sau hôm nay." });
            if (dto.ResidualValue < 0 || dto.ResidualValue >= dto.PurchasePrice) return BadRequest(new { success = false, message = "Giá trị còn lại phải từ 0 và nhỏ hơn nguyên giá." });
        }
        var old = new { v.PurchasePrice, v.PurchaseDate, v.UsefulLifeMonths, v.ResidualValue };
        v.PurchasePrice = dto.PurchasePrice;
        v.PurchaseDate = dto.PurchasePrice == null ? null : dto.PurchaseDate!.Value.Date;
        v.UsefulLifeMonths = dto.UsefulLifeMonths;
        v.ResidualValue = dto.PurchasePrice == null ? 0 : dto.ResidualValue;
        _context.AuditLogs.Add(new Domain.Entities.AuditLog
        {
            UserId = CurrentUserId(), Action = "UPDATE_VEHICLE_DEPRECIATION", EntityName = "Vehicle", EntityId = v.Id,
            OldValues = System.Text.Json.JsonSerializer.Serialize(old),
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { v.LicensePlate, v.PurchasePrice, v.PurchaseDate, v.UsefulLifeMonths, v.ResidualValue }),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = v.PurchasePrice == null ? $"Đã xoá thông số khấu hao xe {v.LicensePlate}." : $"Đã lưu khấu hao xe {v.LicensePlate}." });
    }

    /// <summary>Tiền cọc đang giữ ra CSV</summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("deposits-held/export")]
    public async Task<IActionResult> ExportDepositsHeld()
    {
        var rows = await HeldDepositsQuery();
        var sb = new System.Text.StringBuilder();
        sb.AppendLine("Đơn thuê,Khách hàng,Điện thoại,Biển số,Trạng thái đơn,Ngày trả theo đơn,Đã nhận cọc,Đã hoàn,Đã trừ,Đang giữ");
        foreach (var r in rows.OrderBy(r => r.EndDate))
            sb.AppendLine(string.Join(",", Csv(r.BookingCode), Csv(r.CustomerName), Csv(r.CustomerPhone), Csv(r.LicensePlate), Csv(r.Status.ToString()),
                (r.EndDate + Vn).ToString("dd/MM/yyyy"), Money(r.Received), Money(r.Refunded), Money(r.Deducted), Money(r.Received - r.Refunded - r.Deducted)));
        return await CsvFileAsync(sb, "tien-coc-dang-giu", "EXPORT_DEPOSITS_HELD", new { Rows = rows.Count });
    }

    /// <summary>Nhật ký hệ thống (AuditLogs, chỉ ghi thêm), lọc theo người, thao tác, đối tượng, khoảng ngày.</summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("audit-logs")]
    public async Task<IActionResult> GetAuditLogs([FromQuery] DateTime? from, [FromQuery] DateTime? to, [FromQuery] int? userId,
        [FromQuery] string? action, [FromQuery] string? entityName, [FromQuery] int? entityId, [FromQuery] int page = 1, [FromQuery] int pageSize = 50)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 10, 200);
        var q = _context.AuditLogs.AsNoTracking().AsQueryable();
        if (from.HasValue) { var f = from.Value.Date - Vn; q = q.Where(a => a.Timestamp >= f); }
        if (to.HasValue) { var e = to.Value.Date.AddDays(1) - Vn; q = q.Where(a => a.Timestamp < e); }
        if (userId.HasValue) q = userId.Value == 0 ? q.Where(a => a.UserId == null) : q.Where(a => a.UserId == userId.Value);
        if (!string.IsNullOrWhiteSpace(action)) { var k = action.Trim().ToUpper(); q = q.Where(a => a.Action.Contains(k)); }
        if (!string.IsNullOrWhiteSpace(entityName)) q = q.Where(a => a.EntityName == entityName.Trim());
        if (entityId.HasValue) q = q.Where(a => a.EntityId == entityId.Value);

        var total = await q.CountAsync();
        var rows = await q.OrderByDescending(a => a.Timestamp).ThenByDescending(a => a.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(a => new
            {
                a.Id,
                a.Timestamp,
                a.Action,
                a.EntityName,
                a.EntityId,
                a.UserId,
                UserName = a.User != null ? a.User.FullName : null,
                UserRole = a.User != null ? a.User.Role.ToString() : null,
                a.OldValues,
                a.NewValues,
                a.IpAddress
            })
            .ToListAsync();
        var actions = await _context.AuditLogs.AsNoTracking().Select(a => a.Action).Distinct().OrderBy(a => a).ToListAsync();
        var entities = await _context.AuditLogs.AsNoTracking().Select(a => a.EntityName).Distinct().OrderBy(a => a).ToListAsync();
        return Ok(new { success = true, total, page, pageSize, actions, entities, data = rows });
    }

    private int? CurrentUserId() =>
        int.TryParse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value, out var id) && id > 0 ? id : null;
}
