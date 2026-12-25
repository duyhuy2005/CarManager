import type { FollowUp, Handover, LicenceStatus, MaintenanceRow, PhysicalStatus, Rental, RentalStatus, Transaction, Vehicle, VehiclePhoto } from '@/api/types';
import { now, shortDateTime, vn } from './format';

export type Tone = 'neutral' | 'info' | 'good' | 'warn' | 'bad';
type Labelled = { label: string; tone: Tone };

export const RENTAL_STATUS: Record<RentalStatus, Labelled> = {
  PendingConfirmation: { label: 'Chờ duyệt', tone: 'warn' },
  Confirmed: { label: 'Đã duyệt', tone: 'info' },
  Deposited: { label: 'Đã đặt cọc', tone: 'info' },
  InProgress: { label: 'Đang thuê', tone: 'good' },
  Completed: { label: 'Hoàn tất', tone: 'neutral' },
  Cancelled: { label: 'Đã huỷ', tone: 'neutral' },
  Rejected: { label: 'Bị từ chối', tone: 'bad' },
};

export const LICENCE_STATUS: Record<LicenceStatus, Labelled> = {
  None: { label: 'Chưa xác thực', tone: 'neutral' },
  Pending: { label: 'Chờ duyệt', tone: 'warn' },
  Verified: { label: 'Đã xác thực', tone: 'good' },
  Rejected: { label: 'Bị từ chối', tone: 'bad' },
};

export const VEHICLE_STATUS: Record<PhysicalStatus, Labelled> = {
  Available: { label: 'Sẵn sàng', tone: 'good' },
  Rented: { label: 'Đang cho thuê', tone: 'info' },
  InMaintenance: { label: 'Đang bảo dưỡng', tone: 'warn' },
  UnderRepair: { label: 'Đang sửa chữa', tone: 'bad' },
  Decommissioned: { label: 'Ngừng khai thác', tone: 'neutral' },
  WithOwner: { label: 'Chủ xe lấy về', tone: 'neutral' },
};

export const MAINTENANCE_STATUS: Record<MaintenanceRow['status'], Labelled> = {
  Scheduled: { label: 'Đã lên lịch', tone: 'info' },
  InProgress: { label: 'Đang làm', tone: 'warn' },
  Completed: { label: 'Đã xong', tone: 'good' },
  Cancelled: { label: 'Đã huỷ', tone: 'neutral' },
};
export const MAINTENANCE_TYPES = [
  { value: 1, key: 'Maintenance', label: 'Bảo dưỡng định kỳ' },
  { value: 2, key: 'Repair', label: 'Sửa chữa' },
  { value: 3, key: 'Inspection', label: 'Đăng kiểm' },
  { value: 4, key: 'Other', label: 'Việc khác' },
] as const;

export const TRANSACTION_LABEL: Record<Transaction['type'], string> = {
  RentalPayment: 'Tiền thuê xe',
  DepositPayment: 'Tiền đặt cọc',
  DepositRefund: 'Hoàn cọc',
  DepositDeduction: 'Trừ vào cọc',
  ExtraFeePayment: 'Phụ phí',
  DamageCompensation: 'Bồi thường hư hỏng',
};
export const PAYMENT_LABEL: Record<Transaction['paymentMethod'], string> = { Cash: 'Tiền mặt', BankTransferManual: 'Chuyển khoản' };

export const FOLLOW_UP_LABEL: Record<string, string> = {
  Contact: 'Liên hệ khách', Escalation: 'Báo quản trị viên', Recovery: 'Quyết định xử lý', ExtensionRequest: 'Khách xin gia hạn', Extension: 'Phụ lục gia hạn',
};
export const CHANNELS = ['Điện thoại', 'Zalo', 'Tin nhắn', 'Trực tiếp', 'Email'];
export const OUTCOMES = [
  { value: 'Reached', label: 'Đã nói chuyện' }, { value: 'NoAnswer', label: 'Không liên lạc được' },
  { value: 'Promised', label: 'Khách hẹn giờ' }, { value: 'Refused', label: 'Khách từ chối' },
];
export const followUpTitle = (f: FollowUp) => [FOLLOW_UP_LABEL[f.kind] ?? 'Ghi chú', f.channel, OUTCOMES.find((o) => o.value === f.outcome)?.label].filter(Boolean).join(' · ');

