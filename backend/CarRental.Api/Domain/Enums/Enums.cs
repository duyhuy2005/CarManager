namespace CarRental.Api.Domain.Enums;

public enum UserRole
{
    Admin = 1,
    Staff = 2,
    Customer = 3
}

public enum OwnershipType
{
    Company = 1,
    Partner = 2
}

/// <summary>
/// Trạng thái vật lý / vận hành thực tế của xe tại thời điểm hiện tại.
/// TÁCH BIỆT HOÀN TOÀN KHỎI LỊCH ĐẶT CHỖ TƯƠNG LAI.
/// </summary>
public enum VehiclePhysicalStatus
{
    Available = 1,       // Sẵn sàng khai thác tại bãi
    Rented = 2,          // Xe đang thực tế lưu hành trên đường phục vụ cuốc thuê
    InMaintenance = 3,   // Đang trong xưởng bảo dưỡng
    UnderRepair = 4,     // Đang sửa chữa do sự cố/hư hỏng
    Decommissioned = 5,  // Ngừng khai thác hoặc thanh lý
    WithOwner = 6        // Chủ xe tạm lấy xe về theo Phụ lục 05 (không phải bảo dưỡng)
}

/// <summary>
/// Trạng thái của đơn đặt thuê xe.
/// Quy tắc chiếm lịch: Confirmed, Deposited, InProgress chiếm giữ khoảng thời gian [Start, End).
/// </summary>
public enum RentalStatus
{
    PendingConfirmation = 1, // Khách gửi yêu cầu, chờ nhân viên duyệt (chưa chính thức giữ lịch độc quyền nếu chưa duyệt)
    Confirmed = 2,           // Nhân viên đã xác nhận - GIỮ LỊCH [Start, End)
    Deposited = 3,           // Đã đặt cọc tiền giữ xe - GIỮ LỊCH [Start, End)
    InProgress = 4,          // Đã bàn giao xe cho khách đang chạy - GIỮ LỊCH [Start, End)
    Completed = 5,           // Đã hoàn tất trả xe và đối trừ cọc - GIẢI PHÓNG LỊCH
    Cancelled = 6,           // Đơn bị hủy - GIẢI PHÓNG LỊCH
    Rejected = 7             // Nhân viên từ chối - GIẢI PHÓNG LỊCH
}

public enum DeliveryMethod
{
    SelfPickup = 1,  // Nhận xe trực tiếp tại cơ sở Mỹ Hào
    DoorDelivery = 2 // Giao xe tận nơi trong bán kính 20km
}

public enum ScheduleBlockType
{
    Maintenance = 1, // Bảo dưỡng định kỳ
    Repair = 2,      // Sửa chữa sự cố/tai nạn
    Inspection = 3,  // Đăng kiểm định kỳ
    Other = 4        // Lý do nội bộ khác
}

public enum ScheduleBlockStatus
{
    Scheduled = 1,   // Đã lên lịch trước
    InProgress = 2,  // Đang tiến hành thực tế
    Completed = 3,   // Đã hoàn thành
    Cancelled = 4    // Hủy bỏ
}

public enum HandoverType
{
    Delivery = 1,    // Bàn giao xe cho khách khi bắt đầu thuê
    Return = 2       // Nhận lại xe từ khách khi kết thúc thuê
}

public enum DamageSeverity
{
    Minor = 1,       // Xước nhẹ, vết lõm nhỏ
    Moderate = 2,    // Vỡ đèn, móp ba-đờ-sốc, rách lốp
    Severe = 3       // Hư hỏng nặng máy móc/khung sườn
}

public enum DamageStatus
{
    Reported = 1,             // Mới phát hiện và lập biên bản
    UnderRepair = 2,          // Đang sửa chữa tại garage
    Resolved = 3,             // Đã sửa xong
    CustomerCompensated = 4   // Đã hoàn tất đối trừ/thu tiền bồi thường
}

/// <summary>
/// Loại giao dịch tài chính.
/// QUY TẮC BẮT BUỘC: TIỀN CỌC LÀ KHOẢN PHẢI HOÀN/ĐỐI TRỪ, KHÔNG PHẢI DOANH THU.
/// </summary>
public enum TransactionType
{
    RentalPayment = 1,       // Tiền thuê xe cơ bản -> TÍNH VÀO DOANH THU
    DepositPayment = 2,      // Tiền đặt cọc -> KHOẢN PHẢI HOÀN/ĐỐI TRỪ (KHÔNG TÍNH DOANH THU)
    DepositRefund = 3,       // Hoàn cọc lại cho khách thủ công -> GIẢM NỢ PHẢI TRẢ (KHÔNG GIẢM DOANH THU)
    DepositDeduction = 4,    // Đối trừ tiền cọc sang bồi thường/phụ phí -> CHUYỂN PHẦN ĐỐI TRỪ THÀNH THU NHẬP KHÁC
    ExtraFeePayment = 5,     // Thu tiền phụ phí (rửa xe, quá giờ, thiếu xăng) -> TÍNH VÀO THU NHẬP PHỤ PHÍ
    DamageCompensation = 6   // Thu tiền bồi thường hư hỏng -> THU BỒI THƯỜNG
}

