import type { MaintenanceRow, Rental } from '@/api/types';
import { money, now, shortDateTime, since, vn } from './format';
import { customerName, customerPhone, extraOwed, isDisputed, isNoShow, isOpen, isOverdue, isReturned, refundOwed, rentalPlate, rentalVehicle } from './rental';

export interface TodoItem {
  key: string;
  label: string;
  urgent: boolean;
  title: string;
  sub: string;
  time: string;
  phone?: string;
  rentalId?: number;
}

/** Mặc định của chính sách cơ sở: xe quá hạn thì liên hệ khách ít nhất mỗi 12 giờ */
const CONTACT_EVERY_HOURS = 12;
const past = (d: string, hours = 0) => vn(d).add(hours, 'hour').isBefore(now());
const isToday = (d: string) => vn(d).format('YYYYMMDD') === now().format('YYYYMMDD');

/** Mọi việc cần người xử lý, việc gấp nhất ở trên; theo quy tắc của bảng điều phối trên web, thêm các khoản tiền còn nợ sau khi đơn đóng */
export function buildTodo(rentals: Rental[], maintenance: MaintenanceRow[]): TodoItem[] {
  const item = (r: Rental, label: string, urgent: boolean, time: string): TodoItem => ({
    key: `${label}-${r.id}`, label, urgent, time, title: `${rentalVehicle(r)} · ${rentalPlate(r)}`, sub: `${customerName(r)} · ${r.bookingCode}`, phone: customerPhone(r), rentalId: r.id,
  });
  const by = (list: Rental[], key: 'startDate' | 'endDate') => [...list].sort((a, b) => Date.parse(a[key]) - Date.parse(b[key]));
  const out = rentals.filter((r) => r.status === 'InProgress' && !isReturned(r));

  return [
    ...[...new Set(out.map((r) => r.vehicleId))].flatMap((id): TodoItem[] => {
      const same = out.filter((r) => r.vehicleId === id);
      return same.length < 2 ? [] : [{
        key: `double-${id}`, label: `${same.length} đơn cùng giữ một xe`, urgent: true, time: 'Kiểm tra xe đang ở đơn nào', title: rentalVehicle(same[0]), sub: same.map((r) => r.bookingCode).join(', '), rentalId: same[0].id,
      }];
    }),
    ...by(out.filter(isOverdue), 'endDate').map((r) => item(r,
      r.overdueEscalatedAt ? 'Quá hạn, đã báo quản trị' : !r.lastContactAt || past(r.lastContactAt, CONTACT_EVERY_HOURS) ? 'Quá hạn, cần liên hệ khách' : 'Quá hạn trả xe',
      true, `Trễ ${since(r.endDate)}, ${r.lastContactAt ? `liên hệ lúc ${shortDateTime(r.lastContactAt)}` : 'chưa liên hệ'}`)),
    ...by(rentals.filter(isNoShow), 'startDate').map((r) => item(r, 'Khách chưa đến nhận xe', true, `Trễ ${since(r.startDate)}`)),
    ...by(rentals.filter((r) => r.status === 'Deposited' && isToday(r.startDate) && !isNoShow(r)), 'startDate').map((r) => item(r, 'Giao xe hôm nay', false, `Khách đến ${shortDateTime(r.startDate)}`)),
    ...by(out.filter((r) => isToday(r.endDate) && !isOverdue(r)), 'endDate').map((r) => item(r, 'Nhận xe về hôm nay', false, `Hẹn trả ${shortDateTime(r.endDate)}`)),
    ...rentals.filter((r) => r.status === 'Confirmed' && r.depositReportedAt).map((r) => item(r, 'Khách báo đã chuyển cọc', false, `Báo lúc ${shortDateTime(r.depositReportedAt)}`)),
    ...rentals.filter((r) => r.status === 'Confirmed' && r.depositCashRequestedAt && !r.depositReportedAt).map((r) => item(r, 'Khách đặt cọc tiền mặt', false, r.depositDueAt ? `Đến đóng trước ${shortDateTime(r.depositDueAt)}` : `Báo lúc ${shortDateTime(r.depositCashRequestedAt)}`)),
    ...rentals.filter((r) => isOpen(r) && r.rentReportedAt).map((r) => item(r, 'Khách báo đã trả tiền thuê', false, `Báo lúc ${shortDateTime(r.rentReportedAt)}`)),
    ...rentals.filter((r) => r.depositReconcilePending).map((r) => item(r, 'Đối chiếu cọc đơn đã đóng', false, r.depositReportedAt ? `Báo lúc ${shortDateTime(r.depositReportedAt)}` : 'Kiểm tra sao kê')),
    ...by(rentals.filter((r) => r.status === 'PendingConfirmation'), 'startDate').map((r) => item(r, 'Đơn chờ duyệt', false, `Nhận xe ${shortDateTime(r.startDate)}`)),
    ...rentals.filter((r) => r.status === 'InProgress' && isReturned(r)).map((r) => {
      if (isDisputed(r)) return item(r, 'Khách khiếu nại phiếu nghiệm thu', true, `Từ ${shortDateTime(r.settlementDisputedAt)}`);
      if (r.settlementDueAt && past(r.settlementDueAt)) return item(r, 'Quá hạn quyết toán, kiểm tra tiền thuê', true, `Hạn ${shortDateTime(r.settlementDueAt)}`);
      return item(r, 'Chờ khách quyết toán', false, r.settlementDueAt ? `Hạn ${shortDateTime(r.settlementDueAt)}` : 'Xe đã về');
    }),
    ...rentals.filter((r) => r.extensionRequestedTo).map((r) => item(r, 'Khách xin gia hạn', false, `Đến ${shortDateTime(r.extensionRequestedTo)}`)),
    ...rentals.filter((r) => refundOwed(r) > 0).map((r) => item(r, 'Hoàn cọc cho khách', false, `Chuyển ${money(refundOwed(r))}`)),
    ...rentals.filter((r) => extraOwed(r) > 0).map((r) => item(r, 'Thu phụ phí vượt cọc', false, `Còn ${money(extraOwed(r))}`)),
    ...maintenance.filter((m) => (m.status === 'Scheduled' && past(m.startTime)) || (m.status === 'InProgress' && past(m.endTime))).map((m): TodoItem => ({
      key: `mt-${m.id}`, label: m.status === 'Scheduled' ? 'Bảo dưỡng chưa bắt đầu' : 'Bảo dưỡng quá ngày xong', urgent: false,
      time: `Trễ ${since(m.status === 'Scheduled' ? m.startTime : m.endTime)}`, title: `${m.vehicleName} · ${m.licensePlate}`, sub: m.reason,
    })),
  ];
}
