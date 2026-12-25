import React from 'react';
import { authApi } from '../../../api';
import { message } from '../../../antdStatic';

/** Chính sách bảo vệ dữ liệu cá nhân và nút tải dữ liệu của tôi (tách từ UserProfilePage) */
export const PrivacyPolicySection: React.FC = () => (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-xs space-y-3 text-sm text-slate-700 leading-relaxed">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900">Chính sách bảo vệ dữ liệu cá nhân</h2>
        <p>Cơ sở xử lý dữ liệu cá nhân theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP. Phần này nói rõ cơ sở thu gì, dùng vào việc gì và bạn có quyền gì.</p>
        <h3 className="font-bold text-slate-900 pt-1">Dữ liệu cơ sở thu</h3>
        <p>Họ tên, ngày sinh, số điện thoại, email, địa chỉ; số CCCD, thông tin và ảnh giấy phép lái xe; lịch sử đặt xe, hợp đồng, biên bản giao nhận và các khoản thanh toán.</p>
        <h3 className="font-bold text-slate-900 pt-1">Mục đích</h3>
        <p>Xác minh người thuê đủ điều kiện lái xe theo Luật Trật tự, an toàn giao thông đường bộ 2024, lập và thực hiện hợp đồng thuê xe, liên hệ khi giao nhận hoặc quá hạn, giải quyết khiếu nại và lưu chứng từ kế toán.</p>
        <h3 className="font-bold text-slate-900 pt-1">Ai được xem</h3>
        <p>Nhân viên và quản trị viên của cơ sở, khi xử lý đơn, giao nhận xe hoặc duyệt giấy tờ; mỗi lần xem ảnh GPLX và mỗi thay đổi đều ghi nhật ký. Nhân viên chỉ thấy số CCCD đã che bớt. Ảnh giấy phép lái xe lưu ngoài thư mục web và chỉ mở được khi đăng nhập đúng quyền. Cơ sở không bán hay chia sẻ dữ liệu cho bên thứ ba, trừ khi cơ quan nhà nước có thẩm quyền yêu cầu theo luật.</p>
        <h3 className="font-bold text-slate-900 pt-1">Lưu trong bao lâu</h3>
        <p>Hợp đồng và chứng từ thanh toán lưu theo thời hạn của Luật Kế toán. Tài khoản chưa từng thuê xe bị xoá giấy tờ và email ngay khi bạn xoá tài khoản.</p>
        <h3 className="font-bold text-slate-900 pt-1">Quyền của bạn</h3>
        <p>Xem và sửa thông tin trong mục Tài khoản của tôi, đổi mật khẩu, đăng xuất mọi thiết bị, và xoá tài khoản trong mục Xoá tài khoản.</p>
        <p>Tải bản sao dữ liệu cơ sở đang giữ về bạn (tệp JSON gồm thông tin tài khoản, các chuyến, khoản thanh toán và thông báo). Mỗi lần tải được ghi nhật ký.</p>
        <button type="button" className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-800 hover:bg-slate-50" onClick={() => authApi.exportMyData().catch(() => message.error('Chưa tải được dữ liệu, thử lại sau.'))}>Tải dữ liệu của tôi</button>
      </div>
);
