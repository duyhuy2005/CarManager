using System.Globalization;
using System.Text;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using CarRental.Api.Infrastructure.Data;
using CarRental.Api.Services;

// Số tiền trong thông báo hiển thị kiểu Việt Nam: 2.500.000
CultureInfo.DefaultThreadCurrentCulture = new CultureInfo("vi-VN");
var builder = WebApplication.CreateBuilder(args);

// 1. Cấu hình Database (SQL Server)
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection") 
    ?? "Server=.\\SQLEXPRESS;Database=MyHaoCarRentalDb;Integrated Security=True;TrustServerCertificate=True;";

builder.Services.AddDbContext<CarRentalDbContext>(options =>
{
    options.UseSqlServer(connectionString, sqlOptions =>
    {
        sqlOptions.EnableRetryOnFailure(
            maxRetryCount: 5,
            maxRetryDelay: TimeSpan.FromSeconds(10),
            errorNumbersToAdd: null);
    });
});

// 2. Cấu hình JWT Authentication
// Khoá ký phiên lấy từ biến môi trường hoặc file ngoài mã nguồn (JwtKey), không còn khoá viết cứng
CarRental.Api.Infrastructure.Security.JwtKey.Load(builder.Configuration, builder.Environment);
var jwtKey = CarRental.Api.Infrastructure.Security.JwtKey.Value;
var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "MyHaoCarRentalApi";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "MyHaoCarRentalApp";

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.RequireHttpsMetadata = false;
    options.SaveToken = true;
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
        ValidateIssuer = true,
        ValidIssuer = jwtIssuer,
        ValidateAudience = true,
        ValidAudience = jwtAudience,
        ValidateLifetime = true,
        ClockSkew = TimeSpan.Zero
    };
    // Mỗi yêu cầu kiểm tra tài khoản còn hoạt động và token được cấp sau lần đổi mật khẩu gần nhất:
    // khoá tài khoản hoặc đổi mật khẩu có hiệu lực ngay, không chờ token hết hạn.
    options.Events = new JwtBearerEvents
    {
        OnTokenValidated = async ctx =>
        {
            var idText = ctx.Principal?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            if (!int.TryParse(idText, out var userId)) { ctx.Fail("Token không hợp lệ."); return; }
            var db = ctx.HttpContext.RequestServices.GetRequiredService<CarRentalDbContext>();
            var state = await db.Users.AsNoTracking().Where(u => u.Id == userId)
                .Select(u => new { u.IsActive, u.PasswordChangedAt, u.SessionsRevokedAt, u.Role }).FirstOrDefaultAsync();
            if (state == null || !state.IsActive) { ctx.Fail("Tài khoản đã bị khoá."); return; }
            if (ctx.Principal!.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value != state.Role.ToString()) { ctx.Fail("Vai trò đã thay đổi."); return; }
            if (state.PasswordChangedAt != null || state.SessionsRevokedAt != null)
            {
                var iatText = ctx.Principal.FindFirst(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Iat)?.Value;
                var issued = long.TryParse(iatText, out var iat) ? DateTimeOffset.FromUnixTimeSeconds(iat).UtcDateTime : DateTime.MinValue;
                if (state.PasswordChangedAt != null && issued < state.PasswordChangedAt.Value) { ctx.Fail("Mật khẩu đã đổi, đăng nhập lại."); return; }
                if (state.SessionsRevokedAt != null && issued < state.SessionsRevokedAt.Value) ctx.Fail("Phiên đăng nhập đã bị đăng xuất.");
            }
        }
    };
});

builder.Services.AddAuthorization();

// 3. Đăng ký Domain & Infrastructure Services
builder.Services.AddScoped<IScheduleConflictValidator, ScheduleConflictValidator>();
builder.Services.AddSingleton<ISecureStorageService, SecureStorageService>();
builder.Services.AddHostedService<StaleRentalExpiryService>();
builder.Services.AddSingleton<NotificationEmailService>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<NotificationEmailService>());
builder.Services.AddSingleton<BackupService>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<BackupService>());
builder.Services.AddScoped<IAuthService, AuthService>();

// 4. Cấu hình CORS
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        policy.SetIsOriginAllowed(origin =>
              {
                  if (string.IsNullOrWhiteSpace(origin)) return false;
                  try
                  {
                      var uri = new Uri(origin);
                      return uri.Host == "localhost" || uri.Host == "127.0.0.1";
                  }
                  catch
                  {
                      return false;
                  }
              })
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

// 5. Cấu hình Controllers và JSON
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
        options.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
        options.JsonSerializerOptions.ReferenceHandler = ReferenceHandler.IgnoreCycles;
    });