public enum PaymentMethod
{
    Cash = 1,                // Tiền mặt tại quầy/cơ sở Mỹ Hào
    BankTransferManual = 2   // Chuyển khoản ngân hàng xác nhận đối soát thủ công
}

public enum ContractStatus
{
    Draft = 1,       // Dự thảo
    Active = 2,      // Đang có hiệu lực
    Completed = 3,   // Thanh lý hợp đồng hoàn tất
    Terminated = 4   // Hủy bỏ hợp đồng trước hạn
}

public enum SettlementStatus
{
    Draft = 1,       // Dự thảo đối soát
    Confirmed = 2,   // Đã chốt số liệu đối soát với chủ xe
    Paid = 3,        // Đã chi trả thủ công cho đối tác/chủ xe
    Cancelled = 4    // Hủy bỏ kỳ đối soát
}

/// <summary>
/// Trạng thái hồ sơ đăng ký đối tác (10 bước chuẩn theo yêu cầu nghiệp vụ cơ sở Mỹ Hào)
/// </summary>
public enum PartnerRegistrationStatus
{
    Pending = 1,             // CHO_TIEP_NHAN: Chủ xe nộp hồ sơ, chờ Admin/Nhân viên cơ sở tiếp nhận
    Verifying = 2,           // DANG_XAC_MINH: Nhân viên đang liên hệ xác minh thông tin chủ xe & giấy tờ
    SupplementRequired = 3,  // YEU_CAU_BO_SUNG: Hồ sơ thiếu giấy tờ, yêu cầu chủ xe bổ sung
    PendingInspection = 4,   // CHO_KIEM_TRA_XE: Hẹn chủ xe mang xe đến cơ sở để kiểm tra thực tế
    Inspected = 5,           // DA_KIEM_TRA_XE: Đã hoàn tất biên bản kiểm tra xe thực tế
    PendingContract = 6,     // CHO_KY_HOP_DONG: Hai bên đã thống nhất tỷ lệ hoa hồng, chờ ký HĐ
    ContractSigned = 7,      // DA_KY_HOP_DONG: Hai bên đã ký hợp đồng hợp tác
    Approved = 8,            // DA_PHE_DUYET: Admin duyệt chính thức, tạo xe trong bảng Vehicles và kích hoạt khai thác
    Rejected = 9,            // TU_CHOI: Không đạt tiêu chuẩn hoặc hai bên không thống nhất
    Cancelled = 10           // HUY_HO_SO: Chủ xe rút hồ sơ hoặc hủy đăng ký
}

/// <summary>
/// Trạng thái hợp đồng hợp tác giữa Chủ xe và Cơ sở Mỹ Hào (8 trạng thái chuẩn quản trị chống tranh chấp)
/// </summary>
public enum PartnerContractStatus
{
    Draft = 1,               // NHAP: Admin đang soạn hợp đồng
    Active = 2,              // DANG_HIEU_LUC: Được phép khai thác nếu xe đủ điều kiện
    Suspended = 3,           // TAM_NGUNG: Tạm ngừng khai thác theo thỏa thuận hoặc căn cứ hợp lệ
    Expired = 4,             // HET_HAN: Hết thời hạn hợp đồng
    Terminated = 5,          // DA_CHAM_DUT: Đã chấm dứt và hoàn tất các thủ tục liên quan
    PendingConfirmation = 6, // CHO_XAC_NHAN: Đã gửi chủ xe kiểm tra nội dung
    PendingSignature = 7,    // CHO_KY: Hai bên đang thực hiện ký
    Signed = 8               // DA_KY: Đã hoàn thành ký kết, chờ đến ngày hiệu lực nếu có
}

/// <summary>
/// Kết luận kiểm tra xe thực tế
/// </summary>
public enum InspectionResult
{
    Passed = 1,           // Đạt tiêu chuẩn đưa vào khai thác
    Failed = 2,           // Không đạt yêu cầu an toàn/kỹ thuật
    ConditionalPass = 3   // Đạt có điều kiện (cần vệ sinh, bảo dưỡng nhẹ trước khi giao xe)
}

