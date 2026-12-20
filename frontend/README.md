# Frontend: CarRental Mỹ Hào

React 19, TypeScript, Vite, Ant Design 6 và Tailwind CSS.

```powershell
npm install
npm run dev        # http://localhost:5173
npm run build      # kiểm tra kiểu rồi build ra dist/
npm run lint
```

Địa chỉ backend lấy từ `VITE_API_BASE_URL` (xem `.env.example`), mặc định `http://localhost:5050/api`.

## Thư mục `src/components`

- `customer/`: trang khách hàng (danh sách xe, chi tiết xe, chuyến của tôi, tài khoản, đăng nhập, đăng ký chủ xe).
- `portal/`: cổng quản trị và nhân viên dùng chung `ManagementPortal`.
  - `admin/`: tab chỉ quản trị thấy (tài chính, nhân viên, kiểm toán...).
  - `home/`: bảng điều phối.
  - `partners/`: chủ xe ký gửi.
- `shared/`: thành phần cả hai phía dùng (hợp đồng, ảnh bàn giao, biên lai cọc, thông báo).

Hướng dẫn cài đặt đầy đủ ở `README.md` tại thư mục gốc.
