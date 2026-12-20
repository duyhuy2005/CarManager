/**
 * Máy chủ không gửi tỷ lệ chia doanh thu và số tiền chia cho nhân viên (chỉ quản trị xem).
 * Các hàm này hiện chữ thay cho số khi trường đó vắng mặt.
 */
export const SPLIT_HIDDEN = 'chỉ quản trị xem';

export const rateText = (v?: number | null) => (v == null ? SPLIT_HIDDEN : `${v}%`);

export const shareOf = (base: number, v?: number | null) =>
  v == null ? '—' : `${Math.round(base * (v / 100)).toLocaleString('vi-VN')} đ`;
