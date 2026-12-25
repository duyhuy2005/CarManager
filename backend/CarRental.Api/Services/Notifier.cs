using System.Net;
using System.Net.Mail;
using System.Text;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;

namespace CarRental.Api.Services;

/// <summary>
/// Ghi thông báo cho khách vào cùng DbContext với thay đổi nghiệp vụ: lưu chung một lần, không lệch nhau.
/// Thư email được gửi sau bởi <see cref="NotificationEmailService"/>.
/// </summary>
public static class Notifier
{
    /// <summary>Giờ máy chủ (UTC) viết theo giờ Việt Nam cho nội dung thông báo</summary>
    public static string Vn(DateTime utc) => utc.AddHours(7).ToString("HH:mm dd/MM/yyyy");

    public static void Add(CarRentalDbContext db, Rental rental, string kind, string title, string body) =>
        db.Notifications.Add(new Notification
        {
            UserId = rental.CustomerId,
            RentalId = rental.Id,
            Kind = kind,
            Title = Cut($"{title} ({rental.BookingCode})", 150),
            Body = Cut(body, 1000),
            CreatedAt = DateTime.UtcNow,
            EmailStatus = EmailDelivery.Queued
        });

    /// <summary>
    /// Báo việc cho nhân viên: người phụ trách đơn nếu có, chưa có thì mọi nhân viên đang làm, không còn nhân viên
    /// thì quản trị viên. Loại thông báo có tiền tố STAFF_ để không lẫn với thông báo của khách.
    /// </summary>
    public static async Task AddStaffAsync(CarRentalDbContext db, Rental rental, string kind, string title, string body, CancellationToken ct = default)
    {
        List<int> ids = new();
        if (rental.AssignedStaffId is int assigned && await db.Users.AnyAsync(u => u.Id == assigned && u.IsActive, ct))
            ids.Add(assigned);
        if (ids.Count == 0)
            ids = await db.Users.Where(u => u.IsActive && u.Role == UserRole.Staff).Select(u => u.Id).ToListAsync(ct);
        if (ids.Count == 0)
            ids = await db.Users.Where(u => u.IsActive && u.Role == UserRole.Admin).Select(u => u.Id).ToListAsync(ct);
        foreach (var id in ids)
            db.Notifications.Add(new Notification
            {
                UserId = id,
                Rental = rental, // đơn mới chưa có Id: EF điền khoá ngoại khi lưu
                Kind = "STAFF_" + kind,
                Title = Cut($"{title} ({rental.BookingCode})", 150),
                Body = Cut(body, 1000),
                CreatedAt = DateTime.UtcNow,
                EmailStatus = EmailDelivery.Queued
            });
    }

    /// <summary>Lời nhắc chỉ gửi một lần cho mỗi đơn</summary>
    public static async Task<bool> SentAsync(CarRentalDbContext db, int rentalId, string kind, CancellationToken ct = default) =>
        await db.Notifications.AnyAsync(n => n.RentalId == rentalId && n.Kind == kind, ct);

    private static string Cut(string s, int max) => s.Length <= max ? s : s[..(max - 1)] + "…";

