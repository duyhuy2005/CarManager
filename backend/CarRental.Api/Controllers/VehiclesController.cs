using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CarRental.Api.Domain.Entities;
using CarRental.Api.Domain.Enums;
using CarRental.Api.Infrastructure.Data;
using CarRental.Api.Services;
using System.Security.Claims;
using System.Text.RegularExpressions;

namespace CarRental.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class VehiclesController : ControllerBase
{
    private readonly CarRentalDbContext _context;
    private readonly IScheduleConflictValidator _conflictValidator;

    private readonly ISecureStorageService _storage;

    public VehiclesController(CarRentalDbContext context, IScheduleConflictValidator conflictValidator, ISecureStorageService storage)
    {
        _storage = storage;
        _context = context;
        _conflictValidator = conflictValidator;
    }

    [HttpGet]
    public async Task<IActionResult> GetVehicles(
        [FromQuery] int? seats,
        [FromQuery] string? transmission,
        [FromQuery] string? fuelType,
        [FromQuery] decimal? maxDailyRate,
        [FromQuery] OwnershipType? ownership,
        [FromQuery] DateTime? startDate,
        [FromQuery] DateTime? endDate)
    {
        var query = _context.Vehicles
            .AsNoTracking()
            .Include(v => v.Partner)
            .Include(v => v.ActiveContract)
            .Where(v => v.IsActive);

        if (seats.HasValue && seats > 0)
        {
            query = query.Where(v => v.Seats == seats.Value);
        }

        if (!string.IsNullOrWhiteSpace(transmission))
        {
            query = query.Where(v => v.Transmission.Contains(transmission));
        }

        if (!string.IsNullOrWhiteSpace(fuelType))
        {
            query = query.Where(v => v.FuelType.Contains(fuelType));
        }

        if (maxDailyRate.HasValue && maxDailyRate > 0)
        {
            query = query.Where(v => v.DailyRate <= maxDailyRate.Value);
        }

        if (ownership.HasValue)
        {
            query = query.Where(v => v.OwnershipType == ownership.Value);
        }

        var list = await query.ToListAsync();
        var isInternalStaff = User.IsInRole("Admin") || User.IsInRole("Staff");
        var nowUtc = DateTime.UtcNow;

        // Quy tắc Bước 7 (Mục 2.7): Đối với khách thuê công khai, CHỈ hiển thị xe đối tác khi:
        // (1) Hợp đồng DANG_HIEU_LUC (Active) và trong thời hạn [StartDate, EndDate],
        // (2) Đã qua phê duyệt đủ giấy tờ hợp lệ & biên bản kiểm tra xe đạt,
        // (3) Trạng thái vật lý thực tế là SAN_SANG (Available).
        if (!isInternalStaff)
        {
            list = list.Where(v =>
                (v.OwnershipType == OwnershipType.Company && v.PhysicalStatus != VehiclePhysicalStatus.Decommissioned) ||
                (v.ActiveContract != null &&
                 v.ActiveContract.Status == PartnerContractStatus.Active &&
                 v.ActiveContract.StartDate <= nowUtc &&
                 v.ActiveContract.EndDate >= nowUtc &&
                 v.PhysicalStatus == VehiclePhysicalStatus.Available)
            ).ToList();
        }

        // Nếu khách hàng chọn khoảng thời gian [startDate, endDate), kiểm tra tính khả dụng thực tế
        if (startDate.HasValue && endDate.HasValue && startDate < endDate)
        {
            var availableList = new List<object>();
            foreach (var v in list)
            {
                var (isConflict, reason) = await _conflictValidator.CheckConflictAsync(v.Id, startDate.Value, endDate.Value);

                // Ràng buộc khai thác xe đối tác (Module 6)
                if (!isConflict && v.OwnershipType == OwnershipType.Partner)
                {
                    var now = DateTime.UtcNow;
                    var hasValidContract = v.ActiveContract != null &&
                                          v.ActiveContract.Status == PartnerContractStatus.Active &&
                                          v.ActiveContract.StartDate <= now &&
                                          v.ActiveContract.EndDate >= now &&
                                          v.PhysicalStatus == VehiclePhysicalStatus.Available;

                    if (!hasValidContract)
                    {
                        isConflict = true;
                        reason = "Xe đối tác chưa ở trạng thái SẴN SÀNG hoặc hợp đồng hợp tác đang tạm ngừng/hết hạn.";
                    }
                }
                availableList.Add(new
                {
                    v.Id,
                    v.LicensePlate,
                    v.Make,
                    v.Model,
                    v.Year,
                    v.Color,
                    v.Seats,
                    v.Transmission,
                    v.FuelType,
                    v.CurrentOdometerKm,
                    v.FuelLevelPercent,
                    v.DailyRate,
                    v.RequiredDeposit,
                    OwnershipType = v.OwnershipType.ToString(),
                    PartnerName = User.IsInRole("Admin") || User.IsInRole("Staff") ? v.Partner?.FullName : null,
                    PhysicalStatus = v.PhysicalStatus.ToString(),
                    v.ThumbnailUrl,
                    Photos = PhotosOf(v),
                    v.FeaturesJson,
                    v.Description,
                    IsAvailableForPeriod = !isConflict,
                    UnavailableReason = reason
                });
            }
            return Ok(new { success = true, total = availableList.Count, data = availableList });
        }

        var result = list.Select(v => new
        {
            v.Id,
            v.LicensePlate,
            v.Make,
            v.Model,
            v.Year,
            v.Color,
            v.Seats,
            v.Transmission,
            v.FuelType,
            v.CurrentOdometerKm,
            v.FuelLevelPercent,
            v.DailyRate,
            v.RequiredDeposit,
            OwnershipType = v.OwnershipType.ToString(),
            PartnerName = v.Partner?.FullName,
            PhysicalStatus = v.PhysicalStatus.ToString(),
            v.ThumbnailUrl,
            Photos = PhotosOf(v),
            v.FeaturesJson,
            v.Description
        });

        return Ok(new { success = true, total = list.Count, data = result });
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> GetVehicleById(int id)
    {
        var v = await _context.Vehicles
            .AsNoTracking()
            .Include(x => x.Partner)
            .FirstOrDefaultAsync(x => x.Id == id && x.IsActive);

        if (v == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy thông tin xe." });
        }

        // Số chuyến có thật: đơn đã hoàn tất của xe này
        var completedTrips = await _context.Rentals.CountAsync(r => r.VehicleId == v.Id && r.Status == RentalStatus.Completed);

        return Ok(new
        {
            success = true,
            data = new
            {
                CompletedTrips = completedTrips,
                v.Id,
                v.LicensePlate,
                v.Make,
                v.Model,
                v.Year,
                v.Color,
                v.Seats,
                v.Transmission,
                v.FuelType,
                v.CurrentOdometerKm,
                v.FuelLevelPercent,
                v.DailyRate,
                v.RequiredDeposit,
                OwnershipType = v.OwnershipType.ToString(),
                // Khách và người xem công khai không thấy chủ xe ký gửi là ai
                PartnerId = User.IsInRole("Admin") || User.IsInRole("Staff") ? v.PartnerId : null,
                PartnerName = User.IsInRole("Admin") || User.IsInRole("Staff") ? v.Partner?.FullName : null,
                PartnerPhone = User.IsInRole("Admin") || User.IsInRole("Staff") ? v.Partner?.PhoneNumber : null,
                PhysicalStatus = v.PhysicalStatus.ToString(),
                v.ThumbnailUrl,
                Photos = PhotosOf(v),
                v.FeaturesJson,
                v.Description
            }
        });
    }

    [HttpGet("{id}/availability")]
    public async Task<IActionResult> GetVehicleAvailability(
        int id,
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate)
    {
        var start = fromDate ?? DateTime.UtcNow.Date;
        var end = toDate ?? DateTime.UtcNow.Date.AddDays(30);

        if (start >= end || (end - start).TotalDays > 120)
        {
            return BadRequest(new { success = false, message = "Khoảng thời gian không hợp lệ (tối đa 120 ngày)." });
        }

        var vehicle = await _context.Vehicles.FindAsync(id);
        if (vehicle == null || (!vehicle.IsActive && !(User.IsInRole("Admin") || User.IsInRole("Staff"))))
        {
            return NotFound(new { success = false, message = "Không tìm thấy xe." });
        }

        var blockedIntervals = await _conflictValidator.GetVehicleUnavailableIntervalsAsync(id, start, end);

        return Ok(new
        {
            success = true,
            vehicleId = id,
            licensePlate = vehicle.LicensePlate,
            physicalStatus = vehicle.PhysicalStatus.ToString(),
            fromDate = start,
            toDate = end,
            blockedIntervals
        });
    }

    /// <summary>
    /// Bảng điều phối toàn bộ 20 xe tại Mỹ Hào: Lấy lịch trình đặt và bảo dưỡng theo khung thời gian.
    /// Phục vụ Bảng điều phối Dispatch / Timeline của Staff và Admin.
    /// </summary>
    [HttpGet("schedule-timeline")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetFleetScheduleTimeline([FromQuery] DateTime? fromDate, [FromQuery] DateTime? toDate)
    {
        var start = fromDate ?? DateTime.UtcNow.Date;
        var end = toDate ?? DateTime.UtcNow.Date.AddDays(14);

        var vehicles = await _context.Vehicles
            .AsNoTracking()
            .Include(v => v.Partner)
            .Where(v => v.IsActive)
            .OrderBy(v => v.OwnershipType)
            .ThenBy(v => v.Make)
            .ToListAsync();

        var activeRentalStatuses = new[]
        {
            RentalStatus.Confirmed,
            RentalStatus.Deposited,
            RentalStatus.InProgress
        };

        var rentals = await _context.Rentals
            .AsNoTracking()
            .Include(r => r.Customer)
            .Where(r => activeRentalStatuses.Contains(r.Status) && r.StartDate < end && r.EndDate > start)
            .Select(r => new
            {
                r.Id,
                r.BookingCode,
                r.VehicleId,
                CustomerName = r.Customer != null ? r.Customer.FullName : "",
                CustomerPhone = r.Customer != null ? r.Customer.PhoneNumber : "",
                r.StartDate,
                r.EndDate,
                Status = r.Status.ToString(),
                r.DeliveryAddress
            })
            .ToListAsync();

        var maintenanceBlocks = await _context.VehicleBlockedSchedules
            .AsNoTracking()
            .Where(b => b.Status == ScheduleBlockStatus.Scheduled || b.Status == ScheduleBlockStatus.InProgress)
            .Where(b => b.StartTime < end && b.EndTime > start)
            .Select(b => new
            {
                b.Id,
                b.VehicleId,
                b.StartTime,
                b.EndTime,
                BlockType = b.BlockType.ToString(),
                b.Reason,
                b.ServiceProvider,
                Status = b.Status.ToString()
            })
            .ToListAsync();

        var result = vehicles.Select(v => new
        {
            v.Id,
            v.LicensePlate,
            v.Make,
            v.Model,
            v.Year,
            v.Seats,
            v.Transmission,
            v.FuelType,
            v.DailyRate,
            v.RequiredDeposit,
            OwnershipType = v.OwnershipType.ToString(),
            PartnerName = v.Partner?.FullName,
            PhysicalStatus = v.PhysicalStatus.ToString(),
            v.ThumbnailUrl,
            v.CurrentOdometerKm,
            v.FuelLevelPercent,
            Rentals = rentals.Where(r => r.VehicleId == v.Id).ToList(),
            MaintenanceBlocks = maintenanceBlocks.Where(b => b.VehicleId == v.Id).ToList()
        });

        return Ok(new
        {
            success = true,
            fromDate = start,
            toDate = end,
            totalVehicles = vehicles.Count,
            data = result
        });
    }

    /// <summary>
    /// Thêm xe mới của cơ sở (chỉ Admin).
    /// </summary>
    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateVehicle([FromBody] CreateVehicleDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.LicensePlate) || string.IsNullOrWhiteSpace(dto.Make) || string.IsNullOrWhiteSpace(dto.Model))
        {
            return BadRequest(new { success = false, message = "Vui lòng nhập biển số, hãng và dòng xe." });
        }

        // Quy tắc chống lách quy trình: Không được tạo trực tiếp xe đối tác ở màn hình Đội xe khi chưa qua Kiểm tra xe & Ký hợp đồng hợp tác
        if (dto.OwnershipType == OwnershipType.Partner)
        {
            return BadRequest(new
            {
                success = false,
                message = "Quy tắc quản trị đối tác: Không được tạo trực tiếp xe đối tác. Xe đối tác bắt buộc phải qua quy trình Hồ sơ đăng ký -> Kiểm tra xe thực tế -> Ký Hợp đồng hợp tác -> Admin Phê duyệt."
            });
        }

        var normalizedPlate = NormalizePlate(dto.LicensePlate);
        if (normalizedPlate == null)
        {
            return BadRequest(new { success = false, message = "Biển số không đúng dạng, ví dụ 89A-123.45." });
        }

        var invalid = ValidateTexts(dto.Make, dto.Model, dto.Color, dto.Transmission, dto.FuelType, dto.Description, dto.Features)
            ?? ValidateNumbers(dto.Year, dto.Seats, dto.CurrentOdometerKm, dto.FuelLevelPercent, dto.DailyRate, dto.RequiredDeposit);
        if (invalid != null) return BadRequest(new { success = false, message = invalid });

        // So biển số theo phần chữ và số, bỏ qua dấu gạch, dấu chấm, khoảng trắng
        var plateKey = PlateKey(normalizedPlate);
        var exists = await _context.Vehicles.AnyAsync(v =>
            v.LicensePlate.Replace("-", "").Replace(".", "").Replace(" ", "").ToUpper() == plateKey);
        if (exists)
        {
            return BadRequest(new { success = false, message = $"Biển số xe {normalizedPlate} đã tồn tại trong hệ thống." });
        }

        var vehicle = new Vehicle
        {
            LicensePlate = normalizedPlate,
            Make = dto.Make.Trim(),
            Model = dto.Model.Trim(),
            Year = dto.Year!.Value,
            Color = dto.Color?.Trim() ?? "",
            Seats = dto.Seats!.Value,
            Transmission = dto.Transmission?.Trim() ?? "Tự động",
            FuelType = dto.FuelType?.Trim() ?? "Xăng",
            CurrentOdometerKm = dto.CurrentOdometerKm!.Value,
            FuelLevelPercent = dto.FuelLevelPercent!.Value,
            DailyRate = dto.DailyRate!.Value,
            RequiredDeposit = dto.RequiredDeposit!.Value,
            OwnershipType = dto.OwnershipType,
            PartnerId = dto.OwnershipType == OwnershipType.Partner ? dto.PartnerId : null,
            PhysicalStatus = VehiclePhysicalStatus.Available,
            ThumbnailUrl = "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80",
            Description = dto.Description?.Trim(),
            FeaturesJson = FeaturesToJson(dto.Features),
            IsActive = true
        };

        _context.Vehicles.Add(vehicle);
        await _context.SaveChangesAsync();
        Audit("CREATE_VEHICLE", vehicle.Id, null, new { vehicle.LicensePlate, vehicle.DailyRate, vehicle.RequiredDeposit, vehicle.CurrentOdometerKm });
        await _context.SaveChangesAsync();

        return Ok(new
        {
            success = true,
            message = $"Thêm mới thành công xe {vehicle.Make} {vehicle.Model} ({vehicle.LicensePlate}).",
            data = new { vehicle.Id, vehicle.LicensePlate }
        });
    }

