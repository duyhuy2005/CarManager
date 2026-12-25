# Migrations cơ sở dữ liệu

Schema do EF Core Migrations quản lý. Lúc khởi động, `DbInitializer.SeedAsync` chạy `MigrateAsync()` rồi mới nạp dữ liệu mẫu.

| Migration | Nội dung |
|---|---|
| `Baseline` | Toàn bộ bảng, cột, khoá chính, khoá ngoại và chỉ mục theo mô hình EF |
| `SchemaRules` | Phần nằm ngoài mô hình: CHECK, chỉ mục duy nhất có điều kiện, chỉ mục báo cáo, trigger (chống trùng lịch, luồng trạng thái đơn, nhật ký chỉ ghi thêm), khoá ngoại tới người thao tác |
| `SplitRentals` | Tách bảng Rentals (58 cột) thành Rentals và ba bảng 1-1 cùng khoá `Id`: `RentalCharges` (giao xe, dịch vụ thêm), `RentalSettlements` (cọc, phạt, hạn xác nhận, khiếu nại, hoàn cọc), `RentalPartnerShares` (chia doanh thu chủ xe). Chép dữ liệu trước khi bỏ cột; bỏ hai cột chưa dùng `DiscountAmount`, `PromoCode` |
| `CustomerAccountSecurity` | Bảng `UserTokens` (mã một lần cho quên mật khẩu và xác minh email, chỉ lưu SHA-256), cột `Users.SessionsRevokedAt` (đăng xuất mọi thiết bị), thông tin pháp lý và tài khoản nhận cọc của cơ sở trong `FacilityPolicies` kèm CHECK đủ cả ba phần hoặc trống cả ba. Bỏ bảng `UserPaymentCards` (thẻ nhập tay, không nối cổng thanh toán), cột `RewardPoints`, `CompletedTripsCount` (số chuyến tính từ đơn đã hoàn tất) và chỉ mục `IX_Users_PhoneNumber` trùng với `UX_Users_Phone` |
| `EncryptSensitiveIds` | Số CCCD, GPLX (`Users`, `Partners`, `PartnerRegistrations`) và `RentalContracts.SignedSnapshotJson` lưu mã hoá AES-256-GCM. Nới cột, thêm cột `*Lookup` (HMAC-SHA256) có chỉ mục duy nhất thay `UX_Users_CitizenId`, `UX_Users_DrivingLicenseNumber`. Phần mã hoá dữ liệu có sẵn chạy trong ứng dụng ngay sau migration (cần khoá). `Down` từ chối khi dữ liệu đã mã hoá: khi đó khôi phục bản sao lưu |
| `RemoveVehicleRating` | Bỏ `Vehicles.Rating` (mặc định 4.9, không từ đánh giá thật nào) và `Vehicles.TotalTrips` (không ai cập nhật). Số chuyến của xe tính từ đơn đã hoàn tất ở `GET /api/vehicles/{id}` |
| `LicenseStatusEnum` | `Users.DrivingLicenseStatus` đổi từ chuỗi tiếng Việt sang số (enum `DrivingLicenseStatus`: 0 None, 1 Pending, 2 Verified, 3 Rejected), chuyển dữ liệu có sẵn, CHECK mới `IN (0,1,2,3)`. API trả tên tiếng Anh; nhãn tiếng Việt nằm ở `frontend/src/licenceStatus.ts`. `Down` chuyển ngược lại chuỗi cũ |
| `StaffLoginLockout` | `Users.FailedLoginCount` (CHECK >= 0) và `Users.LockoutUntil`: sai mật khẩu 5 lần liền thì khoá đăng nhập 15 phút, ghi nhật ký `ACCOUNT_LOCKED`; đặt lại mật khẩu (qua email hoặc do quản trị) thì mở khoá. Không chuyển dữ liệu |
| `ShiftHandovers` | Bảng `ShiftHandovers` (phiếu bàn giao ca: người giao, người nhận, ghi chú, tình hình lúc giao, đã chốt quỹ chưa, trạng thái 1 chờ nhận, 2 đã nhận, 3 không nhận, 4 đã huỷ) và `ShiftHandoverItems` (đơn trong phiếu, trạng thái đơn lúc giao, việc dở, đã chuyển người phụ trách chưa). Mỗi nhân viên chỉ một phiếu chờ nhận (chỉ mục lọc `UX_ShiftHandovers_OnePendingPerStaff`); CHECK người giao khác người nhận. Người nhận bấm Nhận ca thì đơn mới đổi người phụ trách. Không chuyển dữ liệu |
| `AdminHardening` | `Users.MustChangePassword` (mật khẩu do quản trị cấp phải đổi trước khi làm việc). `UserTokens.Purpose` thêm 3 (mã đăng nhập quản trị). Chỉ mục duy nhất `UX_Partners_CitizenIdLookup`. CHECK trạng thái `PartnerRegistrations`, `RentalContracts`, `PartnerDisputeRecords`, `VehicleInspectionRecords.Result`; bảng đối soát đã chi phải có ngày chi và số chứng từ, đã huỷ phải có ngày huỷ. Trigger khoá sổ: `FinancialTransactions` và `OperatingExpenses` không xoá, không sửa, chỉ huỷ một lần; `PartnerSettlements` đã chốt khoá số tiền, đã chi hoặc đã huỷ khoá cả phiếu (trừ `CarryForwardAppliedInId`), chỉ xoá được dự thảo; chi tiết và khấu trừ của bảng đã chi khoá theo. Không chuyển dữ liệu |
| `RevertAdminHardening` | Gỡ phần khoá của `AdminHardening` theo yêu cầu: bỏ cột `Users.MustChangePassword`, bỏ mã đăng nhập quản trị (`UserTokens.Purpose` lại chỉ 1, 2), bỏ năm trigger khoá sổ tiền và đối soát. Giữ CHECK trạng thái, CHECK bảng đối soát đã chi, đã huỷ và chỉ mục `UX_Partners_CitizenIdLookup`. Đăng nhập lại chỉ cần tên và mật khẩu |
| `AdminImprovements` | Xe thêm `PurchasePrice`, `PurchaseDate`, `UsefulLifeMonths` (mặc định 96), `ResidualValue` để khấu hao đường thẳng xe cơ sở (`CK_Vehicles_Depreciation`). Users thêm `RiskLevel` (0 không, 1 cần lưu ý, 2 chặn đặt xe mới), `RiskNote`, `RiskFlaggedAt`, `RiskFlaggedByUserId` (`CK_Users_Risk`: đã đánh dấu phải có lý do từ 10 ký tự, người và thời điểm). Bảng mới `SalesInvoices`: số `HD-năm-000001` duy nhất, mỗi đơn chỉ một hoá đơn còn hiệu lực, tổng = trước thuế + thuế, thuế suất 0, 5, 8, 10. CHECK mới: `CK_Partners_Values` (tỷ lệ 0 đến 100, có tên, số điện thoại từ 9 ký tự), `CK_PartnerSettlementDetails_Amounts` (số tiền không âm, phần chủ xe không quá doanh thu), `CK_SecureDocuments_Values`, `CK_PartnerContractAppendices_Type` (1 đến 6). Số điện thoại chủ xe duy nhất (`UX_Partners_Phone`). Không chuyển dữ liệu |
| `CustomerImprovements` | Users thêm `RefundBankName`, `RefundAccountNumber` (mã hoá), `RefundAccountName` để hoàn cọc (`CK_Users_RefundAccount`: khai đủ ba trường hoặc để trống cả ba), `AcceptedTermsAt` (lúc tích đồng ý điều khoản khi đăng ký), `PhoneVerifiedAt`, `PhoneVerifiedById` (nhân viên xác nhận SĐT khi gặp khách). Rentals thêm `DepositProofPath` (ảnh biên lai chuyển cọc, bắt buộc trước khi báo đã chuyển). Bảng mới `VehicleReviews`: mỗi đơn hoàn tất một đánh giá (`IX_VehicleReviews_RentalId` duy nhất), 1 đến 5 sao, ẩn phải có người và lý do (`CK_VehicleReviews_Hidden`). Sửa `CK_Users_Risk`: `LEN(NULL)` cho kết quả UNKNOWN nên CHECK cũ để lọt ghi chú rỗng; nay thêm `IS NOT NULL`. Không chuyển dữ liệu |
| `BookingRulesAndMoneyGuards` | `RentalSettlements.DepositDueAt` (hạn đặt cọc của đơn đã duyệt, quá hạn tự huỷ). `FacilityPolicies` thêm `DepositHoldHours` (mặc định 24) và `TurnaroundHours` (khoảng nghỉ giữa hai chuyến, mặc định 2), `CK_FacilityPolicies_Booking`. `UX_FinancialTransactions_OncePerRental` thêm loại 5 (phạt vượt cọc). Khoá ngoại `ShiftHandoverItems.RentalId` trỏ về `Rentals` thay cho `RentalCharges`; EF sinh nhầm bảng cha vì `Rental` tách bảng, nên bảng mới có khoá ngoại tới đơn thuê thì kiểm tra lại dòng này trong migration. Khoảng nghỉ do ứng dụng kiểm tra, trigger chỉ chặn trùng giờ thật. Không chuyển dữ liệu |

