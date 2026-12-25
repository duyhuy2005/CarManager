# CarRental Mỹ Hào trên điện thoại

Ứng dụng Android và iOS, dùng chung backend và cơ sở dữ liệu với trang web. Một ứng dụng cho cả hai phía, đăng nhập bằng tài khoản nào thì vào khu của tài khoản đó.

| Người dùng | Làm được trên điện thoại |
|---|---|
| Khách | Tìm xe trống theo giờ, đặt xe, gửi GPLX, ký hợp đồng, chuyển cọc bằng mã VietQR kèm ảnh biên lai, xác nhận nhận xe, xin gia hạn, đồng ý hoặc khiếu nại quyết toán, xem hoá đơn, đánh giá |
| Nhân viên | Việc cần làm trong ngày, duyệt đơn và GPLX, ghi nhận tiền, lập biên bản giao và nhận xe có ảnh, gia hạn, theo dõi xe quá hạn, lịch xe, bảo dưỡng, giao ca, chốt quỹ |
| Quản trị viên | Như nhân viên, thêm xác nhận chốt quỹ và quyết định xử lý xe quá hạn |

Lãi lỗ, khấu hao, chủ xe ký gửi, nhân sự, nhật ký kiểm toán và cài đặt cơ sở vẫn làm trên trang web.

## Công nghệ

Expo SDK 58, React Native 0.88, React 19, TypeScript, Expo Router, TanStack Query, Axios.

## Chạy thử

Cần Node.js bản được Expo SDK 58 hỗ trợ và điện thoại nối cùng mạng Wi-Fi với máy tính.

**1. Chạy backend cho điện thoại gọi vào được**

```powershell
cd backend\CarRental.Api
dotnet run --urls http://0.0.0.0:5050
```

Windows hỏi quyền tường lửa thì chỉ cho phép mạng riêng. `0.0.0.0` mở API cho mọi máy trong mạng, vì vậy không dùng trên Wi-Fi công cộng.

**2. Chạy ứng dụng**

```powershell
cd mobile
npm install
npm start
```

**3. Mở trên điện thoại**

Cài Expo Go đúng bản SDK 58 rồi quét mã QR trong cửa sổ lệnh. Có máy ảo Android thì bấm `a`. Muốn xem nhanh trên trình duyệt thì chạy `npm run web`.

Ứng dụng tự tìm backend ở địa chỉ máy đang chạy `npm start`, cổng 5050. Nếu báo "Chưa kết nối được cơ sở", nhập địa chỉ ngay trên màn hình đó, dạng `http://<IP máy tính>:5050/api`.

Tài khoản mẫu nằm trong `backend/CarRental.Api/Infrastructure/Data/DbInitializer.cs`.

## Đóng gói bản cài đặt

Chép `.env.example` thành `.env.local`, điền `EXPO_PUBLIC_API_BASE_URL`. Bản cài đặt nên gọi API qua `https`, vì Android và iOS chặn `http` theo mặc định. Giá trị này nằm trong ứng dụng và ai cũng đọc được, không đặt bí mật vào đây.

## Cấu trúc

```
src/
├── app/            Màn hình, tên tệp là đường dẫn (Expo Router)
│   ├── (tabs)/     Bốn thẻ của khách
│   └── staff/      Khu nhân viên và quản trị
├── features/       Phần giao diện gắn với nghiệp vụ (bước của chuyến, biểu mẫu giao nhận)
├── api/            Gọi API, làm mới phiên, kiểu dữ liệu
├── lib/            Quy tắc thuần: tính tiền, trạng thái đơn, việc cần làm, VietQR
├── state/          Phiên đăng nhập, truy vấn, bản nháp
└── ui/             Nút, ô nhập, bảng trượt, màu và cỡ chữ
```

- Số tiền trên ứng dụng chỉ là tạm tính, số chính thức do backend tính.
- Phiên đăng nhập lưu trong kho bảo mật của điện thoại.
- Biên bản giao nhận đang làm dở được lưu nháp, mở lại vẫn còn.

## Kiểm tra trước khi đưa lên

```powershell
npm run typecheck
npm run lint
npx expo-doctor
```

## Giới hạn hiện tại

- Chưa có thông báo đẩy vì backend chưa hỗ trợ. Thông báo được tải lại định kỳ khi ứng dụng đang mở.
- Cần mạng để dùng.