// Giới hạn số lần gọi các chức năng công khai (tra cứu, nộp hồ sơ chủ xe) theo địa chỉ IP, chống dò mã và gửi tràn
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("public-lookup", http => System.Threading.RateLimiting.RateLimitPartition.GetFixedWindowLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new System.Threading.RateLimiting.FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
    // Đăng nhập, đăng ký, đổi mật khẩu: tối đa 10 lần mỗi phút cho một địa chỉ IP, chống dò mật khẩu
    o.AddPolicy("auth", http => System.Threading.RateLimiting.RateLimitPartition.GetFixedWindowLimiter(
        "auth:" + (http.Connection.RemoteIpAddress?.ToString() ?? "unknown"),
        _ => new System.Threading.RateLimiting.FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
    o.OnRejected = async (ctx, ct) =>
    {
        ctx.HttpContext.Response.ContentType = "application/json";
        await ctx.HttpContext.Response.WriteAsJsonAsync(new { success = false, message = "Bạn thao tác quá nhiều lần. Thử lại sau 1 phút." }, ct);
    };
});

// Khoá mã hoá CCCD, GPLX, hợp đồng đã ký: phải có trước khi đọc hoặc ghi CSDL
CarRental.Api.Infrastructure.Security.SensitiveData.ConfigureFrom(builder.Configuration, builder.Environment);

var app = builder.Build();

// Khởi tạo Database và Seeder
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    try
    {
        var context = services.GetRequiredService<CarRentalDbContext>();
        await DbInitializer.SeedAsync(context);
        Console.WriteLine("[Database] Khởi tạo Database và nạp dữ liệu mẫu 20 xe tại Mỹ Hào thành công!");
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Database] Lỗi khi khởi tạo database: {ex.Message}");
    }

    // Mã hoá CCCD, GPLX, hợp đồng còn lưu dạng chữ thường. Sai khoá thì dừng hẳn, không chạy tiếp với dữ liệu không đọc được
    try
    {
        await CarRental.Api.Infrastructure.Security.SensitiveData.EncryptExistingAsync(services.GetRequiredService<CarRentalDbContext>());
    }
    catch (InvalidOperationException ex)
    {
        Console.WriteLine($"[Bảo mật] {ex.Message}");
        throw;
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Bảo mật] Chưa mã hoá được dữ liệu cũ: {ex.Message}");
    }
}

// Global Exception Handler an toàn không lộ stack trace
app.UseExceptionHandler(errorApp =>
{
    errorApp.Run(async context =>
    {
        // Hai người cùng sửa một bản ghi (RowVersion lệch): báo 409 để người sau tải lại, không trả lỗi 500
        var error = context.Features.Get<Microsoft.AspNetCore.Diagnostics.IExceptionHandlerFeature>()?.Error;
        if (error is DbUpdateConcurrencyException)
        {
            context.Response.StatusCode = StatusCodes.Status409Conflict;
            context.Response.ContentType = "application/json";
            await context.Response.WriteAsJsonAsync(new
            {
                success = false,
                message = "Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại rồi thao tác lại."
            });
            return;
        }

        // Ràng buộc trong cơ sở dữ liệu từ chối: nói rõ lý do thay vì báo sự cố nội bộ
        if ((error as DbUpdateException)?.InnerException is Microsoft.Data.SqlClient.SqlException sql)
        {
            var refusal = sql.Number switch
            {
                51001 => sql.Message.Split('\n')[0].Trim(),
                2601 when sql.Message.Contains("UX_FinancialTransactions_OncePerRental") => "Khoản tiền này của đơn đã được ghi sổ trước đó. Vui lòng tải lại trang.",
                547 when sql.Message.Contains("CK_") => "Số liệu không hợp lệ (số tiền âm, thời gian trả trước thời gian nhận, hoặc tiền cọc hoàn và trừ vượt số đã nhận).",
                _ => null
            };
            if (refusal != null)
            {
                context.Response.StatusCode = StatusCodes.Status409Conflict;
                await context.Response.WriteAsJsonAsync(new { success = false, message = refusal });
                return;
            }
        }

        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        context.Response.ContentType = "application/json";
        await context.Response.WriteAsJsonAsync(new
        {
            success = false,
            message = "Đã xảy ra sự cố nội bộ trong quá trình xử lý yêu cầu. Vui lòng liên hệ quản trị viên cơ sở Mỹ Hào."
        });
    });
});

app.UseCors("AllowFrontend");

app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapControllers();

// Health check endpoint
app.MapGet("/api/health", () => Results.Ok(new
{
    status = "Healthy",
    timestamp = DateTime.UtcNow,
    facility = "Cơ sở Quản lý & Cho thuê ô tô Mỹ Hào, Hưng Yên (Mô phỏng đồ án)",
    version = "1.0.0"
}));

app.Run();
