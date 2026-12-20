using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using CarRental.Api.Domain.Enums;

namespace CarRental.Api.Domain.Entities;

/// <summary>
/// HỢP ĐỒNG HỢP TÁC KHAI THÁC XE Ô TÔ (12 Điều khoản chuẩn hóa & cơ chế bất biến sau khi ký)
/// </summary>
[Table("PartnerContracts")]
public class PartnerContract
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(50)]
    public string ContractCode { get; set; } = string.Empty; // Mã HĐ: HDHT-202611-001

    public int VersionNumber { get; set; } = 1; // Phiên bản hợp đồng (v1, v2...)

    public int? PreviousContractId { get; set; } // Liên kết phiên bản trước nếu lập bản thay thế

    [MaxLength(120)]
    public string ContractTitle { get; set; } = "HỢP ĐỒNG HỢP TÁC KHAI THÁC XE Ô TÔ";

    // === ĐIỀU 1: THÔNG TIN PHÁP LÝ ĐƠN VỊ KINH DOANH (BÊN A) & ĐẠI DIỆN ===
    [MaxLength(150)]
    public string BusinessEntityName { get; set; } = "Cơ sở Kinh doanh & Cho thuê Ô tô CarRental Mỹ Hào";

    [MaxLength(50)]
    public string BusinessRegistrationCode { get; set; } = "HKD-89F8001268";

    [MaxLength(255)]
    public string BusinessAddress { get; set; } = "Số 68 Đường Nguyễn Văn Linh, Phường Bần Yên Nhân, Thị xã Mỹ Hào, Tỉnh Hưng Yên";

    [MaxLength(200)]
    public string RepresentativeName { get; set; } = "Nguyễn Minh Quản Trị";

    [MaxLength(200)]
    public string RepresentativeTitle { get; set; } = "Chủ cơ sở / Đại diện theo ủy quyền hợp lệ";

    [MaxLength(200)]
    public string AuthorizationBasis { get; set; } = "Giấy chứng nhận đăng ký hộ kinh doanh số 89F8001268 do UBND TX. Mỹ Hào cấp";

    [MaxLength(150)]
    public string SigningLocation { get; set; } = "Văn phòng Cơ sở CarRental Mỹ Hào, Hưng Yên";

    [MaxLength(255)]
    public string? OwnerPowerOfAttorneyRef { get; set; } // Giấy ủy quyền nếu người ký không đứng tên cà-vẹt

    // === LIÊN KẾT CHỦ XE & PHƯƠNG TIỆN (ĐIỀU 2) ===
    [Required]
    public int PartnerId { get; set; }
    [ForeignKey(nameof(PartnerId))]
    public Partner? Partner { get; set; }

    public int? RegistrationId { get; set; }
    [ForeignKey(nameof(RegistrationId))]
    public PartnerRegistration? Registration { get; set; }

    public int? VehicleId { get; set; }
    [ForeignKey(nameof(VehicleId))]
    public Vehicle? Vehicle { get; set; }

    // === ĐIỀU 3: PHẠM VI QUYỀN KHAI THÁC & LƯU GIỮ XE ===
    [MaxLength(50)]
    public string CustodyMode { get; set; } = "FacilityCustody"; // FacilityCustody (Bàn giao giữ tại bãi cơ sở) | PerBookingHandover (Chủ xe giữ, giao theo đơn)

    [MaxLength(500)]
    public string ExploitationScope { get; set; } = "Cho thuê tự lái và có tài xế phục vụ gia đình/công tác trong phạm vi TX. Mỹ Hào, Hưng Yên và các tỉnh lân cận. Nghiêm cấm cầm cố, thế chấp, bán hoặc sử dụng sai mục đích.";

    public int OwnerSelfUseNoticeHours { get; set; } = 72; // Thời gian chủ xe phải báo trước khi muốn tạm dừng/lấy xe (giờ)

    // === ĐIỀU 4: BẢNG GIÁ THUÊ & NGUYÊN TẮC THAY ĐỔI GIÁ ===
    [Column(TypeName = "decimal(18,2)")]
    public decimal AgreedWeekdayRate { get; set; } = 800000m; // Giá ngày thường

    [Column(TypeName = "decimal(18,2)")]
    public decimal AgreedWeekendRate { get; set; } = 900000m; // Giá cuối tuần (Thứ 7, CN)

    [Column(TypeName = "decimal(18,2)")]
    public decimal AgreedHolidayRate { get; set; } = 1100000m; // Giá ngày lễ, Tết

    [Column(TypeName = "decimal(18,2)")]
    public decimal AgreedHourlyRate { get; set; } = 120000m; // Giá thuê theo giờ phát sinh

    [Column(TypeName = "decimal(5,2)")]
    public decimal MaxAdminDiscountPercent { get; set; } = 10.00m; // Mức giảm giá tối đa Admin được tự quyết để chốt đơn (%)

    [MaxLength(500)]
    public string PriceChangePolicy { get; set; } = "Admin được linh hoạt giảm tối đa trong hạn mức cho phép để chốt khách. Vượt hạn mức phải có xác nhận văn bản/tin nhắn của chủ xe. Đơn đã xác nhận không tự ý sửa giá để tính lại phần chủ xe.";

    // === ĐIỀU 5: TỶ LỆ PHÂN CHIA DOANH THU & CĂN CỨ TÍNH CHIA ===
    [Column(TypeName = "decimal(5,2)")]
    public decimal CommissionRate { get; set; } = 75.00m; // % Chủ xe hưởng trên doanh thu đủ điều kiện

    [Column(TypeName = "decimal(5,2)")]
    public decimal CompanyRate { get; set; } = 25.00m; // % Cơ sở hưởng

    [MaxLength(1000)]
    public string EligibleRevenueDefinition { get; set; } = "Doanh thu tính chia là tiền thuê xe thực tế thu được từ đơn hoàn thành (sau giảm giá hợp lệ). Tiền đặt cọc tuyệt đối không tính vào doanh thu. Phí giao nhận tận nơi, phí rửa xe thuộc cơ sở vận hành; tiền bồi thường hư hỏng dùng khắc phục xe.";

    [MaxLength(300)]
    public string CrossPeriodRule { get; set; } = "Ghi nhận vào kỳ đối soát tại thời điểm đơn thuê hoàn tất bàn giao trả xe và quyết toán (Completed).";

    // === ĐIỀU 6 & ĐIỀU 7: BẢO DƯỠNG, SỬA CHỮA, TAI NẠN & VI PHẠM GIAO THÔNG ===
    [MaxLength(1000)]
    public string MaintenanceLiabilityPolicy { get; set; } = "Bảo dưỡng định kỳ & hao mòn tự nhiên: Chủ xe chịu theo hóa đơn thực tế. Rửa xe, vệ sinh sau thuê: Cơ sở chịu. Hư hỏng sẵn có: Theo Phụ lục 01. Hư hỏng do khách thuê: Khách & bảo hiểm bồi thường. Lỗi vận hành cơ sở: Cơ sở chịu 100%.";

    // Phụ lục 03: bên chịu chi phí bảo dưỡng định kỳ. Owner = chủ xe chịu (được trừ khi đối soát, kèm hóa đơn); Facility = cơ sở chịu (chặn khấu trừ)
    [MaxLength(20)]
    public string PeriodicMaintenancePayer { get; set; } = "Owner";

    [Column(TypeName = "decimal(18,2)")]
    public decimal EmergencyRepairLimit { get; set; } = 1000000m; // Hạn mức sửa chữa khẩn cấp được thực hiện ngay kèm thông báo

    public int IncidentNotifyHours { get; set; } = 4; // Thời hạn thông báo sự cố/tai nạn tối đa (giờ)

    [MaxLength(1000)]
    public string AccidentAndViolationPolicy { get; set; } = "Khi xảy ra tai nạn/mất cắp, bên phát hiện thông báo trong vòng 04 giờ, giữ hiện trường, báo công an & bảo hiểm. Phạt nguội căn cứ thời điểm vi phạm trên hệ thống CSGT để truy thu đúng khách thuê hoặc bên điều khiển.";

    // === ĐIỀU 8 & ĐIỀU 9: QUY TRÌNH ĐỐI SOÁT, THANH TOÁN & KHIẾU NẠI ===
    [MaxLength(200)]
    public string PaymentCycle { get; set; } = "Ngày 05 hàng tháng";

    public int ReconciliationDayRangeStart { get; set; } = 1; // Ngày 01-03 tổng hợp
    public int StatementSendDay { get; set; } = 5;           // Ngày 04-05 gửi đối soát
    public int OwnerFeedbackBusinessDays { get; set; } = 5;  // 03-05 ngày làm việc phản hồi

    [MaxLength(1000)]
    public string DisputeAndComplaintPolicy { get; set; } = "Chủ xe có quyền kiểm tra bảng kê từng đơn thuê và chứng từ khấu trừ. Khoản không tranh chấp vẫn thanh toán đúng hạn; khoản đang đối chiếu được tạm treo cho đến khi có biên bản thống nhất. Không tước quyền khiếu nại nếu phát hiện sai sót/gian lận về sau.";

    // === ĐIỀU 10, 11, 12: THỜI HẠN, CHẤM DỨT, PHỤ LỤC & GIẢI QUYẾT TRANH CHẤP ===
    [Required]
    public DateTime StartDate { get; set; } // Ngày bắt đầu hiệu lực

    [Required]
    public DateTime EndDate { get; set; }   // Ngày hết hạn hợp đồng

    public int TerminationNoticeDays { get; set; } = 15; // Báo trước khi chấm dứt (ngày)

    [MaxLength(2000)]
    public string? TermsAndConditions { get; set; } // Tổng hợp các điều khoản bổ sung & cơ chế giải quyết tranh chấp Điều 12

    // === TRẠNG THÁI KÝ KẾT & HIỆU LỰC RIÊNG BIỆT (8 TRẠNG THÁI) ===
    [Required]
    public PartnerContractStatus Status { get; set; } = PartnerContractStatus.Draft;

    public bool IsImmutable { get; set; } = false; // Sau khi DA_KY / DANG_HIEU_LUC -> Khóa bất biến, muốn đổi tỷ lệ/giá phải lập Phụ lục

    public DateTime? SentToOwnerAt { get; set; } // Ngày gửi chủ xe kiểm tra (CHO_XAC_NHAN)

    [MaxLength(500)]
    public string? OwnerConfirmationEvidence { get; set; } // Bằng chứng chủ xe xác nhận đồng ý dự thảo / đã ký (Mã biên bản giấy / Ảnh chụp xác nhận / Ủy quyền)

    public DateTime? SignedDate { get; set; } // Ngày hoàn tất ký kết hai bên

    public int? CreatedByAdminId { get; set; }
    [ForeignKey(nameof(CreatedByAdminId))]
    public User? CreatedByAdmin { get; set; }

    public int? ApprovedByAdminId { get; set; }
    [ForeignKey(nameof(ApprovedByAdminId))]
    public User? ApprovedByAdmin { get; set; }

    [MaxLength(500)]
    public string? ContractDocumentUrl { get; set; } // File hợp đồng đã ký lưu bất biến ngoài wwwroot

    [MaxLength(500)]
    public string? DocumentHash { get; set; } // SHA-256 / dấu vết toàn vẹn bản hợp đồng đã ký

    [MaxLength(500)]
    public string? Notes { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }

    // Navigation properties
    public ICollection<PartnerContractAppendix> Appendices { get; set; } = new List<PartnerContractAppendix>();
}
