using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace CarRental.Api.Infrastructure.Security;

/// <summary>
/// Tỷ lệ chia doanh thu với chủ xe và số tiền mỗi bên hưởng là thông tin kinh doanh chỉ quản trị xem.
/// Nhân viên vẫn mở được hồ sơ chủ xe, hợp đồng ký gửi để làm việc với xe, nhưng phản hồi trả về bị bỏ các trường
/// chia tiền và các câu nêu tỷ lệ chia trong điều khoản hay tóm tắt phụ lục.
/// Lọc trên bản JSON cuối cùng nên trường mới thêm vào sau này cũng bị bỏ, miễn là trùng tên trong danh sách.
/// </summary>
public static class RevenueSplitRedactor
{
    public const string Hidden = "[Tỷ lệ chia doanh thu: chỉ quản trị xem]";

    private static readonly HashSet<string> SplitKeys = new(StringComparer.OrdinalIgnoreCase)
    {
        "revenueSharePercentage", "commissionRate", "companyRate", "commissionRateSnapshot",
        "partnerCommissionRateSnapshot", "partnerShareAmount", "companyShareAmount",
        "agreedCommissionRate", "previousCommissionRate", "newCommissionRate",
        "totalOwnerGrossShare", "totalCompanyGrossShare"
    };

    // Một câu (không vượt qua dấu chấm hay chấm phẩy kết câu) có nói tới tỷ lệ chia hoặc phần hưởng kèm con số phần trăm
    private static readonly Regex SplitSentence = new(
        @"(?<=^|[.;]\s)(?:(?![.;]\s).)*?(?:tỷ lệ (?:phân )?chia|hưởng)(?:(?![.;]\s).)*?\d+(?:[.,]\d+)?\s*%(?:(?![.;](?:\s|$)).)*[.;]?",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled, TimeSpan.FromMilliseconds(200));

    /// <summary>Quản trị: trả nguyên. Người khác: trả bản đã bỏ phần chia doanh thu.</summary>
    public static IActionResult OkForRole(this ControllerBase controller, object body)
    {
        if (controller.User.IsInRole("Admin")) return controller.Ok(body);
        var options = controller.HttpContext.RequestServices.GetRequiredService<IOptions<JsonOptions>>().Value.JsonSerializerOptions;
        return controller.Ok(Redact(body, options));
    }

    public static JsonNode? Redact(object body, JsonSerializerOptions options)
    {
        var node = JsonSerializer.SerializeToNode(body, options);
        Walk(node);
        return node;
    }

    public static string Scrub(string text)
    {
        try { return SplitSentence.Replace(text, Hidden); }
        catch (RegexMatchTimeoutException) { return text.Contains('%') ? Hidden : text; }
    }

    private static void Walk(JsonNode? node)
    {
        switch (node)
        {
            case JsonObject obj:
                foreach (var key in obj.Select(p => p.Key).ToList())
                {
                    if (SplitKeys.Contains(key)) { obj.Remove(key); continue; }
                    var child = obj[key];
                    if (child is JsonValue v && v.TryGetValue<string>(out var s))
                    {
                        var clean = Scrub(s);
                        if (!ReferenceEquals(clean, s) && clean != s) obj[key] = clean;
                    }
                    else Walk(child);
                }
                break;
            case JsonArray arr:
                for (var i = 0; i < arr.Count; i++)
                {
                    if (arr[i] is JsonValue v && v.TryGetValue<string>(out var s))
                    {
                        var clean = Scrub(s);
                        if (clean != s) arr[i] = clean;
                    }
                    else Walk(arr[i]);
                }
                break;
        }
    }
}
