using Microsoft.EntityFrameworkCore;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;

namespace CarRental.Api.Services;

public interface IScheduleConflictValidator
{
    /// <summary>
    /// Kiểm tra xem khoảng thời gian [requestedStart, requestedEnd) của vehicleId có bị xung đột
    /// với các đơn thuê đã giữ chỗ hoặc các lịch bảo dưỡng/sửa chữa hay không.
    /// </summary>
    /// <param name="vehicleId">ID xe</param>
    /// <param name="requestedStart">Bắt đầu tính (Inclusive)</param>
    /// <param name="requestedEnd">Kết thúc không tính (Exclusive)</param>
    /// <param name="excludeRentalId">Loại trừ đơn thuê hiện tại nếu đang cập nhật chính nó</param>
    /// <param name="extension">Kéo dài đơn đang có: chừa khoảng nghỉ trước chuyến kế tiếp, không xét lại chuyến trước</param>
    /// <returns>IsConflict (true nếu bị trùng lịch), ConflictReason (lý do cụ thể)</returns>
    Task<(bool IsConflict, string? ConflictReason)> CheckConflictAsync(
        int vehicleId,
        DateTime requestedStart,
        DateTime requestedEnd,
        int? excludeRentalId = null,
        bool forRental = true,
        int? excludeBlockId = null,
        bool extension = false);

    /// <summary>
    /// Trả về lý do nếu đăng kiểm hoặc bảo hiểm bắt buộc của xe chưa khai báo hoặc hết hạn trước thời điểm until; null nếu đủ và còn hạn.
    /// </summary>
    Task<string?> DocumentProblemAsync(int vehicleId, DateTime until);

    /// <summary>
    /// Lấy danh sách các khoảng thời gian bị chặn/đã đặt của xe để frontend hiển thị lịch
    /// </summary>
    Task<List<BlockedIntervalDto>> GetVehicleUnavailableIntervalsAsync(int vehicleId, DateTime fromDate, DateTime toDate);
}

public class BlockedIntervalDto
{
    public DateTime Start { get; set; }
    public DateTime End { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty; // "Rental" hoặc "Maintenance"
}

public class ScheduleConflictValidator : IScheduleConflictValidator
{
    private readonly CarRentalDbContext _context;

    // Các trạng thái đơn thuê chiếm giữ lịch xe
    private static readonly RentalStatus[] HoldingScheduleStatuses = new[]
    {
        RentalStatus.Confirmed,
        RentalStatus.Deposited,
        RentalStatus.InProgress
    };

    // Các trạng thái chặn lịch bảo dưỡng/sửa chữa
    private static readonly ScheduleBlockStatus[] ActiveBlockStatuses = new[]
    {
        ScheduleBlockStatus.Scheduled,
        ScheduleBlockStatus.InProgress
    };

    public ScheduleConflictValidator(CarRentalDbContext context)
    {
        _context = context;
    }