## Đổi schema

1. Sửa entity hoặc `CarRentalDbContext`.
2. Dừng backend (file .exe bị khoá khi đang chạy), rồi tạo migration:

   ```
   dotnet ef migrations add TenThayDoi
   ```

3. Đọc lại file sinh ra trong thư mục này. Ràng buộc mà EF không biểu diễn được (CHECK, trigger, chỉ mục có `WHERE`) thì viết bằng `migrationBuilder.Sql(...)` trong cùng migration, kèm câu lệnh gỡ ở `Down`.
4. Khởi động backend: migration mới tự áp dụng. Kiểm tra mô hình và migration còn khớp:

   ```
   dotnet ef migrations has-pending-model-changes
   ```

Không sửa schema bằng tay hay bằng mã chạy lúc khởi động nữa, để CSDL mới và CSDL đang dùng luôn giống nhau.

## CSDL tạo trước khi có migration

CSDL tạo bằng bản cũ (EnsureCreated cùng các khối ALTER tự chạy) được nhận làm mốc một lần: `AdoptLegacyDatabaseAsync` đổi tên khoá và chỉ mục về tên EF, thêm chỉ mục còn thiếu, rồi ghi `Baseline` là đã áp dụng, tất cả trong một giao dịch. CSDL cũ hơn bản cuối dùng EnsureCreated (chưa có bảng `Notifications`) bị từ chối, để không nhận nhầm một schema thiếu.

