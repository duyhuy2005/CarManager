import dayjs from 'dayjs';
import type { MaintenanceRow } from '../../../api';
import type { Rental } from '../../../types';

export interface TodoItem {
  key: string;
  label: string;
  urgent: boolean;
  title: string;
  sub: string;
  phone?: string;
  /** Mốc để tính trễ bao lâu, hoặc giờ khách nhận xe */
  time: string;
  open: () => void;
  action: string;
}

// Máy chủ trả giờ UTC không kèm hậu tố Z: đọc như UTC rồi mới so với giờ máy (giống isNoShow ở trang quản lý)
const utc = (d: string) => dayjs(/Z|[+-]\d\d:\d\d$/.test(d) ? d : d + 'Z');
const since = (d: string) => {
  const hours = dayjs().diff(utc(d), 'hour');
  return hours >= 24 ? `${Math.floor(hours / 24)} ngày` : `${Math.max(1, hours)} giờ`;
};
const at = (d: string) => utc(d).format('HH:mm DD/MM');
const before = (d: string, hours = 0) => utc(d).add(hours, 'hour').isBefore(dayjs());
const today = (d: string) => utc(d).isSame(dayjs(), 'day');
/** Mặc định của chính sách cơ sở: xe quá hạn thì liên hệ khách ít nhất mỗi 12 giờ */
const CONTACT_EVERY_HOURS = 12;

/** Mọi việc cần người xử lý, việc gấp nhất ở trên */
export const buildTodo = (rentals: Rental[], maintenance: MaintenanceRow[], onOpenRental: (r: Rental) => void, onOpenMaintenance: () => void): TodoItem[] => {
  const forRental = (r: Rental, label: string, urgent: boolean, time: string): TodoItem => ({
    key: `${label}-${r.id}`, label, urgent, time, title: r.vehicleName ?? '', sub: `${r.customerName} · ${r.bookingCode}`, phone: r.customerPhone, open: () => onOpenRental(r), action: 'Xem đơn',
  });
  const oldestFirst = (list: Rental[], field: 'startDate' | 'endDate') => [...list].sort((a, b) => utc(a[field]).diff(utc(b[field])));
  // Đã có biên bản nhận lại xe thì xe đã về, chỉ còn chờ khách xác nhận quyết toán
  const returned = (r: Rental) => !!r.handovers?.some((h: any) => h.type === 'Return');
  const out = rentals.filter((r) => r.status === 'InProgress' && !returned(r));

  return [
    ...[...new Set(out.map((r) => r.vehicleId))].flatMap((id) => {
      const same = out.filter((r) => r.vehicleId === id);
      return same.length < 2 ? [] : [{
        key: `double-${id}`, label: `${same.length} đơn cùng giữ một xe`, urgent: true, time: 'Kiểm tra xe thật đang ở đơn nào', title: same[0].vehicleName ?? '', sub: same.map((r) => r.bookingCode).join(', '), open: () => onOpenRental(same[0]), action: 'Xem đơn',
      }];
    }),
    // Xe quá hạn: phải liên hệ khách đều đặn (mặc định mỗi 12 giờ) và báo quản trị khi quá mốc
    ...oldestFirst(out.filter((r) => before(r.endDate, 1)), 'endDate').map((r) => forRental(r,
      r.overdueEscalatedAt ? 'Quá hạn, đã báo quản trị' : !r.lastContactAt || before(r.lastContactAt, CONTACT_EVERY_HOURS) ? 'Quá hạn, cần liên hệ khách' : 'Quá hạn trả xe',
      true, `Trễ ${since(r.endDate)}${r.lastContactAt ? ` · liên hệ ${at(r.lastContactAt)}` : ' · chưa liên hệ'}`)),
    ...oldestFirst(rentals.filter((r) => r.status === 'Deposited' && before(r.startDate, 2)), 'startDate').map((r) => forRental(r, 'Khách chưa đến nhận xe', true, `Trễ ${since(r.startDate)}`)),
    // Lịch trong ngày: chuẩn bị xe trước giờ khách tới, sẵn người nhận xe về
    ...oldestFirst(rentals.filter((r) => r.status === 'Deposited' && today(r.startDate) && !before(r.startDate, 2)), 'startDate').map((r) => forRental(r, 'Giao xe hôm nay', false, `Khách đến ${at(r.startDate)}`)),
    ...oldestFirst(out.filter((r) => today(r.endDate) && !before(r.endDate, 1)), 'endDate').map((r) => forRental(r, 'Nhận xe về hôm nay', false, `Hẹn trả ${at(r.endDate)}`)),
    ...rentals.filter((r) => r.status === 'Confirmed' && r.depositReportedAt).map((r) => forRental(r, 'Khách báo đã chuyển cọc', false, `Báo lúc ${at(r.depositReportedAt!)}`)),
    ...rentals.filter((r) => r.status === 'Confirmed' && r.depositCashRequestedAt && !r.depositReportedAt).map((r) => forRental(r, 'Khách đặt cọc tiền mặt', false, r.depositDueAt ? `Đến đóng trước ${at(r.depositDueAt)}` : `Báo lúc ${at(r.depositCashRequestedAt!)}`)),
    ...rentals.filter((r) => (r.status === 'Deposited' || r.status === 'InProgress') && r.rentReportedAt).map((r) => forRental(r, 'Khách báo đã trả tiền thuê', false, `Báo lúc ${at(r.rentReportedAt!)}`)),
    ...rentals.filter((r) => r.depositReconcilePending).map((r) => forRental(r, 'Đối chiếu cọc đơn đã đóng', false, r.depositReportedAt ? `Báo lúc ${at(r.depositReportedAt)}` : '')),
    ...oldestFirst(rentals.filter((r) => r.status === 'PendingConfirmation'), 'startDate').map((r) => forRental(r, 'Đơn chờ duyệt', false, `Nhận xe ${at(r.startDate)}`)),
    ...rentals.filter((r) => r.status === 'InProgress' && returned(r)).map((r) => {
      const disputed = !!r.settlementDisputedAt && (!r.disputeResolvedAt || utc(r.disputeResolvedAt).isBefore(utc(r.settlementDisputedAt)));
      if (disputed) return forRental(r, 'Khách khiếu nại phiếu nghiệm thu', true, `Từ ${at(r.settlementDisputedAt!)}`);
      if (r.settlementDueAt && before(r.settlementDueAt)) return forRental(r, 'Quá hạn quyết toán, kiểm tra tiền thuê', true, `Hạn ${at(r.settlementDueAt)}`);
      return forRental(r, 'Chờ khách quyết toán', false, r.settlementDueAt ? `Hạn ${at(r.settlementDueAt)}` : 'Xe đã về');
    }),
    ...rentals.filter((r) => r.extensionRequestedTo).map((r) => forRental(r, 'Khách xin gia hạn', false, `Đến ${at(r.extensionRequestedTo!)}`)),
    ...maintenance.filter((m) => (m.status === 'Scheduled' && before(m.startTime)) || (m.status === 'InProgress' && before(m.endTime))).map((m): TodoItem => ({
      key: `mt-${m.id}`, label: m.status === 'Scheduled' ? 'Bảo dưỡng chưa bắt đầu' : 'Bảo dưỡng quá ngày xong', urgent: false,
      time: `Trễ ${since(m.status === 'Scheduled' ? m.startTime : m.endTime)}`, title: `${m.vehicleName} (${m.licensePlate})`, sub: m.reason, open: onOpenMaintenance, action: 'Mở bảo trì',
    })),
  ];
};
