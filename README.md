# CarRental Mỹ Hào

Hệ thống quản lý và cho thuê ô tô tự lái cho một cơ sở ở Mỹ Hào, Hưng Yên. Đồ án tốt nghiệp.

- **Trang khách hàng:** tìm xe trống theo giờ, đặt xe, đặt cọc chuyển khoản kèm ảnh biên lai, ký hợp đồng điện tử, theo dõi chuyến, gia hạn, quyết toán, hoá đơn và đánh giá xe.
- **Cổng quản trị và nhân viên:** bảng điều phối, duyệt đơn, giao nhận xe có ảnh bàn giao, quản lý xe và giấy tờ, bảo dưỡng, khách hàng, chủ xe ký gửi, sổ quỹ, lãi lỗ, khấu hao, nhật ký kiểm toán.
- **Ứng dụng điện thoại:** khách đặt và theo dõi chuyến; nhân viên duyệt đơn, giao nhận xe, chốt quỹ ngay tại bãi.
- **Quy tắc giữ xe:** đơn đã duyệt giữ xe 24 giờ chờ đặt cọc, quá hạn thì tự huỷ; giữa hai chuyến của một xe cách nhau ít nhất 2 giờ. Hai mốc này sửa được trong Cài đặt cơ sở.
- **Phụ phí:** hợp đồng lưu mức phí tại lúc ký, đổi bảng phí về sau không ảnh hưởng hợp đồng đã ký.

## Công nghệ

| Phần | Công nghệ |
|---|---|
| Backend | ASP.NET Core 8 Web API, Entity Framework Core 8, SQL Server, JWT, BCrypt |
| Frontend | React 19, TypeScript, Vite, Ant Design 6, Tailwind CSS |
| Mobile | Expo SDK 58, React Native 0.88, TypeScript |

## Cấu trúc thư mục

```
CarManager/
├── CarManager.slnx              Solution .NET
├── backend/CarRental.Api/
│   ├── Controllers/             API: xác thực, xe, đơn thuê, chủ xe, tài chính...
│   ├── Domain/Entities/         Thực thể và quy tắc nghiệp vụ
│   ├── Infrastructure/          DbContext, dữ liệu mẫu, mã hoá, lưu trữ tệp
│   ├── Services/                Thông báo, email, sao lưu, công việc chạy nền
│   └── Migrations/              Lịch sử thay đổi CSDL (EF Core)
├── frontend/src/
│   ├── components/customer/     Trang khách hàng
│   ├── components/portal/       Cổng quản trị và nhân viên
│   │   ├── admin/               Tab chỉ dành cho quản trị
│   │   ├── home/                Bảng điều phối
│   │   └── partners/            Chủ xe ký gửi
│   ├── components/shared/       Thành phần dùng chung hai phía
│   ├── api.ts                   Lớp gọi API
│   └── types.ts                 Kiểu dữ liệu dùng chung
├── mobile/src/                  Ứng dụng điện thoại, xem mobile/README.md
└── docs/                        Sơ đồ use case, ảnh mẫu bàn giao xe
```

## Cài đặt và chạy

### Yêu cầu

- .NET SDK 8
- Node.js 20 trở lên
- SQL Server Express, instance `.\SQLEXPRESS`, đăng nhập bằng tài khoản Windows

### 1. Backend

```powershell
cd backend\CarRental.Api
dotnet run
```

Lần chạy đầu tiên, ở môi trường Development, ứng dụng sẽ tự:

- tạo cơ sở dữ liệu `MyHaoCarRentalDb` và áp dụng toàn bộ migration;
- nạp dữ liệu mẫu (xe, tài khoản quản trị, nhân viên, khách);
- tạo khoá ký JWT và khoá mã hoá CCCD/GPLX trong thư mục `secrets/`.

API chạy ở `http://localhost:5050`. Chuỗi kết nối nằm trong `appsettings.json`. Có thể ghi đè bằng biến môi trường `ConnectionStrings__DefaultConnection`.

> **Giữ khoá cẩn thận.** Mất `secrets/sensitive-data.key` là mất toàn bộ số CCCD và GPLX đã mã hoá trong CSDL. Thư mục này đã nằm trong `.gitignore`.

### 2. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Mở `http://localhost:5173` để vào trang khách, `http://localhost:5173/quan-tri` để vào cổng quản trị.

Nếu backend chạy ở địa chỉ khác, chép `frontend/.env.example` thành `frontend/.env.local` và sửa `VITE_API_BASE_URL`.

### 3. Ứng dụng điện thoại

Xem [mobile/README.md](mobile/README.md).

### Tài khoản dùng thử

Các tài khoản mẫu (admin, staff1, staff2, customer1, customer2) được tạo trong `backend/CarRental.Api/Infrastructure/Data/DbInitializer.cs`. Đây chỉ là dữ liệu chạy thử trên máy, hãy đổi mật khẩu trước khi triển khai thật.

## Lệnh thường dùng

| Việc | Lệnh |
|---|---|
| Build frontend | `npm run build` (trong `frontend`) |
| Kiểm tra kiểu TypeScript | `npm run typecheck` |
| Lint frontend | `npm run lint` |
| Build backend | `dotnet build` |
| Tạo migration mới | `dotnet ef migrations add TenMigration` (trong `backend/CarRental.Api`) |

## Email

Mặc định `Email:Mode` là `Pickup`: email không gửi đi thật mà được ghi thành tệp `.eml` trong `mail-outbox/` để xem khi chạy thử. Khi triển khai, chuyển sang SMTP và điền `Email:Host`, `Email:User`, `Email:Password` qua biến môi trường.

## Dữ liệu không đưa lên kho mã

`secrets/` (khoá), `secure_storage/` (ảnh giấy tờ, biên lai của khách), `backups/` (bản sao lưu CSDL) và `mail-outbox/` đều được loại trừ trong `.gitignore`.