/** Mẫu "Mazda 3" đã có sẵn tên hãng, ghép thẳng sẽ thành "Mazda Mazda 3" */
export const vehicleName = (v?: Partial<Vehicle>) => [v?.model?.startsWith(`${v.make} `) ? null : v?.make, v?.model, v?.year].filter(Boolean).join(' ');
/** Tên xe trong đơn cũ kèm sẵn "(biển số)"; biển số đã hiện riêng nên bỏ đi */
export const rentalVehicle = (r: Rental) => (r.vehicleName || vehicleName(r.vehicle) || 'Xe thuê').replace(/\s*\([^)]*\d{3}\.?\d{2}\)$/, '');
export const rentalPlate = (r: Rental) => r.vehiclePlate || r.vehicle?.licensePlate || '';
export const rentalThumb = (r: Rental) => r.vehicleThumbnail || r.vehicle?.thumbnailUrl;
export const customerName = (r: Rental) => r.customerName || r.customer?.fullName || 'Khách hàng';
export const customerPhone = (r: Rental) => r.customerPhone || r.customer?.phoneNumber;

/** Hộp số lưu dạng chữ tự do ("Tự động 6 cấp", "Số sàn 5 cấp"), khách chỉ cần lọc hai loại */
export const isManual = (v: Pick<Vehicle, 'transmission'>) => /sàn|manual/i.test(v.transmission);
export const gearbox = (v: Pick<Vehicle, 'transmission'>) => (isManual(v) ? 'Số sàn' : 'Số tự động');

