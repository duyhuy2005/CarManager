using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Services;

/// <summary>
/// Quy định cho thuê và bảng giá dịch vụ của cơ sở Mỹ Hào. Máy chủ là nơi duy nhất tính tiền theo bảng này;
/// trang khách hàng hiển thị cùng các con số để phần tạm tính khớp số tiền trên đơn.
/// </summary>
public static class RentalRules
{
    public const int MinHours = 4;
    /// <summary>Vết hư hỏng từ mức này cần số báo giá gara hoặc phiếu giám định</summary>
    public const decimal DamageQuoteThreshold = 2_000_000m;
    public const int MaxDays = 30;
    public const int MaxAdvanceDays = 90;
    public const int MaxPendingPerCustomer = 3;

    public const decimal MaxDeliveryKm = 20m;
    public const decimal DeliveryPerKm = 25_000m;
    public const decimal DeliveryMinimum = 50_000m;

    public const decimal PassengerInsurancePerDay = 50_000m;
    public const decimal ChildSeatPerDay = 50_000m;

    /// <summary>Gói thêm quãng đường: số km thêm → giá cả chuyến</summary>
    public static readonly IReadOnlyDictionary<int, decimal> KmPackages = new Dictionary<int, decimal>
    {
        [0] = 0m,
        [50] = 80_000m,
        [100] = 150_000m,
        [200] = 300_000m,
        [500] = 600_000m,
    };

    /// <summary>Các trạng thái đơn còn hiệu lực của khách (chưa kết thúc)</summary>
    public static readonly RentalStatus[] OpenStatuses =
    {
        RentalStatus.PendingConfirmation, RentalStatus.Confirmed, RentalStatus.Deposited, RentalStatus.InProgress
    };

    /// <summary>Quá giờ nhận xe chừng này mà chưa cọc hoặc chưa duyệt thì đơn tự đóng</summary>
    public static readonly TimeSpan UnpaidPickupGrace = TimeSpan.FromHours(2);

    /// <summary>Hạn đặt cọc tính từ lúc duyệt đơn, không muộn hơn mốc tự huỷ sau giờ nhận xe</summary>
    public static DateTime DepositDueAt(DateTime fromUtc, DateTime pickupUtc, int holdHours)
    {
        var due = fromUtc.AddHours(holdHours);
        var latest = pickupUtc + UnpaidPickupGrace;
        return due < latest ? due : latest;
    }

    public static decimal DeliveryFee(DeliveryMethod method, decimal km) =>
        method == DeliveryMethod.DoorDelivery ? Math.Max(DeliveryMinimum, Math.Ceiling(km) * DeliveryPerKm) : 0m;
}