/// <summary>
/// Loại phụ lục hợp đồng hợp tác (5 phụ lục chuẩn bắt buộc + phụ lục sửa đổi)
/// </summary>
public enum ContractAppendixType
{
    VehicleHandover = 1,       // Phụ lục 01: Thông tin xe và biên bản bàn giao tiếp nhận
    PricingAndRevenueShare = 2,// Phụ lục 02: Bảng giá thuê và tỷ lệ phân chia doanh thu
    CostAndLiability = 3,      // Phụ lục 03: Quy định chi phí bảo dưỡng, tai nạn, phạt nguội và trách nhiệm
    SettlementProcess = 4,     // Phụ lục 04: Quy trình đối soát, thời hạn phản hồi và tài khoản nhận tiền
    ReturnAndRecovery = 5,     // Phụ lục 05: Biên bản bàn giao thu hồi / hoàn trả xe đối tác
    Amendment = 6              // Phụ lục 06+: Phụ lục sửa đổi điều khoản / tỷ lệ chia / giá thuê
}

/// <summary>
/// Loại khoản khấu trừ chi phí trong đối soát chủ xe (bắt buộc có căn cứ và chứng từ)
/// </summary>
public enum DeductionCategory
{
    PeriodicMaintenance = 1,   // Bảo dưỡng định kỳ theo thỏa thuận chủ xe chịu
    EmergencyRepair = 2,       // Sửa chữa khẩn cấp trong hạn mức / có xác nhận chủ xe
    PartReplacement = 3,       // Thay thế phụ tùng (có báo giá & hóa đơn)
    InsuranceDeductible = 4,   // Khoản miễn thường bảo hiểm thuộc trách nhiệm chủ xe
    TrafficFine = 5,           // Phạt vi phạm giao thông phát sinh ngoài thời gian cho khách thuê
    AdvancePayment = 6,        // Đã tạm ứng trước cho chủ xe
    PriorPeriodAdjustment = 7  // Bút toán điều chỉnh từ kỳ đối soát trước đã khóa
}

/// <summary>
/// Loại sự cố / tai nạn / vi phạm liên quan đến xe đối tác (Điều 7 & Trách nhiệm thông báo mục 10)
/// </summary>
public enum PartnerIncidentType
{
    TrafficAccident = 1,       // Tai nạn / va chạm giao thông
    MechanicalDamage = 2,      // Hư hỏng kỹ thuật / máy móc phát sinh
    TrafficViolation = 3,      // Vi phạm giao thông / Phạt nguội
    TheftOrLoss = 4,           // Mất cắp bộ phận hoặc phương tiện
    LegalOrInsuranceExpiry = 5 // Hết hạn đăng kiểm / bảo hiểm / thay đổi pháp lý
}

/// <summary>
/// Trạng thái xử lý khiếu nại / bất đồng đối soát hoặc hợp tác (Điều 9 & Điều 12)
/// </summary>
/// <summary>Mức lưu ý với khách thuê</summary>
public enum CustomerRiskLevel
{
    None = 0,     // Bình thường
    Warning = 1,  // Cảnh báo: nhân viên thấy ghi chú khi duyệt đơn, giao xe
    Blocked = 2   // Không nhận đơn mới
}

/// <summary>Trạng thái hoá đơn bán hàng</summary>
public enum SalesInvoiceStatus
{
    Issued = 1,
    Cancelled = 2
}

public enum PartnerDisputeStatus
{
    Open = 1,                  // Đang mở chờ tiếp nhận phản hồi
    UnderReview = 2,           // Đang đối chiếu hợp đồng, phụ lục, biên bản & chứng từ
    ResolvedAgreed = 3,        // Đã thống nhất biên bản giải quyết (tạo bút toán điều chỉnh nếu cần)
    Escalated = 4              // Chưa thống nhất - chuyển cơ chế giải quyết tranh chấp pháp lý
}



/// <summary>Loại khoản chi của cơ sở (bảng OperatingExpenses)</summary>
public enum ExpenseCategory
{
    Maintenance = 1,     // Bảo dưỡng định kỳ
    Repair = 2,          // Sửa chữa, thay phụ tùng
    Inspection = 3,      // Đăng kiểm, phí đường bộ
    Insurance = 4,       // Bảo hiểm
    PartnerPayout = 5,   // Chi trả chủ xe ký gửi theo bảng đối soát
    Cleaning = 6,        // Rửa xe, vệ sinh, khử mùi
    Other = 9            // Chi phí khác có chứng từ
}

/// <summary>Trạng thái giấy phép lái xe của khách (lưu số, API trả tên tiếng Anh; nhãn tiếng Việt do giao diện hiển thị)</summary>
public enum DrivingLicenseStatus
{
    None = 0,      // Chưa xác thực: chưa khai số hoặc chưa tải ảnh
    Pending = 1,   // Chờ cơ sở duyệt
    Verified = 2,  // Cơ sở đã đối chiếu và duyệt
    Rejected = 3   // Bị từ chối, khách phải khai lại
}
