using Microsoft.EntityFrameworkCore;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;

namespace CarRental.Api.Services;

/// <summary>
/// Tác vụ nền: đơn đã duyệt mà quá hạn đặt cọc, hoặc đơn chờ duyệt mà quá giờ nhận xe 2 tiếng, thì tự đóng để trả lịch xe.
/// Đơn khách đã báo chuyển khoản cọc thì để nhân viên đối chiếu, không tự huỷ.
/// Đơn đã nhận xe về mà khách quá hạn không xác nhận cũng không khiếu nại thì tự hoàn tất theo phiếu đã gửi.
/// </summary>
public class StaleRentalExpiryService : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(10);
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<StaleRentalExpiryService> _logger;

    public StaleRentalExpiryService(IServiceScopeFactory scopes, ILogger<StaleRentalExpiryService> logger)
    {
        _scopes = scopes;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(TimeSpan.FromSeconds(20), stoppingToken);
        while (!stoppingToken.IsCancellationRequested)
        {
            try { await RunOnceAsync(stoppingToken); }
            catch (Exception ex) when (ex is not OperationCanceledException) { _logger.LogWarning(ex, "Tự huỷ đơn treo thất bại"); }
            await Task.Delay(Interval, stoppingToken);
        }
    }

    public async Task<int> RunOnceAsync(CancellationToken ct = default)
    {
        var expired = await ExpireStaleAsync(ct);
        var settled = await AutoSettleAsync(ct);
        using (var scope = _scopes.CreateScope())
        {
            var sent = await Notifier.RemindAsync(scope.ServiceProvider.GetRequiredService<CarRentalDbContext>(), ct);
            if (sent > 0) _logger.LogInformation("Đã gửi {Count} lời nhắc cho khách", sent);
        }
        return expired + settled;
    }

    /// <summary>
    /// Hoàn tất các đơn quá hạn xác nhận phiếu nghiệm thu: không có khiếu nại đang mở, đã thu đủ tiền thuê.
    /// Chỉ ghi phần đối trừ trên cọc cơ sở đang giữ; hoàn cọc và thu phạt vượt cọc vẫn chờ nhân viên ghi khi tiền thật đi.
    /// </summary>
    public async Task<int> AutoSettleAsync(CancellationToken ct = default)
    {
        using var scope = _scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CarRentalDbContext>();
        var now = DateTime.UtcNow;
        var due = await db.Rentals
            .Include(r => r.Vehicle)
            .Include(r => r.Contract)
            .Include(r => r.HandoverRecords)
            .Include(r => r.Transactions)
            .Where(r => r.Status == RentalStatus.InProgress
                        && r.SettlementDueAt != null && r.SettlementDueAt < now
                        && (r.SettlementDisputedAt == null || (r.DisputeResolvedAt != null && r.DisputeResolvedAt >= r.SettlementDisputedAt))
                        && r.HandoverRecords.Any(h => h.HandoverType == HandoverType.Return))
            .ToListAsync(ct);
        var count = 0;
        foreach (var r in due)
        {
            var rentPaid = r.Transactions.Where(t => t.TransactionType == TransactionType.RentalPayment).Sum(t => t.Amount);
            if (rentPaid < r.TotalAmount) continue; // còn thiếu tiền thuê: để nhân viên thu, hiện trong việc cần xử lý
            var ret = r.HandoverRecords.First(h => h.HandoverType == HandoverType.Return);
            ret.CustomerSignatureNote = $"Khách không xác nhận và không khiếu nại phiếu nghiệm thu đến hạn {r.SettlementDueAt!.Value.AddHours(7):HH:mm dd/MM/yyyy}; hệ thống tự hoàn tất theo phiếu đã gửi.";
            r.Status = RentalStatus.Completed;
            r.CompletedAt = now;
            if (r.Contract != null && r.Contract.ClosedAt == null)
            {
                r.Contract.Status = ContractStatus.Completed;
                r.Contract.ClosedAt = now;
                r.Contract.UpdatedAt = now;
            }
            if (r.Vehicle != null)
            {
                if (ret.OdometerKm > r.Vehicle.CurrentOdometerKm) r.Vehicle.CurrentOdometerKm = ret.OdometerKm;
                r.Vehicle.FuelLevelPercent = Math.Clamp(ret.FuelLevelPercent, 0, 100);
            }
            if (r.DepositDeductedAmount > 0 && !r.Transactions.Any(t => t.TransactionType == TransactionType.DepositDeduction))
            {
                db.FinancialTransactions.Add(new FinancialTransaction
                {
                    TransactionCode = $"TX-DED-{now:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..8].ToUpper()}",
                    RentalId = r.Id,
                    TransactionType = TransactionType.DepositDeduction,
                    Amount = r.DepositDeductedAmount,
                    PaymentMethod = PaymentMethod.BankTransferManual,
                    Notes = $"Đối trừ cọc vào phiếu phạt trả xe ({r.TotalPenaltyAmount:N0} đ), tự quyết toán khi khách quá hạn phản hồi.",
                    TransactionTime = now
                });
            }
            r.IsDepositRefunded = r.DepositRefundAmount <= 0;
            db.RentalFollowUps.Add(new RentalFollowUp
            {
                RentalId = r.Id,
                Kind = FollowUpKind.AutoSettlement,
                Note = $"Tự hoàn tất: quá hạn xác nhận phiếu nghiệm thu {r.SettlementDueAt.Value.AddHours(7):HH:mm dd/MM/yyyy}, không có khiếu nại đang mở.",
                CreatedAt = now
            });
            Notifier.Add(db, r, "RENTAL_COMPLETED", "Đơn thuê đã hoàn tất",
                $"Hết hạn xác nhận phiếu nghiệm thu {Notifier.Vn(r.SettlementDueAt.Value)} mà không có khiếu nại, nên đơn hoàn tất theo phiếu: phụ phí {r.TotalPenaltyAmount:N0} đ, cọc được hoàn {r.DepositRefundAmount:N0} đ.");
            db.AuditLogs.Add(new AuditLog
            {
                Action = "AUTO_SETTLE_RENTAL",
                EntityName = "Rental",
                EntityId = r.Id,
                OldValues = "{\"Status\":\"InProgress\"}",
                NewValues = System.Text.Json.JsonSerializer.Serialize(new { r.BookingCode, Status = "Completed", r.SettlementDueAt, r.TotalPenaltyAmount, r.DepositDeductedAmount, r.DepositRefundAmount }),
                Timestamp = now
            });
            count++;
        }
        if (count > 0)
        {
            await db.SaveChangesAsync(ct);
            _logger.LogInformation("Đã tự hoàn tất {Count} đơn quá hạn xác nhận phiếu nghiệm thu", count);
        }
        return count;
    }

    private async Task<int> ExpireStaleAsync(CancellationToken ct)
    {
        using var scope = _scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CarRentalDbContext>();
        var now = DateTime.UtcNow;
        var cutoff = now - RentalRules.UnpaidPickupGrace;
        var stale = await db.Rentals
            .Include(r => r.Contract)
            .Where(r => (r.Status == RentalStatus.PendingConfirmation || r.Status == RentalStatus.Confirmed)
                        && r.DepositReportedAt == null
                        && (r.StartDate < cutoff || (r.Status == RentalStatus.Confirmed && r.DepositDueAt != null && r.DepositDueAt < now))
                        && !r.Transactions.Any(t => t.TransactionType == TransactionType.DepositPayment))
            .ToListAsync(ct);
        if (stale.Count == 0) return 0;

        foreach (var r in stale)
        {
            var wasPending = r.Status == RentalStatus.PendingConfirmation;
            r.Status = wasPending ? RentalStatus.Rejected : RentalStatus.Cancelled;
            r.CancelledAt = now;
            var reason = wasPending ? "Hệ thống tự từ chối: quá giờ nhận xe mà đơn chưa được duyệt."
                : r.DepositDueAt is DateTime due && due < now ? $"Hệ thống tự huỷ: quá hạn đặt cọc {Notifier.Vn(due)} mà chưa nhận cọc."
                : "Hệ thống tự huỷ: quá giờ nhận xe mà chưa nhận cọc.";
            if (wasPending) r.RejectionReason = reason;
            else r.CustomerNotes = string.IsNullOrWhiteSpace(r.CustomerNotes) ? reason : r.CustomerNotes + " | " + reason;
            if (r.Contract != null && r.Contract.ClosedAt == null)
            {
                r.Contract.Status = ContractStatus.Terminated;
                r.Contract.ClosedAt = now;
            }
            Notifier.Add(db, r, wasPending ? "RENTAL_REJECTED" : "RENTAL_CANCELLED", wasPending ? "Đơn thuê không được duyệt" : "Đơn thuê đã tự huỷ", reason);
            db.AuditLogs.Add(new AuditLog
            {
                Action = "AUTO_EXPIRE_RENTAL",
                EntityName = "Rental",
                EntityId = r.Id,
                NewValues = $"{{\"bookingCode\":\"{r.BookingCode}\",\"reason\":\"{reason}\"}}",
                Timestamp = now
            });
        }
        await db.SaveChangesAsync(ct);
        _logger.LogInformation("Đã tự đóng {Count} đơn quá hạn đặt cọc hoặc quá giờ nhận xe", stale.Count);
        return stale.Count;
    }
}
