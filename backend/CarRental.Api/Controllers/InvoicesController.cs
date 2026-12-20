using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;

namespace CarRental.Api.Controllers;

/// <summary>
/// Hoá đơn bán hàng cho đơn thuê đã hoàn tất. Số hoá đơn liên tục theo năm, giá đã gồm thuế GTGT.
/// Hệ thống chỉ lưu và xuất dữ liệu (CSV) để nhập vào phần mềm hoá đơn điện tử; chưa gửi cơ quan thuế.
/// </summary>
[ApiController]
[Route("api/invoices")]
[Authorize(Roles = "Admin")]
public class InvoicesController : ControllerBase
{
    private static readonly TimeSpan Vn = TimeSpan.FromHours(7);
    private static readonly int[] VatRates = { 0, 5, 8, 10 };
    private static readonly TransactionType[] Billable =
    {
        TransactionType.RentalPayment, TransactionType.ExtraFeePayment, TransactionType.DamageCompensation, TransactionType.DepositDeduction
    };

    private readonly CarRentalDbContext _context;
    public InvoicesController(CarRentalDbContext context) => _context = context;

    private int CurrentUserId => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

    /// <summary>Hoá đơn trong kỳ và các đơn đã hoàn tất chưa có hoá đơn</summary>
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] DateTime? from, [FromQuery] DateTime? to)
    {
        var todayVn = DateTime.UtcNow.Add(Vn).Date;
        var fromVn = (from ?? new DateTime(todayVn.Year, todayVn.Month, 1)).Date;
        var toVn = (to ?? todayVn).Date;
        if (fromVn > toVn) return BadRequest(new { success = false, message = "Từ ngày phải trước đến ngày." });
        var f = fromVn - Vn; var t = toVn.AddDays(1) - Vn;

        var invoices = await _context.SalesInvoices.AsNoTracking().Where(i => i.IssuedAt >= f && i.IssuedAt < t)
            .OrderByDescending(i => i.InvoiceNo)
            .Select(i => new
            {
                i.Id, i.InvoiceNo, i.IssuedAt, i.RentalId, BookingCode = i.Rental!.BookingCode, i.BuyerName, i.BuyerTaxCode, i.BuyerAddress, i.BuyerEmail,
                i.Description, i.AmountBeforeTax, i.VatRate, i.VatAmount, i.TotalAmount, Status = i.Status.ToString(), i.CancelledAt, i.CancelReason,
                IssuedBy = i.IssuedByUser!.FullName
            }).ToListAsync();

        var pending = await _context.Rentals.AsNoTracking()
            .Where(r => r.Status == RentalStatus.Completed && !_context.SalesInvoices.Any(i => i.RentalId == r.Id && i.Status == SalesInvoiceStatus.Issued))
            .OrderByDescending(r => r.CompletedAt)
            .Select(r => new
            {
                r.Id, r.BookingCode, r.CompletedAt, CustomerName = r.Customer!.FullName, Plate = r.Vehicle!.LicensePlate,
                Billable = _context.FinancialTransactions.Where(x => x.RentalId == r.Id && Billable.Contains(x.TransactionType)).Sum(x => (decimal?)x.Amount) ?? 0
            })
            .Take(200).ToListAsync();

        return Ok(new
        {
            success = true,
            period = new { from = fromVn.ToString("yyyy-MM-dd"), to = toVn.ToString("yyyy-MM-dd") },
            data = invoices,
            pending = pending.Where(p => p.Billable > 0),
            totals = new
            {
                count = invoices.Count(i => i.Status == nameof(SalesInvoiceStatus.Issued)),
                beforeTax = invoices.Where(i => i.Status == nameof(SalesInvoiceStatus.Issued)).Sum(i => i.AmountBeforeTax),
                vat = invoices.Where(i => i.Status == nameof(SalesInvoiceStatus.Issued)).Sum(i => i.VatAmount),
                total = invoices.Where(i => i.Status == nameof(SalesInvoiceStatus.Issued)).Sum(i => i.TotalAmount)
            }
        });
    }

    public class IssueInvoiceDto
    {
        public int RentalId { get; set; }
        public string? BuyerName { get; set; }
        public string? BuyerTaxCode { get; set; }
        public string? BuyerAddress { get; set; }
        public string? BuyerEmail { get; set; }
        public int VatRate { get; set; } = 10;
    }

    /// <summary>Lập hoá đơn cho một đơn đã hoàn tất: số tiền là tổng đã thu của đơn (tiền thuê, phụ phí, bồi thường, cọc bị trừ), đã gồm thuế</summary>
    [HttpPost]
    public async Task<IActionResult> Issue([FromBody] IssueInvoiceDto dto)
    {
        if (!VatRates.Contains(dto.VatRate)) return BadRequest(new { success = false, message = "Thuế suất GTGT là 0, 5, 8 hoặc 10%." });
        var rental = await _context.Rentals.Include(r => r.Customer).Include(r => r.Vehicle).FirstOrDefaultAsync(r => r.Id == dto.RentalId);
        if (rental == null) return NotFound(new { success = false, message = "Không tìm thấy đơn thuê." });
        if (rental.Status != RentalStatus.Completed) return BadRequest(new { success = false, message = "Chỉ lập hoá đơn cho đơn đã hoàn tất." });

        var taxCode = string.IsNullOrWhiteSpace(dto.BuyerTaxCode) ? null : dto.BuyerTaxCode.Trim();
        if (taxCode != null && !System.Text.RegularExpressions.Regex.IsMatch(taxCode, @"^\d{10}(-\d{3})?$|^\d{12}$"))
            return BadRequest(new { success = false, message = "Mã số thuế gồm 10 số (chi nhánh thêm -3 số) hoặc 12 số với cá nhân." });
        var buyerName = (string.IsNullOrWhiteSpace(dto.BuyerName) ? rental.Customer?.FullName : dto.BuyerName)?.Trim();
        if (string.IsNullOrEmpty(buyerName) || buyerName.Length > 150) return BadRequest(new { success = false, message = "Nhập tên người mua (tối đa 150 ký tự)." });
        var email = string.IsNullOrWhiteSpace(dto.BuyerEmail) ? rental.Customer?.Email : dto.BuyerEmail.Trim();
        if (email != null && (email.Length > 100 || !email.Contains('@'))) return BadRequest(new { success = false, message = "Email người mua không hợp lệ." });
        var address = string.IsNullOrWhiteSpace(dto.BuyerAddress) ? rental.Customer?.Address : dto.BuyerAddress.Trim();
        if (address != null && address.Length > 255) address = address[..255];

        var total = await _context.FinancialTransactions.Where(x => x.RentalId == rental.Id && Billable.Contains(x.TransactionType)).SumAsync(x => (decimal?)x.Amount) ?? 0;
        if (total <= 0) return BadRequest(new { success = false, message = "Đơn này chưa có khoản thu nào để lập hoá đơn." });
        var beforeTax = Math.Round(total * 100m / (100 + dto.VatRate), 0, MidpointRounding.AwayFromZero);
        var vat = total - beforeTax;

        var now = DateTime.UtcNow;
        var year = now.Add(Vn).Year;
        var prefix = $"HD-{year}-";
        // Cấp số liên tục: khoá đọc trong giao dịch Serializable, chạy lại cả khối nếu máy chủ CSDL tạm lỗi
        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync<IActionResult>(async () =>
        {
            _context.ChangeTracker.Clear(); // lần chạy lại không lưu trùng bản ghi của lần lỗi trước
            await using var tx = await _context.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
            if (await _context.SalesInvoices.AnyAsync(i => i.RentalId == rental.Id && i.Status == SalesInvoiceStatus.Issued))
                return BadRequest(new { success = false, message = "Đơn này đã có hoá đơn. Huỷ hoá đơn cũ trước khi lập hoá đơn thay thế." });
            var last = await _context.SalesInvoices.Where(i => i.InvoiceNo.StartsWith(prefix)).OrderByDescending(i => i.InvoiceNo).Select(i => i.InvoiceNo).FirstOrDefaultAsync();
            var seq = last == null ? 1 : int.Parse(last[prefix.Length..]) + 1;

            var invoice = new SalesInvoice
            {
                InvoiceNo = $"{prefix}{seq:000000}",
                RentalId = rental.Id,
                IssuedAt = now,
                BuyerName = buyerName,
                BuyerTaxCode = taxCode,
                BuyerAddress = address,
                BuyerEmail = email,
                Description = $"Dịch vụ cho thuê xe ô tô tự lái {rental.Vehicle?.LicensePlate}, đơn {rental.BookingCode}, từ {rental.StartDate.Add(Vn):dd/MM/yyyy} đến {rental.EndDate.Add(Vn):dd/MM/yyyy}",
                AmountBeforeTax = beforeTax,
                VatRate = dto.VatRate,
                VatAmount = vat,
                TotalAmount = total,
                IssuedByUserId = CurrentUserId
            };
            _context.SalesInvoices.Add(invoice);
            _context.AuditLogs.Add(new AuditLog
            {
                UserId = CurrentUserId, Action = "ISSUE_INVOICE", EntityName = "SalesInvoice",
                NewValues = System.Text.Json.JsonSerializer.Serialize(new { invoice.InvoiceNo, rental.BookingCode, invoice.TotalAmount, invoice.VatRate }),
                Timestamp = now
            });
            await _context.SaveChangesAsync();
            await tx.CommitAsync();
            return Ok(new { success = true, message = $"Đã lập hoá đơn {invoice.InvoiceNo}: {total:N0} đ (thuế {dto.VatRate}%).", invoice.Id, invoice.InvoiceNo });
        });
    }

    public class CancelInvoiceDto
    {
        public string? Reason { get; set; }
    }

    /// <summary>Huỷ hoá đơn (lập sai thông tin, khách trả lại): giữ nguyên số, ghi lý do; lập hoá đơn thay thế nếu cần</summary>
    [HttpPost("{id:int}/cancel")]
    public async Task<IActionResult> Cancel(int id, [FromBody] CancelInvoiceDto dto)
    {
        var reason = dto.Reason?.Trim();
        if (reason == null || reason.Length < 10 || reason.Length > 300) return BadRequest(new { success = false, message = "Ghi lý do huỷ (10 đến 300 ký tự)." });
        var invoice = await _context.SalesInvoices.FindAsync(id);
        if (invoice == null) return NotFound(new { success = false, message = "Không tìm thấy hoá đơn." });
        if (invoice.Status == SalesInvoiceStatus.Cancelled) return BadRequest(new { success = false, message = "Hoá đơn này đã huỷ." });
        invoice.Status = SalesInvoiceStatus.Cancelled;
        invoice.CancelledAt = DateTime.UtcNow;
        invoice.CancelReason = reason;
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = CurrentUserId, Action = "CANCEL_INVOICE", EntityName = "SalesInvoice", EntityId = invoice.Id,
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { invoice.InvoiceNo, Reason = reason }),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã huỷ hoá đơn {invoice.InvoiceNo}." });
    }

    /// <summary>Danh sách hoá đơn trong kỳ ra CSV để nhập vào phần mềm hoá đơn điện tử hoặc gửi kế toán</summary>
    [HttpGet("export")]
    public async Task<IActionResult> Export([FromQuery] DateTime? from, [FromQuery] DateTime? to)
    {
        var todayVn = DateTime.UtcNow.Add(Vn).Date;
        var fromVn = (from ?? new DateTime(todayVn.Year, todayVn.Month, 1)).Date;
        var toVn = (to ?? todayVn).Date;
        var f = fromVn - Vn; var t = toVn.AddDays(1) - Vn;
        var rows = await _context.SalesInvoices.AsNoTracking().Where(i => i.IssuedAt >= f && i.IssuedAt < t).OrderBy(i => i.InvoiceNo)
            .Select(i => new { i.InvoiceNo, i.IssuedAt, i.Rental!.BookingCode, i.BuyerName, i.BuyerTaxCode, i.BuyerAddress, i.BuyerEmail, i.Description, i.AmountBeforeTax, i.VatRate, i.VatAmount, i.TotalAmount, i.Status, i.CancelReason })
            .ToListAsync();
        static string Csv(string? v)
        {
            v ??= "";
            if (v.Length > 0 && "=+-@".Contains(v[0])) v = "'" + v;
            return "\"" + v.Replace("\"", "\"\"") + "\"";
        }
        static string Money(decimal v) => v.ToString("0", System.Globalization.CultureInfo.InvariantCulture);
        var sb = new System.Text.StringBuilder();
        sb.AppendLine("Số hoá đơn,Ngày lập,Đơn thuê,Người mua,Mã số thuế,Địa chỉ,Email,Nội dung,Tiền trước thuế,Thuế suất (%),Tiền thuế,Tổng thanh toán,Trạng thái,Lý do huỷ");
        foreach (var r in rows)
            sb.AppendLine(string.Join(",", Csv(r.InvoiceNo), (r.IssuedAt + Vn).ToString("dd/MM/yyyy"), Csv(r.BookingCode), Csv(r.BuyerName), Csv(r.BuyerTaxCode), Csv(r.BuyerAddress),
                Csv(r.BuyerEmail), Csv(r.Description), Money(r.AmountBeforeTax), r.VatRate, Money(r.VatAmount), Money(r.TotalAmount),
                Csv(r.Status == SalesInvoiceStatus.Issued ? "Đã lập" : "Đã huỷ"), Csv(r.CancelReason)));
        _context.AuditLogs.Add(new AuditLog
        {
            UserId = CurrentUserId, Action = "EXPORT_INVOICES", EntityName = "SalesInvoice",
            NewValues = System.Text.Json.JsonSerializer.Serialize(new { from = fromVn, to = toVn, Rows = rows.Count }),
            Timestamp = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
        var bytes = System.Text.Encoding.UTF8.GetPreamble().Concat(System.Text.Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
        return File(bytes, "text/csv; charset=utf-8", $"hoa-don-{fromVn:yyyyMMdd}-{toVn:yyyyMMdd}.csv");
    }
}