    public async Task<(bool IsConflict, string? ConflictReason)> CheckConflictAsync(
        int vehicleId,
        DateTime requestedStart,
        DateTime requestedEnd,
        int? excludeRentalId = null,
        bool forRental = true,
        int? excludeBlockId = null,
        bool extension = false)
    {
        if (requestedStart >= requestedEnd)
        {
            return (true, "Thời gian bắt đầu phải trước thời gian kết thúc.");
        }

        // 0. Xe đang không khai thác được thì không nhận khách (lịch bảo dưỡng vẫn được đặt cho xe này)
        if (forRental)
        {
            var reason = await UnrentableReasonAsync(vehicleId);
            reason ??= await DocumentProblemAsync(vehicleId, requestedEnd);
            if (reason != null) return (true, reason);
        }

        // Quy ước nửa mở [Start, End): Hai khoảng thời gian giao nhau khi và chỉ khi:
        // Existing.Start < Requested.End AND Requested.Start < Existing.End

        // 1. Kiểm tra xung đột với các Đơn thuê xe đang chiếm lịch.
        // Giữa hai chuyến phải có khoảng nghỉ để nghiệm thu và chuẩn bị xe; lịch bảo dưỡng thì xếp sát được.
        var turnaround = forRental || extension ? await TurnaroundHoursAsync() : 0;
        var paddedEnd = requestedEnd.AddHours(turnaround);
        var paddedStart = extension ? requestedStart : requestedStart.AddHours(-turnaround);
        var conflictingRental = await _context.Rentals
            .AsNoTracking()
            .Where(r => r.VehicleId == vehicleId
                        && (!excludeRentalId.HasValue || r.Id != excludeRentalId.Value)
                        && HoldingScheduleStatuses.Contains(r.Status)
                        && r.StartDate < paddedEnd
                        && paddedStart < r.EndDate)
            .Select(r => new { r.BookingCode, r.StartDate, r.EndDate, r.Status })
            .FirstOrDefaultAsync();

        if (conflictingRental != null)
        {
            var touching = conflictingRental.StartDate >= requestedEnd || requestedStart >= conflictingRental.EndDate;
            return (true, $"Xe đã có khách đặt giữ chỗ từ {conflictingRental.StartDate.AddHours(7):dd/MM/yyyy HH:mm} đến {conflictingRental.EndDate.AddHours(7):dd/MM/yyyy HH:mm}."
                + (touching ? $" Giữa hai chuyến cần {turnaround} giờ để kiểm tra và vệ sinh xe." : ""));
        }

        // 1b. Xe quá hạn chưa trả vẫn đang ở ngoài dù lịch trên đơn đã hết.
        // Trễ dưới 24 giờ: chặn lịch bắt đầu trong 24 giờ tới. Trễ từ 24 giờ: chặn mọi lịch mới đến khi xe về.
        var nowUtc = DateTime.UtcNow;
        var overdueEnd = await _context.Rentals
            .AsNoTracking()
            .Where(r => r.VehicleId == vehicleId
                        && (!excludeRentalId.HasValue || r.Id != excludeRentalId.Value)
                        && r.Status == RentalStatus.InProgress
                        && r.EndDate < nowUtc
                        // Đã có biên bản nhận xe về thì xe đã ở bãi, chỉ còn chờ khách quyết toán
                        && !r.HandoverRecords.Any(h => h.HandoverType == HandoverType.Return))
            .OrderBy(r => r.EndDate)
            .Select(r => (DateTime?)r.EndDate)
            .FirstOrDefaultAsync();

        if (overdueEnd != null && (overdueEnd.Value <= nowUtc.AddHours(-24) || requestedStart < nowUtc.AddHours(24)))
        {
            return (true, "Xe đang quá hạn trả và chưa về bãi nên chưa nhận lịch mới. Vui lòng chọn xe khác hoặc đợi xe được nhận lại.");
        }

        // 2. Kiểm tra xung đột với Lịch bảo dưỡng / sửa chữa đang hoạt động
        var conflictingMaintenance = await _context.VehicleBlockedSchedules
            .AsNoTracking()
            .Where(s => s.VehicleId == vehicleId
                        && (!excludeBlockId.HasValue || s.Id != excludeBlockId.Value)
                        && ActiveBlockStatuses.Contains(s.Status)
                        && s.StartTime < requestedEnd
                        && requestedStart < s.EndTime)
            .Select(s => new { s.Reason, s.StartTime, s.EndTime, s.BlockType })
            .FirstOrDefaultAsync();

        if (conflictingMaintenance != null)
        {
            return (true, $"Xe có lịch chặn ({conflictingMaintenance.Reason}) từ {conflictingMaintenance.StartTime.AddHours(7):dd/MM/yyyy HH:mm} đến {conflictingMaintenance.EndTime.AddHours(7):dd/MM/yyyy HH:mm}.");
        }

        return (false, null);
    }

    private int? _turnaroundHours;
    private async Task<int> TurnaroundHoursAsync() => _turnaroundHours ??= (await FacilityPolicy.LoadAsync(_context)).TurnaroundHours;