    /// <summary>
    /// Nhắc khách trước hạn đặt cọc, giờ nhận, giờ trả, khi quá hạn trả xe và trước hạn xác nhận phiếu nghiệm thu.
    /// </summary>
    public static async Task<int> RemindAsync(CarRentalDbContext db, CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var count = 0;
        var policyHours = await db.FacilityPolicies.Select(p => (int?)p.OverdueContactEveryHours).FirstOrDefaultAsync(ct) ?? 12;

        var depositSoon = await db.Rentals.Where(r => r.Status == RentalStatus.Confirmed && r.DepositReportedAt == null
                && r.DepositDueAt != null && r.DepositDueAt > now && r.DepositDueAt <= now.AddHours(6)
                && r.ConfirmedAt < now.AddHours(-1)
                && !db.Notifications.Any(n => n.RentalId == r.Id && n.Kind == "DEPOSIT_DUE_SOON" && n.CreatedAt > r.DepositDueAt.Value.AddHours(-6))).ToListAsync(ct);
        foreach (var r in depositSoon)
        {
            Add(db, r, "DEPOSIT_DUE_SOON", "Sắp hết hạn đặt cọc",
                $"Xe được giữ cho bạn đến {Vn(r.DepositDueAt!.Value)}. Ký hợp đồng và chuyển cọc {r.DepositAmount:N0} đ trước giờ này; quá hạn đơn tự huỷ và xe mở lại cho khách khác.");
            count++;
        }

        var pickup = await db.Rentals.Where(r => r.Status == RentalStatus.Deposited && r.StartDate > now && r.StartDate <= now.AddHours(3)
                && !db.Notifications.Any(n => n.RentalId == r.Id && n.Kind == "PICKUP_SOON")).ToListAsync(ct);
        foreach (var r in pickup)
        {
            Add(db, r, "PICKUP_SOON", "Sắp đến giờ nhận xe",
                $"Bạn nhận xe lúc {Vn(r.StartDate)}. Mang theo CCCD và GPLX bản gốc để nhân viên đối chiếu, kiểm tra xe cùng nhân viên rồi ký biên bản giao xe trên trang Chuyến của tôi.");
            count++;
        }

        var out_ = db.Rentals.Where(r => r.Status == RentalStatus.InProgress
            && !r.HandoverRecords.Any(h => h.HandoverType == HandoverType.Return));
        var returnSoon = await out_.Where(r => r.EndDate > now && r.EndDate <= now.AddHours(3)
                && !db.Notifications.Any(n => n.RentalId == r.Id && n.Kind == "RETURN_SOON")).ToListAsync(ct);
        foreach (var r in returnSoon)
        {
            Add(db, r, "RETURN_SOON", "Sắp đến giờ trả xe",
                $"Hạn trả xe là {Vn(r.EndDate)}. Cần thêm thời gian thì gửi yêu cầu gia hạn trên trang Chuyến của tôi trước giờ trả; trả trễ tính phí theo giờ như hợp đồng.");
            count++;
        }

        var overdue = await out_.Where(r => r.EndDate < now.AddHours(-1)
                && !db.Notifications.Any(n => n.RentalId == r.Id && n.Kind == "OVERDUE" && n.CreatedAt > now.AddHours(-policyHours))).ToListAsync(ct);
        foreach (var r in overdue)
        {
            var hours = (int)(now - r.EndDate).TotalHours;
            await AddStaffAsync(db, r, "OVERDUE", "Xe quá hạn trả",
                $"Quá giờ trả {Vn(r.EndDate)} khoảng {(hours >= 48 ? $"{hours / 24} ngày" : $"{hours} giờ")}. Gọi khách và ghi kết quả liên hệ trong đơn.", ct);
            Add(db, r, "OVERDUE", "Xe đã quá hạn trả",
                $"Xe đã quá giờ trả {Vn(r.EndDate)} khoảng {(hours >= 48 ? $"{hours / 24} ngày" : $"{hours} giờ")}. Phí trễ đang được tính theo giờ. Hãy mang xe về cơ sở hoặc liên hệ nhân viên ngay; quá hạn kéo dài cơ sở sẽ thu hồi xe theo hợp đồng.");
            count++;
        }

        var settleSoon = await db.Rentals.Where(r => r.Status == RentalStatus.InProgress
                && r.SettlementDueAt != null && r.SettlementDueAt > now && r.SettlementDueAt <= now.AddHours(12)
                && (r.SettlementDisputedAt == null || (r.DisputeResolvedAt != null && r.DisputeResolvedAt >= r.SettlementDisputedAt))
                && !db.Notifications.Any(n => n.RentalId == r.Id && n.Kind == "SETTLEMENT_DUE_SOON" && n.CreatedAt > r.SettlementDueAt.Value.AddHours(-12)))
            .ToListAsync(ct);
        foreach (var r in settleSoon)
        {
            Add(db, r, "SETTLEMENT_DUE_SOON", "Sắp hết hạn xác nhận phiếu nghiệm thu",
                $"Bạn còn đến {Vn(r.SettlementDueAt!.Value)} để đồng ý hoặc khiếu nại phiếu nghiệm thu. Quá hạn, phiếu được coi là đã đồng ý và đơn tự hoàn tất.");
            count++;
        }

        if (count > 0) await db.SaveChangesAsync(ct);
        return count;
    }
}

/// <summary>
/// Gửi thư cho các thông báo đang chờ. Mặc định ghi thư ra thư mục (Email:Mode = Pickup) để xem được khi chạy thử;
/// đặt Mode = Smtp cùng máy chủ thư để gửi thật, Mode = Off để tắt.
/// </summary>
public class NotificationEmailService : BackgroundService
{
    private const int MaxAttempts = 5;
    private readonly IServiceScopeFactory _scopes;
    private readonly IConfiguration _config;
    private readonly IWebHostEnvironment _env;
    private readonly ILogger<NotificationEmailService> _logger;

