import type React from 'react';
import { Award, CalendarCheck, Car, CheckCircle2, Compass, CreditCard, FileText, Receipt, RotateCcw, Search, Send, UserCheck } from 'lucide-react';

/** 12 bước thuê xe, dùng ở trang Chuyến của tôi để chỉ khách đang ở bước nào */
export interface RentalStepItem {
  id: number;
  stepNum: string;
  title: string;
  desc: string;
  actor: string;
  actorType: 'customer' | 'system' | 'staff' | 'completed';
  phase: string;
  phaseId: number;
  icon: React.ElementType;
}

export const RENTAL_PROCESS_STEPS: RentalStepItem[] = [
  {
    id: 1,
    stepNum: '01',
    title: 'Khách hàng tìm kiếm xe',
    desc: 'Chọn thời gian thuê, địa điểm nhận và trả xe.',
    actor: 'Khách hàng',
    actorType: 'customer',
    phase: 'Giai đoạn 1: Tìm kiếm & Đặt xe',
    phaseId: 1,
    icon: Search,
  },
  {
    id: 2,
    stepNum: '02',
    title: 'Kiểm tra khả năng cho thuê',
    desc: 'Kiểm tra lịch thuê, lịch bảo dưỡng và tình trạng xe.',
    actor: 'Hệ thống tự động',
    actorType: 'system',
    phase: 'Giai đoạn 1: Tìm kiếm & Đặt xe',
    phaseId: 1,
    icon: CalendarCheck,
  },
  {
    id: 3,
    stepNum: '03',
    title: 'Khách hàng gửi yêu cầu đặt xe',
    desc: 'Nhập thông tin cá nhân, giấy tờ và yêu cầu thuê.',
    actor: 'Khách hàng',
    actorType: 'customer',
    phase: 'Giai đoạn 1: Tìm kiếm & Đặt xe',
    phaseId: 1,
    icon: Send,
  },
  {
    id: 4,
    stepNum: '04',
    title: 'Nhân viên/Admin tiếp nhận',
    desc: 'Kiểm tra khách hàng, xe và điều kiện thuê.',
    actor: 'Nhân viên & Admin',
    actorType: 'staff',
    phase: 'Giai đoạn 2: Tiếp nhận & Hợp đồng cọc',
    phaseId: 2,
    icon: UserCheck,
  },
  {
    id: 5,
    stepNum: '05',
    title: 'Xác nhận đơn thuê',
    desc: 'Chấp nhận hoặc từ chối yêu cầu.',
    actor: 'Nhân viên & Admin',
    actorType: 'staff',
    phase: 'Giai đoạn 2: Tiếp nhận & Hợp đồng cọc',
    phaseId: 2,
    icon: CheckCircle2,
  },
  {
    id: 6,
    stepNum: '06',
    title: 'Lập hợp đồng thuê xe',
    desc: 'Chốt giá, thời gian, tiền cọc và điều khoản.',
    actor: 'Hệ thống & Nhân viên',
    actorType: 'system',
    phase: 'Giai đoạn 2: Tiếp nhận & Hợp đồng cọc',
    phaseId: 2,
    icon: FileText,
  },
  {
    id: 7,
    stepNum: '07',
    title: 'Thanh toán tiền đặt cọc',
    desc: 'Ghi nhận khoản cọc và xác nhận điều kiện bàn giao.',
    actor: 'Khách hàng',
    actorType: 'customer',
    phase: 'Giai đoạn 2: Tiếp nhận & Hợp đồng cọc',
    phaseId: 2,
    icon: CreditCard,
  },
  {
    id: 8,
    stepNum: '08',
    title: 'Nhận xe',
    desc: 'Kiểm tra ảnh hiện trạng 5 góc, Odometer, số nhiên liệu và nhận bàn giao xe.',
    actor: 'Khách hàng',
    actorType: 'customer',
    phase: 'Giai đoạn 3: Bàn giao & Hành trình',
    phaseId: 3,
    icon: Car,
  },
  {
    id: 9,
    stepNum: '09',
    title: 'Khách hàng sử dụng xe',
    desc: 'Theo dõi thời gian thuê và trạng thái hợp đồng.',
    actor: 'Khách hàng',
    actorType: 'customer',
    phase: 'Giai đoạn 3: Bàn giao & Hành trình',
    phaseId: 3,
    icon: Compass,
  },
  {
    id: 10,
    stepNum: '10',
    title: 'Khách hàng trả xe',
    desc: 'Kiểm tra xe, số km, nhiên liệu và hư hỏng.',
    actor: 'Khách & Nhân viên',
    actorType: 'staff',
    phase: 'Giai đoạn 4: Quyết toán & Hoàn tất',
    phaseId: 4,
    icon: RotateCcw,
  },
  {
    id: 11,
    stepNum: '11',
    title: 'Thanh toán và quyết toán',
    desc: 'Tính tiền thuê, phụ phí, tiền phạt hợp lệ và đối trừ tiền cọc.',
    actor: 'Kế toán & Hệ thống',
    actorType: 'system',
    phase: 'Giai đoạn 4: Quyết toán & Hoàn tất',
    phaseId: 4,
    icon: Receipt,
  },
  {
    id: 12,
    stepNum: '12',
    title: 'Hoàn tất hợp đồng',
    desc: 'Ghi nhận hoàn cọc hoặc khoản còn phải trả, lưu lịch sử chuyến.',
    actor: 'Hoàn tất & Lưu trữ',
    actorType: 'completed',
    phase: 'Giai đoạn 4: Quyết toán & Hoàn tất',
    phaseId: 4,
    icon: Award,
  },
];
