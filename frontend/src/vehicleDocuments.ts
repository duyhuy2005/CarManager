import type { VehicleDocumentRow, VehicleDocumentType } from './api';

export const DOC_TYPE_LABEL: Record<VehicleDocumentType, string> = {
  Inspection: 'Đăng kiểm',
  CivilInsurance: 'Bảo hiểm bắt buộc',
  HullInsurance: 'Bảo hiểm vật chất',
};
export const DOC_TYPE_ID: Record<VehicleDocumentType, number> = { Inspection: 1, CivilInsurance: 2, HullInsurance: 3 };

/** Hai loại bắt buộc khi xe lưu hành; bảo hiểm vật chất là tự nguyện nên không chặn cho thuê */
export const REQUIRED_DOCS: VehicleDocumentType[] = ['Inspection', 'CivilInsurance'];
export const REMIND_DAYS = 30;

/** Bản đang dùng: bản chưa huỷ, đã được quản trị viên xác nhận, có hạn xa nhất (giống máy chủ khi chặn xe) */
export const currentDocument = (docs: VehicleDocumentRow[], vehicleId: number, type: VehicleDocumentType) =>
  docs.filter((d) => d.vehicleId === vehicleId && d.documentType === type && !d.voidedAt && d.verifiedAt)
    .reduce<VehicleDocumentRow | undefined>((best, d) => (!best || d.daysLeft > best.daysLeft ? d : best), undefined);

/** Bản gia hạn nhân viên đã nhập nhưng quản trị viên chưa xác nhận */
export const pendingDocument = (docs: VehicleDocumentRow[], vehicleId: number, type: VehicleDocumentType) =>
  docs.find((d) => d.vehicleId === vehicleId && d.documentType === type && !d.voidedAt && !d.verifiedAt);

export const docState = (doc: VehicleDocumentRow | undefined, type: VehicleDocumentType): { text: string; color: string } => {
  if (!doc) return { text: type === 'HullInsurance' ? 'Không có' : 'Chưa khai báo', color: type === 'HullInsurance' ? 'default' : 'red' };
  if (doc.daysLeft < 0) return { text: `Hết hạn ${-doc.daysLeft} ngày`, color: 'red' };
  if (doc.daysLeft === 0) return { text: 'Hết hạn hôm nay', color: 'red' };
  if (doc.daysLeft <= REMIND_DAYS) return { text: `Còn ${doc.daysLeft} ngày`, color: 'orange' };
  return { text: 'Còn hạn', color: 'green' };
};
