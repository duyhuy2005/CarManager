import dashboard from '../../assets/handover/dashboard.png';
import front from '../../assets/handover/front.png';
import left from '../../assets/handover/left.png';
import rear from '../../assets/handover/rear.png';
import right from '../../assets/handover/right.png';
import type { HandoverSlot } from '../../types';

/** Hình minh hoạ từng góc, dùng khi hồ sơ xe chưa có ảnh thật ở góc đó. Trong hình có dấu ẢNH MẪU. */
export const HANDOVER_SAMPLES: Record<HandoverSlot, { image: string; tip: string }> = {
  front: { image: front, tip: 'Đứng thẳng trước đầu xe, lấy trọn hai đèn, cản trước và đọc được biển số.' },
  rear: { image: rear, tip: 'Đứng thẳng sau đuôi xe, lấy trọn hai đèn hậu, cốp và đọc được biển số.' },
  left: { image: left, tip: 'Đứng ngang bên trái xe, lấy từ đầu đến đuôi, thấy rõ cửa và hai bánh.' },
  right: { image: right, tip: 'Đứng ngang bên phải xe, lấy từ đầu đến đuôi, thấy rõ cửa và hai bánh.' },
  dashboard: { image: dashboard, tip: 'Bật khoá điện, chụp gần để đọc được số km và mức xăng.' },
};

export const sampleFile = async (slot: HandoverSlot) =>
  new File([await (await fetch(HANDOVER_SAMPLES[slot].image)).blob()], `anh-mau-${slot}.png`, { type: 'image/png' });