    public NotificationEmailService(IServiceScopeFactory scopes, IConfiguration config, IWebHostEnvironment env, ILogger<NotificationEmailService> logger)
    {
        _scopes = scopes;
        _config = config;
        _env = env;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken);
        while (!stoppingToken.IsCancellationRequested)
        {
            try { await SendPendingAsync(stoppingToken); }
            catch (Exception ex) when (ex is not OperationCanceledException) { _logger.LogWarning(ex, "Gửi thư thông báo thất bại"); }
            await Task.Delay(TimeSpan.FromMinutes(1), stoppingToken);
        }
    }

    public async Task<int> SendPendingAsync(CancellationToken ct = default)
    {
        var mode = _config["Email:Mode"] ?? "Pickup";
        if (mode.Equals("Off", StringComparison.OrdinalIgnoreCase)) return 0;

        using var scope = _scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CarRentalDbContext>();
        var batch = await db.Notifications.Include(n => n.User)
            .Where(n => n.EmailStatus == EmailDelivery.Queued)
            .OrderBy(n => n.CreatedAt).Take(30).ToListAsync(ct);
        if (batch.Count == 0) return 0;

        using var client = CreateClient(mode);
        var from = new MailAddress(_config["Email:From"] ?? "thongbao@carrental-myhao.example", "CarRental Mỹ Hào");
        var sent = 0;
        foreach (var n in batch)
        {
            var to = n.User?.Email?.Trim();
            if (string.IsNullOrEmpty(to) || !MailAddress.TryCreate(to, out var address))
            {
                n.EmailStatus = EmailDelivery.None; // khách không có email hợp lệ: chỉ xem trong tài khoản
                continue;
            }
            try
            {
                using var msg = new MailMessage(from, address)
                {
                    Subject = n.Title,
                    SubjectEncoding = Encoding.UTF8,
                    BodyEncoding = Encoding.UTF8,
                    Body = $"Chào {n.User!.FullName},\n\n{n.Body}\n\n{(n.Kind.StartsWith("STAFF_") ? "Xử lý trong Bàn làm việc nhân viên." : "Xem chi tiết ở mục Chuyến của tôi trên trang CarRental Mỹ Hào.")}\n\nCarRental Mỹ Hào\nĐường Nguyễn Văn Linh, phường Bần Yên Nhân, TX Mỹ Hào\nThư gửi tự động, vui lòng không trả lời thư này."
                };
                await client.SendMailAsync(msg, ct);
                n.EmailStatus = EmailDelivery.Sent;
                n.EmailedAt = DateTime.UtcNow;
                n.EmailError = null;
                sent++;
            }
            catch (Exception ex) when (ex is SmtpException or InvalidOperationException or IOException)
            {
                n.EmailAttempts++;
                n.EmailError = ex.Message.Length > 300 ? ex.Message[..300] : ex.Message;
                if (n.EmailAttempts >= MaxAttempts) n.EmailStatus = EmailDelivery.Failed;
            }
        }
        await db.SaveChangesAsync(ct);
        if (sent > 0) _logger.LogInformation("Đã gửi {Count} thư thông báo ({Mode})", sent, mode);
        return sent;
    }

    /// <summary>
    /// Gửi ngay một thư không lưu vào thông báo (mã đặt lại mật khẩu, mã xác minh email), để mã không nằm trong CSDL.
    /// Trả về false khi tắt gửi thư hoặc gửi lỗi.
    /// </summary>
    public async Task<bool> SendDirectAsync(string to, string toName, string subject, string body, CancellationToken ct = default)
    {
        var mode = _config["Email:Mode"] ?? "Pickup";
        if (mode.Equals("Off", StringComparison.OrdinalIgnoreCase) || !MailAddress.TryCreate(to, out var address)) return false;
        try
        {
            using var client = CreateClient(mode);
            var from = new MailAddress(_config["Email:From"] ?? "thongbao@carrental-myhao.example", "CarRental Mỹ Hào");
            using var msg = new MailMessage(from, address)
            {
                Subject = subject,
                SubjectEncoding = Encoding.UTF8,
                BodyEncoding = Encoding.UTF8,
                Body = $"Chào {toName},\n\n{body}\n\nCarRental Mỹ Hào\nThư gửi tự động, vui lòng không trả lời thư này."
            };
            await client.SendMailAsync(msg, ct);
            return true;
        }
        catch (Exception ex) when (ex is SmtpException or InvalidOperationException or IOException)
        {
            _logger.LogWarning(ex, "Gửi thư {Subject} thất bại", subject);
            return false;
        }
    }

    private SmtpClient CreateClient(string mode)
    {
        if (mode.Equals("Smtp", StringComparison.OrdinalIgnoreCase))
        {
            var client = new SmtpClient(_config["Email:Host"], int.TryParse(_config["Email:Port"], out var p) ? p : 587)
            {
                EnableSsl = !bool.TryParse(_config["Email:EnableSsl"], out var ssl) || ssl,
                DeliveryMethod = SmtpDeliveryMethod.Network
            };
            if (!string.IsNullOrEmpty(_config["Email:User"]))
                client.Credentials = new NetworkCredential(_config["Email:User"], _config["Email:Password"]);
            return client;
        }
        var folder = Path.GetFullPath(Path.Combine(_env.ContentRootPath, _config["Email:PickupFolder"] ?? "../../mail-outbox"));
        Directory.CreateDirectory(folder);
        return new SmtpClient { DeliveryMethod = SmtpDeliveryMethod.SpecifiedPickupDirectory, PickupDirectoryLocation = folder };
    }
}