export const features = (v: Vehicle): string[] => {
  try {
    const parsed: unknown = JSON.parse(v.featuresJson || '[]');
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

export const PHOTO_GROUPS: { key: VehiclePhoto['group']; label: string }[] = [
  { key: 'exterior', label: 'Ngoại thất' }, { key: 'interior', label: 'Nội thất' }, { key: 'trunk', label: 'Khoang hành lý' }, { key: 'damage', label: 'Vết xước hiện có' },
];
/** Ảnh bìa đứng đầu, còn lại xếp theo nhóm */
export const photosOf = (v?: Vehicle): VehiclePhoto[] => {
  if (!v?.photos?.length) return v?.thumbnailUrl ? [{ url: v.thumbnailUrl, group: 'exterior' }] : [];
  const [cover, ...rest] = v.photos;
  return [cover, ...PHOTO_GROUPS.flatMap((g) => rest.filter((p) => p.group === g.key))];
};

export const handover = (r: Rental, type: Handover['type']) => r.handovers?.find((h) => h.type === type);
export const isReturned = (r: Rental) => !!handover(r, 'Return');
export const isSigned = (r: Rental) => !!r.contract?.signedAt;
export const rentDue = (r: Rental) => Math.max(0, r.totalAmount - (r.rentPaidAmount ?? 0));
export const isDisputed = (r: Rental) => !!r.settlementDisputedAt && (!r.disputeResolvedAt || vn(r.disputeResolvedAt).isBefore(vn(r.settlementDisputedAt)));
/** Trễ quá 1 giờ mới tính quá hạn, đúng mức cơ sở cho phép */
export const isOverdue = (r: Rental) => r.status === 'InProgress' && !isReturned(r) && vn(r.endDate).add(1, 'hour').isBefore(now());
export const isNoShow = (r: Rental) => r.status === 'Deposited' && vn(r.startDate).add(2, 'hour').isBefore(now());
export const canCancel = (r: Rental) => ['PendingConfirmation', 'Confirmed', 'Deposited'].includes(r.status);
export const isOpen = (r: Rental) => !['Completed', 'Cancelled', 'Rejected'].includes(r.status);

/** Phần khách đọc được của ghi chú; bản cũ có thể còn khối số liệu đi kèm */
export const cleanNote = (text?: string) => (text ?? '').replace(/\[PENALTY_SLIP\][\s\S]*?\[\/PENALTY_SLIP\]/g, '').trim();

export const HANDOVER_ANGLES = [
  { key: 'frontImageUrl', label: 'Đầu xe' }, { key: 'rearImageUrl', label: 'Đuôi xe' }, { key: 'leftSideImageUrl', label: 'Bên trái' },
  { key: 'rightSideImageUrl', label: 'Bên phải' }, { key: 'dashboardImageUrl', label: 'Đồng hồ' },
] as const;

/** Chặng đường của một chuyến, gọn từ 12 bước nghiệp vụ còn 6 mốc khách cần biết */
export const TRIP_STEPS = ['Duyệt đơn', 'Ký hợp đồng', 'Đặt cọc', 'Nhận xe', 'Trả xe', 'Quyết toán'];

/** Mốc đang chờ (0..5); 6 là đã xong hết */
export function tripStage(r: Rental): number {
  if (r.status === 'Completed') return 6;
  if (r.status === 'InProgress') return isReturned(r) ? 5 : 4;
  if (r.status === 'Deposited') return 3;
  if (r.status === 'Confirmed') return isSigned(r) ? 2 : 1;
  return 0;
}

/** Một câu nói khách phải làm gì tiếp theo */
export function nextForCustomer(r: Rental): string {
  switch (r.status) {
    case 'PendingConfirmation': return 'Cơ sở đang kiểm tra lịch xe và giấy tờ của bạn';
    case 'Confirmed':
      if (!isSigned(r)) return r.depositDueAt ? `Ký hợp đồng và đặt cọc trước ${shortDateTime(r.depositDueAt)}` : 'Ký hợp đồng để giữ xe';
      return r.depositReportedAt ? 'Cơ sở đang đối chiếu khoản cọc bạn chuyển' : r.depositDueAt ? `Chuyển tiền cọc trước ${shortDateTime(r.depositDueAt)}` : 'Chuyển tiền cọc để giữ xe';
    case 'Deposited': return handover(r, 'Delivery') ? 'Kiểm tra biên bản và xác nhận nhận xe' : isNoShow(r) ? 'Đã qua giờ nhận xe, liên hệ cơ sở' : `Đến nhận xe lúc ${vn(r.startDate).format('HH:mm DD/MM')}`;
    case 'InProgress':
      if (isDisputed(r)) return 'Cơ sở đang xem lại phiếu nghiệm thu';
      if (isReturned(r)) return 'Kiểm tra phiếu nghiệm thu và xác nhận quyết toán';
      return isOverdue(r) ? 'Đã quá giờ trả xe, liên hệ cơ sở ngay' : `Trả xe trước ${vn(r.endDate).format('HH:mm DD/MM')}`;
    case 'Completed': return r.myReviewRating ? 'Chuyến đã hoàn tất' : 'Chuyến đã hoàn tất, bạn có thể đánh giá xe';
    case 'Cancelled': return 'Đơn đã huỷ';
    case 'Rejected': return r.rejectionReason ? `Lý do: ${r.rejectionReason}` : 'Cơ sở không nhận đơn này';
  }
}

/** Cọc cơ sở còn nợ khách sau khi đơn đóng */
export const refundOwed = (r: Rental) => ((r.status === 'Completed' || r.status === 'Cancelled') && !r.refundPaid ? r.depositRefundAmount : 0);
/** Phụ phí vượt tiền cọc khách chưa trả */
export const extraOwed = (r: Rental) => (r.status === 'Completed' && !r.extraPaid ? Math.max(0, r.totalPenaltyAmount - r.depositDeductedAmount) : 0);
