// Nhãn tiếng Việt cho trạng thái vật lý của xe (khớp enum VehiclePhysicalStatus ở backend)
export const PHYSICAL_STATUS_LABEL: Record<string, string> = {
  Available: 'Sẵn sàng tại bãi',
  Rented: 'Đang cho thuê',
  InMaintenance: 'Đang bảo dưỡng',
  UnderRepair: 'Đang sửa chữa',
  Decommissioned: 'Ngừng khai thác',
  WithOwner: 'Chủ xe tạm giữ',
};

export const physicalStatusLabel = (st?: string | null) => (st ? PHYSICAL_STATUS_LABEL[st] ?? st : '');