    public async Task<string?> DocumentProblemAsync(int vehicleId, DateTime until)
    {
        // Giấy tờ còn hiệu lực đến hết ngày ghi hạn, tính theo giờ Việt Nam
        var lastDay = DateOnly.FromDateTime(until.AddHours(7));
        var latest = await _context.VehicleDocuments.AsNoTracking()
            .Where(d => d.VehicleId == vehicleId && d.VoidedAt == null && d.VerifiedAt != null
                        && (d.DocumentType == VehicleDocumentType.Inspection || d.DocumentType == VehicleDocumentType.CivilInsurance))
            .GroupBy(d => d.DocumentType)
            .Select(g => new { Type = g.Key, Expiry = g.Max(d => d.ExpiryDate) })
            .ToListAsync();
        var missing = new[] { VehicleDocumentType.Inspection, VehicleDocumentType.CivilInsurance }
            .Where(t => latest.All(d => d.Type != t)).Select(DocumentName).ToList();
        if (missing.Count > 0) return $"Xe chưa có hồ sơ {string.Join(" và ", missing)} nên chưa nhận khách.";

        var expired = latest.Where(d => d.Expiry < lastDay).OrderBy(d => d.Expiry).FirstOrDefault();
        if (expired == null) return null;
        var pending = await _context.VehicleDocuments.AsNoTracking()
            .AnyAsync(d => d.VehicleId == vehicleId && d.VoidedAt == null && d.VerifiedAt == null && d.DocumentType == expired.Type && d.ExpiryDate >= lastDay);
        return $"Xe có {DocumentName(expired.Type)} hạn đến {expired.Expiry:dd/MM/yyyy}, không đủ cho thời gian thuê này."
            + (pending ? " Bản gia hạn đang chờ quản trị viên xác nhận." : "");
    }

    private static string DocumentName(VehicleDocumentType type) =>
        type == VehicleDocumentType.Inspection ? "đăng kiểm" : "bảo hiểm bắt buộc";

    private async Task<string?> UnrentableReasonAsync(int vehicleId)
    {
        var status = await _context.Vehicles.AsNoTracking()
            .Where(v => v.Id == vehicleId && v.IsActive)
            .Select(v => (VehiclePhysicalStatus?)v.PhysicalStatus)
            .FirstOrDefaultAsync();

        switch (status)
        {
            case null:
            case VehiclePhysicalStatus.Decommissioned:
                return "Xe đã ngừng khai thác.";
            case VehiclePhysicalStatus.WithOwner:
                return "Chủ xe đang tạm giữ xe nên chưa nhận lịch thuê.";
            case VehiclePhysicalStatus.InMaintenance:
            case VehiclePhysicalStatus.UnderRepair:
                // Có lịch xưởng còn hạn: chỉ chặn đúng khoảng đó (kiểm tra ở bước 2).
                // Không có lịch, hoặc đã quá giờ hẹn mà chưa xong: chặn đến khi nhân viên xác nhận xe xong.
                var now = DateTime.UtcNow;
                var hasPlannedEnd = await _context.VehicleBlockedSchedules.AnyAsync(b =>
                    b.VehicleId == vehicleId && b.Status == ScheduleBlockStatus.InProgress && b.EndTime > now);
                return hasPlannedEnd ? null : "Xe đang bảo dưỡng hoặc sửa chữa, chưa có ngày xong nên chưa nhận lịch thuê.";
            default:
                return null;
        }
    }

    public async Task<List<BlockedIntervalDto>> GetVehicleUnavailableIntervalsAsync(int vehicleId, DateTime fromDate, DateTime toDate)
    {
        var result = new List<BlockedIntervalDto>();

        // Lấy các đơn thuê trùng trong khoảng, gồm cả khoảng nghỉ trước và sau chuyến để khách chọn giờ khớp với lúc đặt
        var turnaround = await TurnaroundHoursAsync();
        var rentals = await _context.Rentals
            .AsNoTracking()
            .Where(r => r.VehicleId == vehicleId
                        && HoldingScheduleStatuses.Contains(r.Status)
                        && r.StartDate.AddHours(-turnaround) < toDate
                        && fromDate < r.EndDate.AddHours(turnaround))
            .Select(r => new BlockedIntervalDto
            {
                Start = r.StartDate.AddHours(-turnaround),
                End = r.EndDate.AddHours(turnaround),
                Reason = "Đã có khách đặt thuê",
                Type = "Rental"
            })
            .ToListAsync();

        result.AddRange(rentals);

        // Lấy các lịch bảo dưỡng trùng trong khoảng
        var maintenances = await _context.VehicleBlockedSchedules
            .AsNoTracking()
            .Where(s => s.VehicleId == vehicleId
                        && ActiveBlockStatuses.Contains(s.Status)
                        && s.StartTime < toDate
                        && fromDate < s.EndTime)
            .Select(s => new BlockedIntervalDto
            {
                Start = s.StartTime,
                End = s.EndTime,
                Reason = s.Reason,
                Type = "Maintenance"
            })
            .ToListAsync();

        result.AddRange(maintenances);

        return result.OrderBy(x => x.Start).ToList();
    }
}