    /// <summary>
    /// Cập nhật thông tin xe, giá thuê, cọc hoặc trạng thái vật lý (Admin & Staff).
    /// </summary>
    [HttpPut("{id}")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> UpdateVehicle(int id, [FromBody] UpdateVehicleDto dto)
    {
        var vehicle = await _context.Vehicles
            .Include(v => v.ActiveContract)
            .FirstOrDefaultAsync(v => v.Id == id);

        if (vehicle == null || !vehicle.IsActive)
        {
            return NotFound(new { success = false, message = "Không tìm thấy xe." });
        }

        var currentUserId = CurrentUserId();
        var isAdmin = User.IsInRole("Admin");
        var reason = dto.ChangeReason?.Trim();
        var priceChanged = dto.DailyRate.HasValue && dto.DailyRate != vehicle.DailyRate;
        var depositChanged = dto.RequiredDeposit.HasValue && dto.RequiredDeposit != vehicle.RequiredDeposit;
        var statusChanged = dto.PhysicalStatus.HasValue && dto.PhysicalStatus != vehicle.PhysicalStatus;
        var odometerLowered = dto.CurrentOdometerKm.HasValue && dto.CurrentOdometerKm < vehicle.CurrentOdometerKm;

        var invalid = ValidateNumbers(vehicle.Year, vehicle.Seats, dto.CurrentOdometerKm ?? vehicle.CurrentOdometerKm, dto.FuelLevelPercent ?? vehicle.FuelLevelPercent,
            dto.DailyRate ?? vehicle.DailyRate, dto.RequiredDeposit ?? vehicle.RequiredDeposit, checkMoney: priceChanged || depositChanged);
        if (invalid != null) return BadRequest(new { success = false, message = invalid });

        if ((priceChanged || depositChanged || odometerLowered) && !isAdmin)
        {
            return StatusCode(403, new { success = false, message = "Chỉ quản trị viên được đổi giá thuê, tiền cọc hoặc giảm số km của xe." });
        }
        if ((priceChanged || depositChanged || statusChanged || odometerLowered) && (reason == null || reason.Length < 5))
        {
            return BadRequest(new { success = false, message = "Nhập lý do thay đổi (ít nhất 5 ký tự) để lưu nhật ký." });
        }
        if (statusChanged)
        {
            var blocked = await StatusChangeBlockedAsync(vehicle, dto.PhysicalStatus!.Value, isAdmin);
            if (blocked != null) return BadRequest(new { success = false, message = blocked });
        }

        var infoError = await ApplyInfoAsync(vehicle, dto, isAdmin, reason);
        if (infoError != null) return BadRequest(new { success = false, message = infoError });

        // Quy tắc Điều 4 & Mục 6: Kiểm soát sửa giá thuê xe đối tác
        if (dto.DailyRate.HasValue && dto.DailyRate > 0 && dto.DailyRate.Value != vehicle.DailyRate)
        {
            if (vehicle.OwnershipType == OwnershipType.Partner)
            {
                if (!isAdmin)
                {
                    return Forbid();
                }

                var contract = vehicle.ActiveContract;
                if (contract != null && contract.IsImmutable)
                {
                    var minAllowedRate = contract.AgreedWeekdayRate * (1m - (contract.MaxAdminDiscountPercent / 100m));
                    if (dto.DailyRate.Value < minAllowedRate || dto.DailyRate.Value > contract.AgreedHolidayRate)
                    {
                        return BadRequest(new
                        {
                            success = false,
                            message = $"Ngăn chặn tự ý đổi giá: Giá mới ({dto.DailyRate.Value:N0}đ) vượt ngoài biên độ Phụ lục 02 đã ký ({minAllowedRate:N0}đ – {contract.AgreedHolidayRate:N0}đ, giảm tối đa {contract.MaxAdminDiscountPercent}%). Bắt buộc phải lập Phụ lục hợp đồng mới có xác nhận của chủ xe!"
                        });
                    }
                }

                if (string.IsNullOrWhiteSpace(dto.ChangeReason))
                {
                    return BadRequest(new
                    {
                        success = false,
                        message = "Khi điều chỉnh giá niêm yết của xe đối tác trong biên độ cho phép, bắt buộc phải nhập Lý do điều chỉnh để lưu Nhật ký kiểm toán (Audit Log). Lưu ý: Các đơn thuê đã xác nhận trước đó giữ nguyên giá cũ."
                    });
                }
            }

            var oldRate = vehicle.DailyRate;
            vehicle.DailyRate = dto.DailyRate.Value;

            _context.AuditLogs.Add(new AuditLog
            {
                UserId = currentUserId,
                Action = "UPDATE_VEHICLE_DAILY_RATE",
                EntityName = "Vehicle",
                EntityId = vehicle.Id,
                OldValues = System.Text.Json.JsonSerializer.Serialize(new { vehicle.LicensePlate, DailyRate = oldRate }),
                NewValues = System.Text.Json.JsonSerializer.Serialize(new { vehicle.LicensePlate, DailyRate = vehicle.DailyRate, Reason = dto.ChangeReason ?? "Điều chỉnh vận hành" }),
                Timestamp = DateTime.UtcNow
            });
        }

        if (depositChanged)
        {
            Audit("UPDATE_VEHICLE_DEPOSIT", vehicle.Id, new { vehicle.LicensePlate, vehicle.RequiredDeposit }, new { dto.RequiredDeposit, Reason = reason });
            vehicle.RequiredDeposit = dto.RequiredDeposit!.Value;
        }

        if (statusChanged)
        {
            Audit("UPDATE_VEHICLE_STATUS", vehicle.Id, new { vehicle.LicensePlate, Status = vehicle.PhysicalStatus.ToString() }, new { Status = dto.PhysicalStatus!.Value.ToString(), Reason = reason });
            vehicle.PhysicalStatus = dto.PhysicalStatus.Value;
        }

        if (dto.CurrentOdometerKm.HasValue && dto.CurrentOdometerKm != vehicle.CurrentOdometerKm)
        {
            Audit("UPDATE_VEHICLE_ODOMETER", vehicle.Id, new { vehicle.LicensePlate, vehicle.CurrentOdometerKm }, new { dto.CurrentOdometerKm, Reason = reason });
            vehicle.CurrentOdometerKm = dto.CurrentOdometerKm.Value;
        }

        if (dto.FuelLevelPercent.HasValue && dto.FuelLevelPercent != vehicle.FuelLevelPercent)
        {
            Audit("UPDATE_VEHICLE_FUEL", vehicle.Id, new { vehicle.LicensePlate, vehicle.FuelLevelPercent }, new { dto.FuelLevelPercent, Reason = reason });
        }
        if (dto.FuelLevelPercent.HasValue)
        {
            vehicle.FuelLevelPercent = dto.FuelLevelPercent.Value;
        }

        vehicle.UpdatedAt = DateTime.UtcNow;
        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new { success = false, message = "Xe vừa được người khác cập nhật. Tải lại trang rồi thử lại." });
        }

