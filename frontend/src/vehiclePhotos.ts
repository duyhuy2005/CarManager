import type { HandoverSlot, Vehicle, VehiclePhoto, VehiclePhotoGroup } from './types';

export const PHOTO_GROUPS: { key: VehiclePhotoGroup; label: string; hint: string }[] = [
  { key: 'exterior', label: 'Ngoại thất', hint: 'Đầu xe, đuôi xe, hai bên thân, bánh xe' },
  { key: 'interior', label: 'Nội thất', hint: 'Khoang lái, ghế trước, ghế sau, màn hình' },
  { key: 'trunk', label: 'Khoang hành lý', hint: 'Cốp xe, lốp dự phòng, bộ kích lốp' },
  { key: 'damage', label: 'Vết trầy xước hiện có', hint: 'Chụp gần từng vết và ghi chú vị trí' },
];

export const PHOTO_ANGLES: { value: HandoverSlot; label: string }[] = [
  { value: 'front', label: 'Đầu xe' }, { value: 'rear', label: 'Đuôi xe' }, { value: 'left', label: 'Sườn trái' },
  { value: 'right', label: 'Sườn phải' }, { value: 'dashboard', label: 'Đồng hồ' },
];

/** Ảnh của xe: ảnh bìa đứng đầu, còn lại xếp theo nhóm */
export const photosOf = (v?: Vehicle | null): VehiclePhoto[] => {
  if (!v?.photos?.length) return v?.thumbnailUrl ? [{ url: v.thumbnailUrl, group: 'exterior' }] : [];
  const [cover, ...rest] = v.photos;
  return [cover, ...PHOTO_GROUPS.flatMap((g) => rest.filter((p) => p.group === g.key))];
};
