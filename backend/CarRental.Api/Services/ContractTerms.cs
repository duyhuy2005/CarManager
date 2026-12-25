using System.Text.Json;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Infrastructure.Data;

namespace CarRental.Api.Services;

/// <summary>Mức phí ghi ở Điều 3 hợp đồng, chụp lại lúc khách ký</summary>
public record ContractFees(
    int KmLimitPerDay, decimal ExcessKmRate, decimal LateFeePerHour, decimal FuelServiceFee,
    decimal CleaningFeeMin, decimal CleaningFeeMax, decimal DeodorizeFee)
{
    public static ContractFees From(FacilityPolicy p) =>
        new(p.KmLimitPerDay, p.ExcessKmRate, p.LateFeePerHour, p.FuelServiceFee, p.CleaningFeeMin, p.CleaningFeeMax, p.DeodorizeFee);

    /// <summary>Dấu nhận biết bộ phí khách đang đọc; bảng phí đổi giữa lúc đọc và lúc ký thì khách phải đọc lại</summary>
    public string Stamp => string.Join('-', new[] { KmLimitPerDay, ExcessKmRate, LateFeePerHour, FuelServiceFee, CleaningFeeMin, CleaningFeeMax, DeodorizeFee }
        .Select(v => v.ToString("0.##", System.Globalization.CultureInfo.InvariantCulture)));
}

/// <summary>
/// Phần nội dung hợp đồng thuê xe phải giữ nguyên sau khi ký: mức phí và căn cứ pháp lý.
/// Web và ứng dụng điện thoại đọc từ đây, không tự ghi cứng.
/// </summary>
public static class ContractTerms
{
    public const string Version = "541-2026-12-25";

    public static readonly string[] LegalBases =
    {
        "Bộ luật Dân sự số 91/2015/QH13",
        "Luật Trật tự, an toàn giao thông đường bộ số 36/2024/QH15 và Luật Đường bộ số 35/2024/QH15",
        "Luật Giao dịch điện tử số 20/2023/QH15 về giá trị pháp lý của chữ ký và chứng từ điện tử",
        "Nghị định 168/2024/NĐ-CP (được sửa đổi, bổ sung bởi Nghị định 238/2026/NĐ-CP) về xử phạt vi phạm trật tự, an toàn giao thông đường bộ",
        "Nhu cầu sử dụng thực tế và sự thoả thuận tự nguyện, bình đẳng giữa hai bên",
    };

    /// <summary>Căn cứ trên mẫu trước ngày 25/12/2026: hợp đồng đã ký theo mẫu đó thì vẫn hiện đúng như lúc ký</summary>
    private static readonly string[] EarlierLegalBases =
    {
        "Bộ luật Dân sự số 91/2015/QH13",
        "Luật Giao thông đường bộ số 23/2008/QH12 và các quy chuẩn kỹ thuật an toàn",
        "Luật Giao dịch điện tử số 20/2023/QH15 về giá trị pháp lý của chữ ký và chứng từ điện tử",
        "Nghị định 100/2019/NĐ-CP và Nghị định 123/2021/NĐ-CP về xử phạt vi phạm giao thông",
        "Nhu cầu sử dụng thực tế và sự thoả thuận tự nguyện, bình đẳng giữa hai bên",
    };

    /// <summary>Mức phí in cứng trên mẫu hợp đồng trước khi bản chụp lúc ký có lưu phí</summary>
    private static readonly ContractFees EarlierFees = new(350, 3_000m, 70_000m, 50_000m, 70_000m, 150_000m, 500_000m);

    /// <summary>Phí áp dụng cho đơn: đã ký thì theo hợp đồng, chưa ký thì theo bảng phí hiện tại.</summary>
    public static ContractFees FeesFor(RentalContract? contract, FacilityPolicy current)
    {
        if (!Signed(contract)) return ContractFees.From(current);
        return Read<ContractFees>(contract!.SignedSnapshotJson, "Fees") ?? EarlierFees;
    }

    public static string[] LegalBasesFor(RentalContract? contract) =>
        !Signed(contract) ? LegalBases : Read<string[]>(contract!.SignedSnapshotJson, "LegalBases") ?? EarlierLegalBases;

    /// <summary>
    /// Bảng quy định dùng để lập phiếu nghiệm thu của một đơn. Phí theo hợp đồng đã ký; giá nhiên liệu theo thời điểm trả xe
    /// (hợp đồng ghi như vậy) và hạn mức duyệt nội bộ theo cài đặt hiện tại.
    /// </summary>
    public static async Task<FacilityPolicy> PolicyForAsync(CarRentalDbContext context, RentalContract? contract)
    {
        var policy = await FacilityPolicy.LoadAsync(context);
        var fees = FeesFor(contract, policy);
        policy.KmLimitPerDay = fees.KmLimitPerDay;
        policy.ExcessKmRate = fees.ExcessKmRate;
        policy.LateFeePerHour = fees.LateFeePerHour;
        policy.FuelServiceFee = fees.FuelServiceFee;
        policy.CleaningFeeMin = fees.CleaningFeeMin;
        policy.CleaningFeeMax = fees.CleaningFeeMax;
        policy.DeodorizeFee = fees.DeodorizeFee;
        return policy;
    }

    private static bool Signed(RentalContract? c) => c?.CustomerSignedAt != null || c?.SignedAt != null;

    private static T? Read<T>(string? snapshotJson, string property) where T : class
    {
        if (string.IsNullOrEmpty(snapshotJson)) return null;
        using var doc = JsonDocument.Parse(snapshotJson);
        return doc.RootElement.TryGetProperty(property, out var value) ? value.Deserialize<T>() : null;
    }
}