        return Ok(new
        {
            success = true,
            message = $"Đã cập nhật thông tin xe {vehicle.Make} {vehicle.Model} ({vehicle.LicensePlate}).",
            data = new
            {
                vehicle.Id,
                vehicle.LicensePlate,
                vehicle.DailyRate,
                vehicle.RequiredDeposit,
                PhysicalStatus = vehicle.PhysicalStatus.ToString()
            }
        });
    }

    /// <summary>Tên hiển thị của người đánh giá: tên gọi và chữ cái đầu của họ, không lộ họ tên đầy đủ</summary>
    private static string ReviewerName(string? fullName)
    {
        var parts = (fullName ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length == 0) return "Khách thuê";
        return parts.Length == 1 ? parts[0] : $"{parts[^1]} {parts[0][0]}.";
    }

    /// <summary>Đánh giá công khai của một xe (chỉ đánh giá chưa bị ẩn)</summary>
    [HttpGet("{id}/reviews")]
    [AllowAnonymous]
    public async Task<IActionResult> GetReviews(int id)
    {
        var isAdmin = User.IsInRole("Admin");
        var q = _context.VehicleReviews.AsNoTracking().Where(r => r.VehicleId == id && (isAdmin || r.HiddenAt == null));
        var visible = _context.VehicleReviews.AsNoTracking().Where(r => r.VehicleId == id && r.HiddenAt == null);
        var count = await visible.CountAsync();
        var avg = count == 0 ? 0 : await visible.AverageAsync(r => (double)r.Rating);
        var rows = await q.OrderByDescending(r => r.CreatedAt).Take(50)
            .Select(r => new { r.Id, r.Rating, r.Comment, r.CreatedAt, Name = r.Customer != null ? r.Customer.FullName : null, Hidden = r.HiddenAt != null, r.HiddenReason })
            .ToListAsync();
        return Ok(new
        {
            success = true,
            count,
            average = Math.Round(avg, 1),
            data = rows.Select(r => new { r.Id, r.Rating, r.Comment, r.CreatedAt, Reviewer = ReviewerName(r.Name), r.Hidden, HiddenReason = isAdmin ? r.HiddenReason : null })
        });
    }

    /// <summary>Quản trị ẩn một đánh giá vi phạm (không xoá)</summary>
    [HttpPost("reviews/{reviewId}/hide")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> HideReview(int reviewId, [FromBody] HideReviewDto dto)
    {
        var reason = dto.Reason?.Trim() ?? "";
        if (reason.Length < 5 || reason.Length > 200) return BadRequest(new { success = false, message = "Ghi lý do ẩn từ 5 đến 200 ký tự." });
        var review = await _context.VehicleReviews.FindAsync(reviewId);
        if (review == null) return NotFound(new { success = false, message = "Không tìm thấy đánh giá." });
        if (review.HiddenAt != null) return BadRequest(new { success = false, message = "Đánh giá đã bị ẩn." });
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var actorId);
        review.HiddenAt = DateTime.UtcNow;
        review.HiddenById = actorId;
        review.HiddenReason = reason;
        _context.AuditLogs.Add(new AuditLog { UserId = actorId, Action = "HIDE_REVIEW", EntityName = "VehicleReview", EntityId = reviewId, NewValues = System.Text.Json.JsonSerializer.Serialize(new { reason, review.Rating, review.Comment }), Timestamp = DateTime.UtcNow });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã ẩn đánh giá." });
    }

    /// <summary>Ảnh xe đã tải lên. Công khai vì trang khách cần hiển thị.</summary>
    [HttpGet("photos/{name}")]
    [AllowAnonymous]
    public async Task<IActionResult> GetPhoto(string name)
    {
        if (!Regex.IsMatch(name, "^[0-9a-f]{32}\\.(jpg|png|webp)$")) return NotFound();
        var (stream, contentType, _) = await _storage.GetFileStreamAsync($"{PhotoFolder}/{name}");
        if (stream == null) return NotFound();
        Response.Headers.CacheControl = "public, max-age=31536000, immutable";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(stream, contentType);
    }

    /// <summary>
    /// Lưu bộ ảnh của xe. Photos là JSON theo thứ tự cuối cùng; url của ảnh đang có giữ nguyên, ảnh mới ghi "new:0", "new:1" theo thứ tự tệp. Ảnh đầu là ảnh bìa.
    /// </summary>
    [HttpPut("{id:int}/photos")]
    [Authorize(Roles = "Admin,Staff")]
    [RequestSizeLimit(62_000_000)]
    public async Task<IActionResult> SavePhotos(int id, [FromForm] SaveVehiclePhotosRequest request)
    {
        var vehicle = await _context.Vehicles.FirstOrDefaultAsync(v => v.Id == id && v.IsActive);
        if (vehicle == null) return NotFound(new { success = false, message = "Không tìm thấy xe." });

        var current = PhotosOf(vehicle);
        var files = request.Files ?? new List<IFormFile>();
        List<VehiclePhoto> items;
        try { items = System.Text.Json.JsonSerializer.Deserialize<List<VehiclePhoto>>(request.Photos ?? "[]", WebJson) ?? new(); }
        catch (System.Text.Json.JsonException) { return BadRequest(new { success = false, message = "Danh sách ảnh không hợp lệ." }); }
        if (items.Any(p => p == null || string.IsNullOrWhiteSpace(p.Url) || !PhotoGroups.Contains(p.Group))) return BadRequest(new { success = false, message = "Chọn nhóm cho từng ảnh." });
        if (items.Any(p => p.Note?.Trim().Length > 120)) return BadRequest(new { success = false, message = "Ghi chú mỗi ảnh tối đa 120 ký tự." });
        if (items.Count > 0 && items[0].Group == "damage") return BadRequest(new { success = false, message = "Không dùng ảnh vết trầy xước làm ảnh bìa." });
        var order = items.Select(p => p.Url).ToList();
        if (order.Count == 0) return BadRequest(new { success = false, message = "Xe cần ít nhất một ảnh." });
        if (order.Count > MaxPhotos) return BadRequest(new { success = false, message = $"Mỗi xe tối đa {MaxPhotos} ảnh." });
        var expectedNew = Enumerable.Range(0, files.Count).Select(i => $"new:{i}").ToHashSet();
        if (order.Distinct().Count() != order.Count || order.Any(o => current.All(c => c.Url != o) && !expectedNew.Contains(o)) || expectedNew.Any(n => !order.Contains(n)))
            return BadRequest(new { success = false, message = "Danh sách ảnh đã thay đổi. Tải lại trang rồi thử lại." });

        // Kiểm tra hết các tệp trước khi ghi tệp nào xuống đĩa
        var contents = new List<(byte[] Bytes, string Ext)>();
        foreach (var file in files)
        {
            if (file.Length is 0 or > 3_000_000) return BadRequest(new { success = false, message = "Mỗi ảnh phải có dung lượng dưới 3 MB." });
            using var ms = new MemoryStream();
            await file.CopyToAsync(ms);
            var bytes = ms.ToArray();
            var ext = ImageExtension(bytes);
            if (ext == null) return BadRequest(new { success = false, message = "Ảnh xe phải là JPG, PNG hoặc WebP." });
            contents.Add((bytes, ext));
        }

        var saved = new List<string>();
        try
        {
            foreach (var (bytes, ext) in contents)
            {
                using var input = new MemoryStream(bytes);
                var (_, storedName, _) = await _storage.SaveFileAsync(input, "photo" + ext, PhotoFolder);
                saved.Add(PhotoUrlPrefix + storedName);
            }
            var now = DateTime.UtcNow;
            var photos = items.Select(p =>
            {
                var note = string.IsNullOrWhiteSpace(p.Note) ? null : p.Note.Trim();
                var angles = p.Angles?.Where(PhotoAngles.Contains).Distinct().ToArray();
                return p.Url.StartsWith("new:")
                    ? new VehiclePhoto(saved[int.Parse(p.Url[4..])], p.Group, note, now, angles)
                    : new VehiclePhoto(p.Url, p.Group, note, current.First(c => c.Url == p.Url).AddedAt, angles);
            }).ToList();
            var removedUrls = current.Select(c => c.Url).Except(order).ToList();
            vehicle.ThumbnailUrl = photos[0].Url;
            vehicle.ImageUrlsJson = System.Text.Json.JsonSerializer.Serialize(photos, WebJson);
            vehicle.UpdatedAt = now;
            Audit("UPDATE_VEHICLE_PHOTOS", vehicle.Id, new { vehicle.LicensePlate, current.Count }, new { photos.Count, Added = saved.Count, Removed = removedUrls.Count });
            await _context.SaveChangesAsync();
            foreach (var removed in removedUrls) DeletePhotoFile(removed);
            return Ok(new { success = true, message = "Đã lưu ảnh xe.", data = photos });
        }
        catch (Exception ex)
        {
            foreach (var url in saved) DeletePhotoFile(url);
            if (ex is DbUpdateConcurrencyException) return Conflict(new { success = false, message = "Xe vừa được người khác cập nhật. Tải lại trang rồi thử lại." });
            throw;
        }
    }

    /// <summary>Danh sách lịch bảo dưỡng, sửa chữa: việc đang mở và các việc đã đóng gần đây; kèm lần bảo dưỡng gần nhất của từng xe.</summary>
    [HttpGet("maintenance")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetMaintenance()
    {
        var rows = await _context.VehicleBlockedSchedules.AsNoTracking()
            .OrderBy(b => b.Status == ScheduleBlockStatus.Scheduled || b.Status == ScheduleBlockStatus.InProgress ? 0 : 1)
            .ThenByDescending(b => b.StartTime)
            .Take(200)
            .Select(b => new
            {
                b.Id,
                b.VehicleId,
                VehicleName = b.Vehicle!.Make + " " + b.Vehicle.Model,
                b.Vehicle.LicensePlate,
                BlockType = b.BlockType.ToString(),
                b.StartTime,
                b.EndTime,
                b.Reason,
                b.Description,
                b.ServiceProvider,
                b.EstimatedCost,
                b.ActualCost,
                b.OdometerAtService,
                Status = b.Status.ToString(),
                b.CompletedAt
            })
            .ToListAsync();

        var lastServices = await _context.VehicleBlockedSchedules.AsNoTracking()
            .Where(b => b.Status == ScheduleBlockStatus.Completed && b.BlockType == ScheduleBlockType.Maintenance && b.OdometerAtService != null)
            .GroupBy(b => b.VehicleId)
            .Select(g => new { VehicleId = g.Key, OdometerKm = g.Max(b => b.OdometerAtService), CompletedAt = g.Max(b => b.CompletedAt) })
            .ToListAsync();

        return Ok(new { success = true, data = rows, lastServices });
    }

    /// <summary>
    /// Lên lịch bảo dưỡng, sửa chữa hoặc đăng kiểm. Giờ bắt đầu đã tới thì xe vào xưởng ngay.
    /// </summary>
    [HttpPost("{id}/maintenance")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> ScheduleMaintenance(int id, [FromBody] VehicleMaintenanceDto dto)
    {
        var now = DateTime.UtcNow;
        if (dto.StartTime == null || dto.EndTime == null)
        {
            return BadRequest(new { success = false, message = "Chọn giờ bắt đầu và giờ dự kiến xong." });
        }
        var start = dto.StartTime.Value;
        var end = dto.EndTime.Value;
        if (start >= end) return BadRequest(new { success = false, message = "Giờ dự kiến xong phải sau giờ bắt đầu." });
        if (end <= now) return BadRequest(new { success = false, message = "Giờ dự kiến xong đã qua." });
        if (start < now.AddDays(-1)) return BadRequest(new { success = false, message = "Giờ bắt đầu không được lùi quá 1 ngày." });
        if ((end - start).TotalDays > 90) return BadRequest(new { success = false, message = "Một lịch bảo dưỡng tối đa 90 ngày." });
        if (string.IsNullOrWhiteSpace(dto.Reason)) return BadRequest(new { success = false, message = "Nhập nội dung bảo dưỡng." });
        if (dto.EstimatedCost is < 0 or > 1_000_000_000) return BadRequest(new { success = false, message = "Chi phí ước tính không hợp lệ." });
        if (!Enum.IsDefined(dto.BlockType)) return BadRequest(new { success = false, message = "Loại công việc không hợp lệ." });

        return await WithVehicleLockAsync(id, async vehicle =>
        {
            if (vehicle.PhysicalStatus == VehiclePhysicalStatus.Decommissioned)
            {
                return BadRequest(new { success = false, message = "Xe đã ngừng khai thác." });
            }
            var (hasConflict, conflictReason) = await _conflictValidator.CheckConflictAsync(id, start, end, forRental: false);
            if (hasConflict)
            {
                return BadRequest(new { success = false, message = $"Không thể đặt lịch bảo dưỡng do trùng lịch xe: {conflictReason}" });
            }

            var block = new VehicleBlockedSchedule
            {
                VehicleId = id,
                BlockType = dto.BlockType,
                StartTime = start,
                EndTime = end,
                Reason = dto.Reason.Trim(),
                Description = dto.Description,
                ServiceProvider = dto.ServiceProvider?.Trim(),
                EstimatedCost = dto.EstimatedCost,
                Status = ScheduleBlockStatus.Scheduled,
                CreatedByUserId = CurrentUserId(),
                CreatedAt = now
            };
            if (start <= now)
            {
                var blocked = await EnterWorkshopAsync(vehicle, block);
                if (blocked != null) return BadRequest(new { success = false, message = blocked });
            }
            _context.VehicleBlockedSchedules.Add(block);
            Audit("SCHEDULE_MAINTENANCE", id, null, new { vehicle.LicensePlate, block.Reason, block.StartTime, block.EndTime, Status = block.Status.ToString() });
            await _context.SaveChangesAsync();

            return Ok(new
            {
                success = true,
                message = $"Đã lên lịch cho xe {vehicle.Make} {vehicle.Model} từ {start.AddHours(7):HH:mm dd/MM/yyyy} đến {end.AddHours(7):HH:mm dd/MM/yyyy}.",
                data = new { block.Id }
            });
        });
    }

    /// <summary>Xe bắt đầu vào xưởng theo lịch đã đặt.</summary>
    [HttpPost("maintenance/{blockId}/start")]
    [Authorize(Roles = "Admin,Staff")]
    public Task<IActionResult> StartMaintenance(int blockId) => WithBlockAsync(blockId, async (vehicle, block) =>
    {
        var now = DateTime.UtcNow;
        if (block.Status != ScheduleBlockStatus.Scheduled) return BadRequest(new { success = false, message = "Chỉ bắt đầu được lịch đang chờ." });
        if (block.EndTime <= now) return BadRequest(new { success = false, message = "Lịch này đã qua giờ dự kiến xong. Huỷ lịch cũ và lập lịch mới." });
        if (block.StartTime > now)
        {
            // Vào xưởng sớm hơn lịch: khoảng thêm ra không được đè lên đơn thuê
            var (conflict, why) = await _conflictValidator.CheckConflictAsync(vehicle.Id, now, block.EndTime, forRental: false, excludeBlockId: block.Id);
            if (conflict) return BadRequest(new { success = false, message = why });
            block.StartTime = now;
        }
        var blocked = await EnterWorkshopAsync(vehicle, block);
        if (blocked != null) return BadRequest(new { success = false, message = blocked });
        Audit("START_MAINTENANCE", vehicle.Id, null, new { vehicle.LicensePlate, BlockId = block.Id, block.Reason });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Xe {vehicle.LicensePlate} đã vào xưởng." });
    });

    /// <summary>Hoàn thành: ghi chi phí thật và số km, trả xe về trạng thái sẵn sàng và mở lại lịch.</summary>
    [HttpPost("maintenance/{blockId}/complete")]
    [Authorize(Roles = "Admin,Staff")]
    public Task<IActionResult> CompleteMaintenance(int blockId, [FromBody] CompleteMaintenanceDto dto) => WithBlockAsync(blockId, async (vehicle, block) =>
    {
        var now = DateTime.UtcNow;
        if (block.Status != ScheduleBlockStatus.InProgress) return BadRequest(new { success = false, message = "Chỉ hoàn thành được việc đang làm." });
        if (dto.ActualCost is null or < 0 or > 1_000_000_000) return BadRequest(new { success = false, message = "Nhập chi phí thực tế (0 nếu không mất phí)." });
        var policy = await FacilityPolicy.LoadAsync(_context);
        if (dto.ActualCost > policy.MaintenanceStaffLimit && !User.IsInRole("Admin"))
            return StatusCode(403, new { success = false, message = $"Chi phí {dto.ActualCost:N0} đ vượt hạn mức nhân viên tự chốt ({policy.MaintenanceStaffLimit:N0} đ). Nhờ quản trị viên hoàn thành việc này." });
        if ((dto.Note?.Length ?? 0) > 1000) return BadRequest(new { success = false, message = "Ghi chú tối đa 1.000 ký tự." });
        var invoiceRef = dto.InvoiceRef?.Trim();
        if (dto.ActualCost > 0 && (invoiceRef == null || invoiceRef.Length < 3 || invoiceRef.Length > 100))
            return BadRequest(new { success = false, message = "Có chi phí thì phải nhập số hoá đơn hoặc phiếu chi của gara (3 đến 100 ký tự)." });
        if (dto.OdometerKm is null || dto.OdometerKm < vehicle.CurrentOdometerKm || dto.OdometerKm > vehicle.CurrentOdometerKm + 5000)
        {
            return BadRequest(new { success = false, message = $"Số km phải từ {vehicle.CurrentOdometerKm:N0} đến {vehicle.CurrentOdometerKm + 5000:N0}. Nếu số km của xe đang sai, quản trị viên sửa ở mục Đội xe trước." });
        }

        block.Status = ScheduleBlockStatus.Completed;
        block.CompletedAt = now;
        block.ActualCost = dto.ActualCost.Value;
        block.OdometerAtService = dto.OdometerKm;
        block.EndTime = now > block.StartTime ? now : block.StartTime.AddMinutes(1);
        if (!string.IsNullOrWhiteSpace(dto.Note)) block.Description = dto.Note.Trim();
        vehicle.CurrentOdometerKm = dto.OdometerKm.Value;
        vehicle.PhysicalStatus = VehiclePhysicalStatus.Available;
        vehicle.UpdatedAt = now;
        if (block.ActualCost > 0)
        {
            // Chi phí thật đi vào sổ chi của cơ sở, để báo cáo lãi lỗ trừ được
            var category = block.BlockType switch
            {
                ScheduleBlockType.Repair => ExpenseCategory.Repair,
                ScheduleBlockType.Inspection => ExpenseCategory.Inspection,
                ScheduleBlockType.Maintenance => ExpenseCategory.Maintenance,
                _ => ExpenseCategory.Other
            };
            await ExpenseLedger.AddAsync(_context, category, block.ActualCost, dto.PaidByCash == true ? PaymentMethod.Cash : PaymentMethod.BankTransferManual,
                invoiceRef!, $"{block.Reason} - xe {vehicle.LicensePlate}", CurrentUserId()!.Value, now, vehicleId: vehicle.Id, blockId: block.Id);
        }
        Audit("COMPLETE_MAINTENANCE", vehicle.Id, null, new { vehicle.LicensePlate, BlockId = block.Id, block.Reason, block.ActualCost, block.OdometerAtService, InvoiceRef = invoiceRef });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = $"Đã hoàn thành. Xe {vehicle.LicensePlate} sẵn sàng cho thuê." });
    });

    /// <summary>Huỷ lịch bảo dưỡng (kèm lý do). Nếu xe đang trong xưởng thì trả về trạng thái sẵn sàng.</summary>
    [HttpPost("maintenance/{blockId}/cancel")]
    [Authorize(Roles = "Admin,Staff")]
    public Task<IActionResult> CancelMaintenance(int blockId, [FromBody] CancelMaintenanceDto dto) => WithBlockAsync(blockId, async (vehicle, block) =>
    {
        if (block.Status is not (ScheduleBlockStatus.Scheduled or ScheduleBlockStatus.InProgress)) return BadRequest(new { success = false, message = "Lịch này đã đóng." });
        var reason = dto.Reason?.Trim();
        if (reason == null || reason.Length < 5 || reason.Length > 500) return BadRequest(new { success = false, message = "Nhập lý do huỷ (5 đến 500 ký tự)." });
        if (!User.IsInRole("Admin") && block.CreatedByUserId != null
            && await _context.Users.AnyAsync(u => u.Id == block.CreatedByUserId && u.Role == UserRole.Admin))
            return StatusCode(403, new { success = false, message = "Lịch này do quản trị viên tạo, nhân viên không huỷ được." });

        if (block.Status == ScheduleBlockStatus.InProgress)
        {
            vehicle.PhysicalStatus = VehiclePhysicalStatus.Available;
            vehicle.UpdatedAt = DateTime.UtcNow;
        }
        block.Status = ScheduleBlockStatus.Cancelled;
        Audit("CANCEL_MAINTENANCE", vehicle.Id, null, new { vehicle.LicensePlate, BlockId = block.Id, block.Reason, CancelReason = reason });
        await _context.SaveChangesAsync();
        return Ok(new { success = true, message = "Đã huỷ lịch." });
    });

    /// <summary>
    /// Chặn xóa cứng hồ sơ phương tiện đã có lịch sử hợp tác hoặc đơn thuê (Điều 10).
    /// </summary>
    [HttpDelete("{id}")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> DeleteVehicleBlocked(int id)
    {
        var hasHistory = await _context.Rentals.AnyAsync(r => r.VehicleId == id)
                         || await _context.PartnerContracts.AnyAsync(c => c.VehicleId == id);
        if (hasHistory)
        {
            return BadRequest(new
            {
                success = false,
                message = "Chặn xóa hồ sơ xe (Điều 10): Phương tiện đã gắn hợp đồng hợp tác hoặc có lịch sử khai thác đơn thuê. Không được xóa hồ sơ xe; chỉ được chuyển trạng thái ngừng khai thác (Decommissioned) để bảo toàn lịch sử!"
            });
        }

        return BadRequest(new
        {
            success = false,
            message = "Hệ thống áp dụng cơ chế lưu trữ kiểm toán bất biến: Vui lòng chuyển trạng thái vật lý sang Ngừng khai thác thay vì xóa bản ghi."
        });
    }

    private int? CurrentUserId() => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) && id > 0 ? id : null;

    private void Audit(string action, int vehicleId, object? before, object after) => _context.AuditLogs.Add(new AuditLog
    {
        UserId = CurrentUserId(),
        Action = action,
        EntityName = "Vehicle",
        EntityId = vehicleId,
        OldValues = before == null ? null : System.Text.Json.JsonSerializer.Serialize(before),
        NewValues = System.Text.Json.JsonSerializer.Serialize(after),
        Timestamp = DateTime.UtcNow
    });

    private const int MaxPhotos = 20;
    private static readonly string[] PhotoGroups = { "exterior", "interior", "trunk", "damage" };
    private static readonly string[] PhotoAngles = { "front", "rear", "left", "right", "dashboard" };
    private static readonly System.Text.Json.JsonSerializerOptions WebJson = new(System.Text.Json.JsonSerializerDefaults.Web) { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    internal const string PhotoFolder = "vehicle-photos";
    internal const string PhotoUrlPrefix = "/api/vehicles/photos/";
    private static readonly System.Text.Json.JsonSerializerOptions PlainJson = new() { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    /// <summary>Mọi ảnh của xe, ảnh bìa đứng đầu.</summary>
    internal static List<VehiclePhoto> PhotosOf(Vehicle v)
    {
        var photos = new List<VehiclePhoto>();
        if (!string.IsNullOrWhiteSpace(v.ImageUrlsJson))
        {
            try
            {
                using var json = System.Text.Json.JsonDocument.Parse(v.ImageUrlsJson);
                foreach (var item in json.RootElement.EnumerateArray())
                {
                    // Xe ký gửi tạo từ hồ sơ đăng ký chỉ lưu đường dẫn
                    var photo = item.ValueKind == System.Text.Json.JsonValueKind.String
                        ? new VehiclePhoto(item.GetString()!, "exterior", null, null)
                        : System.Text.Json.JsonSerializer.Deserialize<VehiclePhoto>(item, WebJson);
                    if (!string.IsNullOrWhiteSpace(photo?.Url)) photos.Add(photo);
                }
            }
            catch (Exception ex) when (ex is System.Text.Json.JsonException or InvalidOperationException) { photos.Clear(); /* dữ liệu cũ sai dạng: chỉ dùng ảnh bìa */ }
        }
        if (!string.IsNullOrWhiteSpace(v.ThumbnailUrl) && photos.All(p => p.Url != v.ThumbnailUrl))
            photos.Insert(0, new VehiclePhoto(v.ThumbnailUrl, "exterior", null, null));
        return photos.DistinctBy(p => p.Url).OrderByDescending(p => p.Url == v.ThumbnailUrl).ToList();
    }

    private void DeletePhotoFile(string url)
    {
        if (!url.StartsWith(PhotoUrlPrefix)) return;
        try { _storage.DeleteFile($"{PhotoFolder}/{url[PhotoUrlPrefix.Length..]}"); }
        catch (IOException) { /* tệp đang được đọc: để lại, không làm hỏng thao tác lưu */ }
    }

    internal static string? ImageExtension(byte[] b)
    {
        if (b.Length > 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF) return ".jpg";
        if (b.Length > 4 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47) return ".png";
        if (b.Length > 12 && b.AsSpan(0, 4).SequenceEqual("RIFF"u8) && b.AsSpan(8, 4).SequenceEqual("WEBP"u8)) return ".webp";
        return null;
    }

    private static string? FeaturesToJson(List<string>? features)
    {
        var list = features?.Select(f => f.Trim()).Where(f => f.Length > 0).Distinct().ToList();
        return list is { Count: > 0 } ? System.Text.Json.JsonSerializer.Serialize(list, PlainJson) : null;
    }

    private static string? ValidateTexts(string? make, string? model, string? color, string? transmission, string? fuelType, string? description, List<string>? features)
    {
        if (string.IsNullOrWhiteSpace(make) || make.Trim().Length > 50 || string.IsNullOrWhiteSpace(model) || model.Trim().Length > 50) return "Nhập hãng và dòng xe, mỗi mục tối đa 50 ký tự.";
        if (color?.Trim().Length > 30) return "Màu xe tối đa 30 ký tự.";
        if (string.IsNullOrWhiteSpace(transmission) || transmission.Trim().Length > 30) return "Nhập hộp số, tối đa 30 ký tự.";
        if (string.IsNullOrWhiteSpace(fuelType) || fuelType.Trim().Length > 30) return "Chọn loại nhiên liệu.";
        if (description?.Trim().Length > 1000) return "Mô tả tối đa 1.000 ký tự.";
        if (features != null && (features.Count > 12 || features.Any(f => f == null || f.Trim().Length > 60))) return "Tối đa 12 tiện nghi, mỗi mục tối đa 60 ký tự.";
        return null;
    }

    /// <summary>Áp các thay đổi về thông tin xe; trả về lý do nếu không hợp lệ.</summary>
    private async Task<string?> ApplyInfoAsync(Vehicle vehicle, UpdateVehicleDto dto, bool isAdmin, string? reason)
    {
        object Snapshot() => new { vehicle.LicensePlate, vehicle.Make, vehicle.Model, vehicle.Year, vehicle.Color, vehicle.Seats, vehicle.Transmission, vehicle.FuelType, vehicle.Description, vehicle.FeaturesJson };
        var before = Snapshot();

        var plate = vehicle.LicensePlate;
        if (dto.LicensePlate != null && dto.LicensePlate.Trim() != vehicle.LicensePlate)
        {
            var normalized = NormalizePlate(dto.LicensePlate);
            if (normalized == null) return "Biển số không đúng dạng, ví dụ 89A-123.45.";
            plate = normalized;
        }
        var make = dto.Make?.Trim() ?? vehicle.Make;
        var model = dto.Model?.Trim() ?? vehicle.Model;
        var year = dto.Year ?? vehicle.Year;
        var color = dto.Color?.Trim() ?? vehicle.Color;
        var seats = dto.Seats ?? vehicle.Seats;
        var transmission = dto.Transmission?.Trim() ?? vehicle.Transmission;
        var fuelType = dto.FuelType?.Trim() ?? vehicle.FuelType;

        if ((plate, make, model, year, color, seats, transmission, fuelType) !=
            (vehicle.LicensePlate, vehicle.Make, vehicle.Model, vehicle.Year, vehicle.Color, vehicle.Seats, vehicle.Transmission, vehicle.FuelType))
        {
            if (!isAdmin) return "Chỉ quản trị viên được sửa thông tin nhận dạng của xe.";
            if (vehicle.OwnershipType == OwnershipType.Partner) return "Thông tin nhận dạng của xe ký gửi theo hợp đồng đã ký với chủ xe, không sửa tại đây.";
            var invalid = ValidateTexts(make, model, color, transmission, fuelType, null, null)
                ?? ValidateNumbers(year, seats, vehicle.CurrentOdometerKm, vehicle.FuelLevelPercent, null, null, checkMoney: false);
            if (invalid != null) return invalid;
        }
        if (plate != vehicle.LicensePlate)
        {
            if (reason == null || reason.Length < 5) return "Nhập lý do đổi biển số (ít nhất 5 ký tự).";
            var key = PlateKey(plate);
            if (await _context.Vehicles.AnyAsync(v => v.Id != vehicle.Id && v.LicensePlate.Replace("-", "").Replace(".", "").Replace(" ", "").ToUpper() == key))
                return $"Biển số {plate} đã thuộc về xe khác.";
            if (await _context.Rentals.AnyAsync(r => r.VehicleId == vehicle.Id && (r.Status == RentalStatus.Confirmed || r.Status == RentalStatus.Deposited || r.Status == RentalStatus.InProgress)))
                return "Xe đang có đơn đã duyệt hoặc đang thuê theo biển số hiện tại. Đổi biển số sau khi các đơn này kết thúc.";
        }
        var textError = ValidateTexts("x", "x", null, "x", "x", dto.Description, dto.Features);
        if (textError != null) return textError;

        vehicle.LicensePlate = plate;
        vehicle.Make = make;
        vehicle.Model = model;
        vehicle.Year = year;
        vehicle.Color = color;
        vehicle.Seats = seats;
        vehicle.Transmission = transmission;
        vehicle.FuelType = fuelType;
        if (dto.Description != null) vehicle.Description = dto.Description.Trim() is { Length: > 0 } text ? text : null;
        if (dto.Features != null) vehicle.FeaturesJson = FeaturesToJson(dto.Features);

        var after = Snapshot();
        if (!after.Equals(before)) Audit("UPDATE_VEHICLE_INFO", vehicle.Id, before, new { Values = after, Reason = reason });
        return null;
    }

    private static string PlateKey(string plate) => Regex.Replace(plate.ToUpperInvariant(), "[^A-Z0-9]", "");

    /// <summary>Đưa biển số về dạng 89A-123.45; trả null nếu không phải biển số ô tô hợp lệ.</summary>
    internal static string? NormalizePlate(string raw)
    {
        var m = Regex.Match(PlateKey(raw), "^([0-9]{2}[A-Z]{1,2})([0-9]{4,5})$");
        if (!m.Success) return null;
        var serial = m.Groups[2].Value;
        return $"{m.Groups[1].Value}-{(serial.Length == 5 ? serial[..3] + "." + serial[3..] : serial)}";
    }

    private static string? ValidateNumbers(int? year, int? seats, int? km, int? fuel, decimal? rate, decimal? deposit, bool checkMoney = true)
    {
        if (year == null || year < 1990 || year > DateTime.UtcNow.Year + 1) return $"Năm sản xuất phải từ 1990 đến {DateTime.UtcNow.Year + 1}.";
        if (seats is null or < 2 or > 50) return "Số chỗ phải từ 2 đến 50.";
        if (km is null or < 0 or > 2_000_000) return "Nhập số km hợp lệ (từ 0 đến 2.000.000).";
        if (fuel is null or < 0 or > 100) return "Mức nhiên liệu phải từ 0 đến 100%.";
        if (checkMoney && rate is null or < 100_000 or > 50_000_000) return "Giá thuê phải từ 100.000 đ đến 50.000.000 đ mỗi ngày.";
        if (checkMoney && deposit is null or < 500_000 or > 500_000_000) return "Tiền cọc phải từ 500.000 đ đến 500.000.000 đ.";
        return null;
    }

    /// <summary>Trả về lý do nếu không được đổi tay sang trạng thái này; null nếu được phép.</summary>
    private async Task<string?> StatusChangeBlockedAsync(Vehicle vehicle, VehiclePhysicalStatus target, bool isAdmin)
    {
        if (target is not (VehiclePhysicalStatus.Available or VehiclePhysicalStatus.UnderRepair or VehiclePhysicalStatus.Decommissioned))
            return "Trạng thái này do hệ thống đặt theo biên bản giao xe, lịch bảo dưỡng hoặc biên bản với chủ xe, không đổi tay được.";
        if (await _context.Rentals.AnyAsync(r => r.VehicleId == vehicle.Id && r.Status == RentalStatus.InProgress))
            return "Khách đang giữ xe. Nhận lại xe ở mục Giao nhận xe trước khi đổi trạng thái.";
        if (await _context.VehicleBlockedSchedules.AnyAsync(b => b.VehicleId == vehicle.Id && b.Status == ScheduleBlockStatus.InProgress))
            return "Xe đang có việc bảo dưỡng chưa đóng. Hoàn thành hoặc huỷ việc đó ở mục Bảo trì.";
        if (vehicle.PhysicalStatus == VehiclePhysicalStatus.WithOwner)
            return "Chủ xe đang giữ xe. Lập biên bản nhận lại xe ở mục Hợp đồng hợp tác.";
        if ((target == VehiclePhysicalStatus.Decommissioned || vehicle.PhysicalStatus == VehiclePhysicalStatus.Decommissioned) && !isAdmin)
            return "Chỉ quản trị viên được ngừng khai thác hoặc đưa xe khai thác trở lại.";
        if (target == VehiclePhysicalStatus.UnderRepair)
        {
            // Khách đã được duyệt hoặc đã cọc mà xe vào xưởng thì đến hẹn không giao được: xử lý đơn trước
            var booked = await _context.Rentals.Where(r => r.VehicleId == vehicle.Id
                    && (r.Status == RentalStatus.Confirmed || r.Status == RentalStatus.Deposited)
                    && r.EndDate > DateTime.UtcNow)
                .OrderBy(r => r.StartDate).Select(r => r.BookingCode).ToListAsync();
            if (booked.Count > 0)
                return $"Xe còn đơn đã duyệt hoặc đã cọc ({string.Join(", ", booked.Take(3))}). Đổi xe hoặc huỷ đơn với khách trước, hoặc tạo lịch sửa chữa ngoài giờ thuê ở mục Bảo trì.";
        }
        if (target == VehiclePhysicalStatus.Decommissioned)
        {
            var pending = await _context.Rentals.CountAsync(r => r.VehicleId == vehicle.Id
                && (r.Status == RentalStatus.PendingConfirmation || r.Status == RentalStatus.Confirmed || r.Status == RentalStatus.Deposited));
            if (pending > 0) return $"Xe còn {pending} đơn chưa thực hiện. Xử lý các đơn này trước khi ngừng khai thác.";
        }
        if (vehicle.OwnershipType == OwnershipType.Partner && vehicle.PhysicalStatus == VehiclePhysicalStatus.Decommissioned
            && vehicle.ActiveContract?.Status != PartnerContractStatus.Active)
            return "Hợp đồng với chủ xe không còn hiệu lực nên chưa khai thác lại được.";
        return null;
    }

    /// <summary>Chuyển xe vào xưởng cho một lịch; trả về lý do nếu xe không có ở bãi.</summary>
    private async Task<string?> EnterWorkshopAsync(Vehicle vehicle, VehicleBlockedSchedule block)
    {
        if (vehicle.PhysicalStatus is not (VehiclePhysicalStatus.Available or VehiclePhysicalStatus.UnderRepair)
            || await _context.Rentals.AnyAsync(r => r.VehicleId == vehicle.Id && r.Status == RentalStatus.InProgress)
            || await _context.VehicleBlockedSchedules.AnyAsync(b => b.VehicleId == vehicle.Id && b.Status == ScheduleBlockStatus.InProgress))
            return "Xe không sẵn ở bãi (khách hoặc chủ xe đang giữ, đang trong xưởng, hoặc đã ngừng khai thác).";
        block.Status = ScheduleBlockStatus.InProgress;
        vehicle.PhysicalStatus = block.BlockType == ScheduleBlockType.Repair ? VehiclePhysicalStatus.UnderRepair : VehiclePhysicalStatus.InMaintenance;
        vehicle.UpdatedAt = DateTime.UtcNow;
        return null;
    }

    private async Task<IActionResult> WithBlockAsync(int blockId, Func<Vehicle, VehicleBlockedSchedule, Task<IActionResult>> work)
    {
        var vehicleId = await _context.VehicleBlockedSchedules.Where(b => b.Id == blockId).Select(b => (int?)b.VehicleId).FirstOrDefaultAsync();
        if (vehicleId == null) return NotFound(new { success = false, message = "Không tìm thấy lịch bảo dưỡng." });
        return await WithVehicleLockAsync(vehicleId.Value, async vehicle =>
            await work(vehicle, await _context.VehicleBlockedSchedules.FirstAsync(b => b.Id == blockId)));
    }

    /// <summary>Chạy trong giao dịch, giữ cùng khoá với lúc đặt và duyệt đơn để hai bên không ghi đè lịch của nhau.</summary>
    private async Task<IActionResult> WithVehicleLockAsync(int vehicleId, Func<Vehicle, Task<IActionResult>> work)
    {
        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync<IActionResult>(async () =>
        {
            _context.ChangeTracker.Clear();
            using var tx = await _context.Database.BeginTransactionAsync();
            await _context.Database.ExecuteSqlRawAsync(
                "DECLARE @r int; EXEC @r = sp_getapplock @Resource = {0}, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000; IF @r < 0 THROW 51000, N'Xe đang được người khác thao tác, thử lại sau ít giây.', 1;",
                $"vehicle-schedule-{vehicleId}");
            var vehicle = await _context.Vehicles.FirstOrDefaultAsync(v => v.Id == vehicleId && v.IsActive);
            if (vehicle == null) return NotFound(new { success = false, message = "Không tìm thấy xe." });
            var result = await work(vehicle);
            if (result is OkObjectResult) await tx.CommitAsync();
            return result;
        });
    }
}

public class CreateVehicleDto
{
    public string LicensePlate { get; set; } = string.Empty;
    public string Make { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public int? Year { get; set; }
    public string? Color { get; set; }
    public int? Seats { get; set; }
    public string? Transmission { get; set; } = "Tự động";
    public string? FuelType { get; set; } = "Xăng";
    public int? CurrentOdometerKm { get; set; }
    public int? FuelLevelPercent { get; set; }
    public decimal? DailyRate { get; set; }
    public decimal? RequiredDeposit { get; set; }
    public OwnershipType OwnershipType { get; set; } = OwnershipType.Company;
    public int? PartnerId { get; set; }
    public string? Description { get; set; }
    public List<string>? Features { get; set; }
}

/// <param name="Group">exterior, interior, trunk hoặc damage</param>
/// <param name="Angles">Góc giao nhận mà ảnh này làm mẫu được: front, rear, left, right, dashboard</param>
public record VehiclePhoto(string Url, string Group, string? Note, DateTime? AddedAt, string[]? Angles = null);

public class SaveVehiclePhotosRequest
{
    public string? Photos { get; set; }
    public List<IFormFile>? Files { get; set; }
}

public class UpdateVehicleDto
{
    public decimal? DailyRate { get; set; }
    public decimal? RequiredDeposit { get; set; }
    public VehiclePhysicalStatus? PhysicalStatus { get; set; }
    public int? CurrentOdometerKm { get; set; }
    public int? FuelLevelPercent { get; set; }
    public string? LicensePlate { get; set; }
    public string? Make { get; set; }
    public string? Model { get; set; }
    public int? Year { get; set; }
    public string? Color { get; set; }
    public int? Seats { get; set; }
    public string? Transmission { get; set; }
    public string? FuelType { get; set; }
    public string? Description { get; set; }
    public List<string>? Features { get; set; }
    public string? ChangeReason { get; set; }
}

public class VehicleMaintenanceDto
{
    public DateTime? StartTime { get; set; }
    public DateTime? EndTime { get; set; }
    public ScheduleBlockType BlockType { get; set; } = ScheduleBlockType.Maintenance;
    public string? Reason { get; set; }
    public string? ServiceProvider { get; set; }
    public decimal EstimatedCost { get; set; }
    public string? Description { get; set; }
}

public class CompleteMaintenanceDto
{
    public decimal? ActualCost { get; set; }
    public string? InvoiceRef { get; set; }
    public bool? PaidByCash { get; set; }
    public int? OdometerKm { get; set; }
    public string? Note { get; set; }
}

public class CancelMaintenanceDto
{
    public string? Reason { get; set; }
}

public class HideReviewDto
{
    public string? Reason { get; set; }
}