## Đơn thuê nằm ở bốn bảng

Lớp `Rental` vẫn là một thực thể; `SplitToTable` trong `CarRentalDbContext` quyết định cột nào nằm ở bảng nào. Hai lưu ý khi viết truy vấn:

- Không so sánh cả thực thể với null trong truy vấn (`x.Rental != null`): EF 8 báo lỗi với thực thể tách bảng. So khoá ngoại thay thế (`x.RentalId != null`).
- `RowVersion` chỉ ở bảng `Rentals`. `SaveChanges` tự ghi lại một cột của `Rentals` khi chỉ cột ở bảng phụ đổi, để hai người sửa cùng một đơn vẫn bị phát hiện xung đột.
- `PartnerId` và `PartnerContractId` ở lại `Rentals` vì là khoá ngoại; trạng thái, ngày và xe ở lại vì hai trigger của `Rentals` dùng chúng.


## CCCD, GPLX lưu mã hoá

- Khoá chính 32 byte: biến môi trường `Security__SensitiveDataKey` (base64), không có thì file `secrets/sensitive-data.key` ở thư mục gốc dự án. Môi trường phát triển tự tạo file khi thiếu; môi trường thật không có khoá thì không khởi động.
- **Mất khoá là mất toàn bộ số CCCD, GPLX và nội dung hợp đồng đã ký.** Bản sao lưu tự động không chứa khoá (cố ý, để lộ file sao lưu không lộ số giấy tờ): giữ một bản khoá ở nơi khác, ví dụ USB hoặc trình quản lý mật khẩu.
- Khởi động với khoá không mở được dữ liệu đã mã hoá thì ứng dụng dừng ngay, không ghi thêm gì.
- Không so sánh các cột mã hoá trong truy vấn (`u.CitizenId == x` luôn sai vì mỗi lần mã hoá ra chuỗi khác). Dùng `u.CitizenIdLookup == SensitiveData.Lookup(x)`; `CarRentalDbContext` tự điền cột tra cứu khi lưu. Cũng không cắt chuỗi (`Substring`, `Length`) trong SQL: che số bằng `SensitiveData.Mask` sau khi đọc.

## Khoá ký phiên đăng nhập (JWT)

- Không còn nằm trong `appsettings.json` hay trong mã. Lấy từ biến môi trường `Jwt__Key` (ít nhất 32 ký tự), không có thì file `secrets/jwt.key` ở thư mục gốc dự án. Môi trường phát triển tự tạo file khi thiếu; môi trường thật không có khoá thì không khởi động.
- Đổi khoá thì mọi phiên đang mở hết hiệu lực, mọi người đăng nhập lại; không mất dữ liệu. Mất file thì chỉ cần tạo khoá mới.
- Phiên nhân viên, quản trị dài 12 giờ, khách 7 ngày. Cổng nhân viên, quản trị tự đăng xuất sau 30 phút không thao tác.
