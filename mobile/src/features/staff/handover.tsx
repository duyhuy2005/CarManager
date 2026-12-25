import { useCallback, type Dispatch, type SetStateAction } from 'react';
import { View, StyleSheet } from 'react-native';
import { errorText, rentalsApi } from '@/api';
import { withoutAccents } from '@/lib/format';
import type { LocalImage } from '@/lib/images';
import { HANDOVER_ANGLES } from '@/lib/rental';
import { PhotoSlot, Stepper, Txt, type SlotState } from '@/ui';

export type Angle = (typeof HANDOVER_ANGLES)[number]['key'];
export type Slots = Partial<Record<string, SlotState>>;

/** Tải từng ảnh lên ngay khi chụp, để lúc gửi biên bản không phải chờ cả 5 ảnh */
export function usePhotoUploads<T extends { photos: Slots }>(rentalId: number, setForm: Dispatch<SetStateAction<T>>) {
  return useCallback(async (key: string, image: LocalImage) => {
    const put = (state: SlotState) => setForm((f) => ({ ...f, photos: { ...f.photos, [key]: state } }));
    put({ status: 'uploading', localUri: image.uri });
    try {
      put({ status: 'done', localUri: image.uri, path: await rentalsApi.uploadHandoverPhoto(rentalId, image) });
    } catch (e) {
      put({ status: 'failed', localUri: image.uri, error: errorText(e) });
    }
  }, [rentalId, setForm]);
}

/** Tên khách ký trên giấy phải khớp tên trong tài khoản, máy chủ cũng kiểm tra lại */
export const sameName = (a: string, b: string) => {
  const flat = (s: string) => withoutAccents(s).toLowerCase().replace(/\s+/g, ' ').trim();
  return flat(a) === flat(b);
};

const uploading = (photos: Slots) => Object.values(photos).some((p) => p?.status === 'uploading');
export const photoProblem = (photos: Slots) => (uploading(photos) ? 'Chờ ảnh tải lên xong.' : HANDOVER_ANGLES.some((a) => photos[a.key]?.status !== 'done') ? 'Cần đủ 5 ảnh: đầu xe, đuôi xe, hai bên và đồng hồ.' : null);
export const anglePaths = (photos: Slots) => Object.fromEntries(HANDOVER_ANGLES.map((a) => [a.key, photos[a.key]?.path])) as Record<Angle, string | undefined>;

export function AngleGrid({ photos, upload }: { photos: Slots; upload: (key: string, image: LocalImage) => void }) {
  const failed = HANDOVER_ANGLES.map((a) => photos[a.key]).find((p) => p?.status === 'failed');
  return (
    <View style={{ gap: 8 }}>
      <View style={s.grid}>{HANDOVER_ANGLES.map((a) => <PhotoSlot key={a.key} label={a.label} state={photos[a.key]} style={s.cell} onPicked={(image) => upload(a.key, image)} />)}</View>
      {failed?.error ? <Txt v="small" tone="bad">{failed.error}</Txt> : null}
    </View>
  );
}

export const FuelStepper = ({ value, onChange }: { value: number; onChange: (value: number) => void }) =>
  <Stepper label="Mức nhiên liệu" value={value} onChange={onChange} min={0} max={100} step={5} format={(v) => `${v}%`} />;

const s = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, cell: { flexBasis: '31%' } });
