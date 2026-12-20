import React, { useEffect, useRef, useState } from 'react';
import { AutoComplete, Button, Input, InputNumber, Modal, Select } from 'antd';
import { message } from '../../antdStatic';
import { ImagePlus } from 'lucide-react';
import { photoUrl, vehiclesApi } from '../../api';
import type { Vehicle, VehiclePhoto, VehiclePhotoGroup } from '../../types';
import { PHOTO_GROUPS } from '../../vehiclePhotos';
import { physicalStatusLabel } from '../../vehicleStatus';

// Các trạng thái được đổi tay; còn lại do biên bản giao xe, lịch bảo dưỡng hoặc biên bản với chủ xe đặt
const MANUAL_STATUS: Record<string, number> = { Available: 1, UnderRepair: 4, Decommissioned: 5 };
const MAX_PHOTOS = 20;
const isSample = (url: string) => url.includes('images.unsplash.com');
const options = (values: string[]) => values.map((value) => ({ value }));

/** Ảnh có blob là ảnh mới chưa lưu */
type Photo = VehiclePhoto & { blob?: Blob };

const emptyForm = {
  licensePlate: '89A-', make: 'Toyota', model: '', year: new Date().getFullYear() as number | null, color: '', seats: 5 as number | null,
  transmission: 'Tự động', fuelType: 'Xăng', currentOdometerKm: null as number | null, fuelLevelPercent: 100 as number | null,
  dailyRate: 900_000 as number | null, requiredDeposit: 15_000_000 as number | null,
  physicalStatus: 'Available' as string, description: '', features: [] as string[],
};
type Form = typeof emptyForm;

const parseFeatures = (json?: string): string[] => {
  try {
    const list = JSON.parse(json || '[]');
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
};

const toForm = (v: Vehicle): Form => ({
  licensePlate: v.licensePlate, make: v.make, model: v.model, year: v.year, color: v.color ?? '', seats: v.seats,
  transmission: v.transmission, fuelType: v.fuelType, currentOdometerKm: v.currentOdometerKm, fuelLevelPercent: v.fuelLevelPercent,
  dailyRate: v.dailyRate, requiredDeposit: v.requiredDeposit, physicalStatus: v.physicalStatus,
  description: v.description ?? '', features: parseFeatures(v.featuresJson),
});

/** Ảnh bìa là ảnh đầu danh sách và không được là ảnh vết trầy xước */
const coverFirst = (list: Photo[]) => {
  const cover = list.find((p) => p.group !== 'damage');
  return cover && list[0].group === 'damage' ? [cover, ...list.filter((p) => p !== cover)] : list;
};

/** Thu ảnh về tối đa 1600px trước khi gửi: trang khách tải nhanh và không lộ toạ độ chụp trong tệp gốc */
const shrink = async (file: File): Promise<Blob> => {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.85));
};

const Field: React.FC<{ id: string; label: string; children: React.ReactNode }> = ({ id, label, children }) => (
  <div>
    <label htmlFor={id} className="block font-medium text-stone-700 mb-1">{label}</label>
    {children}
  </div>
);

interface Props {
  open: boolean;
  /** null là thêm xe mới */
  vehicle: Vehicle | null;
  isAdmin: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export const VehicleFormModal: React.FC<Props> = ({ open, vehicle, isAdmin, onClose, onSaved }) => {
  const [form, setForm] = useState<Form>(emptyForm);
  const [base, setBase] = useState<Form | null>(null);
  const [targetId, setTargetId] = useState<number | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [photosChanged, setPhotosChanged] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const addTo = useRef<VehiclePhotoGroup>('exterior');

  useEffect(() => {
    if (!open) return;
    const start = vehicle ? toForm(vehicle) : emptyForm;
    setForm(start);
    setBase(vehicle ? start : null);
    setTargetId(vehicle?.id ?? null);
    setPhotos(vehicle?.photos ?? []);
    setPhotosChanged(false);
    setReason('');
  }, [open, vehicle]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const isPartner = vehicle?.ownershipType === 'Partner';
  // Thông tin nhận dạng của xe ký gửi nằm trong hợp đồng đã ký với chủ xe
  const lockIdentity = !!vehicle && (!isAdmin || isPartner);
  const changed = <K extends keyof Form>(key: K) => !!base && form[key] !== base[key];
  const needsReason = !!base && (changed('dailyRate') || changed('requiredDeposit') || changed('physicalStatus') || changed('licensePlate')
    || (form.currentOdometerKm ?? 0) < (base.currentOdometerKm ?? 0));

  const changePhotos = (next: (list: Photo[]) => Photo[]) => {
    setPhotos(next);
    setPhotosChanged(true);
  };

  const addFiles = async (files: File[]) => {
    const kept = photos.filter((p) => !isSample(p.url));
    const room = MAX_PHOTOS - kept.length;
    if (files.length > room) message.warning(`Mỗi xe tối đa ${MAX_PHOTOS} ảnh, chỉ thêm ${room} ảnh đầu.`);
    const added: Photo[] = [];
    const group = addTo.current;
    for (const file of files.slice(0, room)) {
      try {
        const blob = await shrink(file);
        added.push({ url: URL.createObjectURL(blob), group, blob });
      } catch {
        message.error(`Không đọc được ảnh ${file.name}. Dùng ảnh JPG, PNG hoặc WebP.`);
      }
    }
    if (added.length > 0) changePhotos((list) => coverFirst([...list.filter((p) => !isSample(p.url)), ...added]));
  };

  const submit = async () => {
    if (photosChanged && photos[0]?.group === 'damage') {
      message.error('Thêm ít nhất một ảnh ngoại thất hoặc nội thất để làm ảnh bìa.');
      return;
    }
    if (!form.licensePlate.trim() || !form.make.trim() || !form.model.trim() || !form.color.trim() || !form.transmission.trim() || !form.fuelType.trim()) {
      message.error('Nhập đủ biển số, hãng, dòng xe, màu, hộp số và nhiên liệu.');
      return;
    }
    if ([form.year, form.seats, form.currentOdometerKm, form.fuelLevelPercent, form.dailyRate, form.requiredDeposit].some((n) => n == null)) {
      message.error('Nhập đủ năm sản xuất, số chỗ, số km, mức nhiên liệu, giá thuê và tiền cọc.');
      return;
    }
    if (needsReason && reason.trim().length < 5) {
      message.error('Nhập lý do thay đổi (ít nhất 5 ký tự).');
      return;
    }
    setSaving(true);
    let id = targetId;
    let infoSaved = false;
    try {
      if (id == null) {
        const { physicalStatus: _status, ...dto } = form;
        id = (await vehiclesApi.create({ ...dto, ownershipType: 1 })).data.id as number;
        infoSaved = true;
        // Nếu bước tải ảnh lỗi, bấm Lưu lần nữa sẽ không tạo trùng xe
        setTargetId(id);
        setBase(form);
      } else if (base) {
        // Chỉ gửi phần đã đổi, để sửa một mục không kéo theo mục khác
        const dto: Record<string, unknown> = {};
        (Object.keys(form) as (keyof Form)[]).forEach((k) => {
          if (JSON.stringify(form[k]) !== JSON.stringify(base[k])) dto[k] = k === 'physicalStatus' ? MANUAL_STATUS[form.physicalStatus] : form[k];
        });
        if (Object.keys(dto).length > 0) {
          await vehiclesApi.update(id, { ...dto, changeReason: reason.trim() || undefined });
          infoSaved = true;
          setBase(form);
        }
      }
      if (photosChanged) await vehiclesApi.savePhotos(id!, photos);
      message.success(vehicle ? 'Đã lưu thông tin xe.' : 'Đã thêm xe.');
      onSaved();
      onClose();
    } catch (err: any) {
      const why = err.response?.data?.message || 'Không lưu được. Thử lại sau.';
      message.error(infoSaved ? `Thông tin xe đã lưu nhưng ảnh thì chưa: ${why}` : why);
      if (infoSaved) onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={vehicle ? `Sửa xe ${vehicle.make} ${vehicle.model} (${vehicle.licensePlate})` : 'Thêm xe của cơ sở'}
      open={open} onCancel={onClose} onOk={submit} confirmLoading={saving} okText="Lưu" cancelText="Đóng" width={720}
    >
      <div className="space-y-4 py-2 text-sm">
        <section aria-labelledby="vf-photos" className="space-y-3">
          <div>
            <h3 id="vf-photos" className="font-medium text-stone-900">Ảnh chi tiết ({photos.length}/{MAX_PHOTOS})</h3>
            <p className="text-xs text-stone-500">Khách xem các ảnh này trước khi đặt và trước khi nhận xe. Che giấy tờ, người trong ảnh nếu có.</p>
            {photos.some((p) => isSample(p.url)) && <p className="mt-1 text-xs text-stone-500">Ảnh đang có là ảnh mẫu, sẽ được thay khi bạn thêm ảnh thật.</p>}
          </div>
          <input ref={fileInput} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Chọn ảnh xe"
            onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; addFiles(files); }} />
          {PHOTO_GROUPS.map((g) => (
            <div key={g.key} className="border-t border-stone-200 pt-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-medium text-stone-800">{g.label}</h4>
                  <p className="text-xs text-stone-500">{g.hint}</p>
                </div>
                <Button size="small" icon={<ImagePlus className="w-4 h-4" />} disabled={saving} aria-label={`Thêm ảnh ${g.label}`}
                  onClick={() => { addTo.current = g.key; fileInput.current?.click(); }}>Thêm ảnh</Button>
              </div>
              <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-2">
                {photos.filter((p) => p.group === g.key).map((p) => (
                  <li key={p.url}>
                    <img src={photoUrl(p.url)} alt={p.note || g.label} className="w-full h-24 object-cover rounded-lg border border-stone-200" />
                    <Input size="small" className="mt-1" maxLength={120} aria-label="Ghi chú ảnh" placeholder={g.key === 'damage' ? 'Vd: xước nhẹ cản sau' : 'Ghi chú'} value={p.note ?? ''}
                      onChange={(e) => changePhotos((l) => l.map((x) => (x.url === p.url ? { ...x, note: e.target.value } : x)))} />
                    <div className="flex items-center justify-between mt-1 text-xs">
                      {p.url === photos[0].url
                        ? <span className="text-stone-600">Ảnh bìa</span>
                        : g.key !== 'damage' ? <button type="button" className="text-brand-700 hover:underline" onClick={() => changePhotos((l) => [p, ...l.filter((x) => x !== p)])}>Đặt làm bìa</button> : <span />}
                      {photos.length > 1 && <button type="button" className="text-red-700 hover:underline" aria-label="Xoá ảnh" onClick={() => changePhotos((l) => coverFirst(l.filter((x) => x !== p)))}>Xoá</button>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        {lockIdentity && (
          <p className="text-xs text-stone-500">
            {isPartner ? 'Biển số, hãng, dòng xe, năm, màu, số chỗ, hộp số và nhiên liệu theo hợp đồng đã ký với chủ xe nên không sửa tại đây.' : 'Chỉ quản trị viên sửa được thông tin nhận dạng, giá thuê và tiền cọc.'}
          </p>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field id="vf-plate" label="Biển số"><Input id="vf-plate" maxLength={20} disabled={lockIdentity} value={form.licensePlate} onChange={(e) => set('licensePlate', e.target.value)} /></Field>
          <Field id="vf-make" label="Hãng xe"><AutoComplete id="vf-make" className="w-full" disabled={lockIdentity} value={form.make} onChange={(v) => set('make', v ?? '')} options={options(['Toyota', 'Hyundai', 'Honda', 'Mazda', 'Kia', 'Ford', 'Mitsubishi', 'VinFast'])} /></Field>
          <Field id="vf-model" label="Dòng xe"><Input id="vf-model" maxLength={50} disabled={lockIdentity} value={form.model} onChange={(e) => set('model', e.target.value)} /></Field>
          <Field id="vf-year" label="Năm sản xuất"><InputNumber id="vf-year" className="w-full" disabled={lockIdentity} value={form.year} onChange={(v) => set('year', v)} /></Field>
          <Field id="vf-color" label="Màu xe"><Input id="vf-color" maxLength={30} disabled={lockIdentity} value={form.color} onChange={(e) => set('color', e.target.value)} /></Field>
          <Field id="vf-seats" label="Số chỗ"><InputNumber id="vf-seats" className="w-full" min={2} max={50} disabled={lockIdentity} value={form.seats} onChange={(v) => set('seats', v)} /></Field>
          <Field id="vf-trans" label="Hộp số"><AutoComplete id="vf-trans" className="w-full" disabled={lockIdentity} value={form.transmission} onChange={(v) => set('transmission', v ?? '')} options={options(['Tự động', 'Tự động (CVT)', 'Số sàn'])} /></Field>
          <Field id="vf-fuel" label="Nhiên liệu"><Select id="vf-fuel" className="w-full" disabled={lockIdentity} value={form.fuelType} onChange={(v) => set('fuelType', v)} options={options(['Xăng', 'Dầu (Diesel)', 'Điện', 'Hybrid'])} /></Field>
          <Field id="vf-level" label="Mức nhiên liệu (%)"><InputNumber id="vf-level" className="w-full" min={0} max={100} value={form.fuelLevelPercent} onChange={(v) => set('fuelLevelPercent', v)} /></Field>
          <Field id="vf-odo" label="Số km hiện tại"><InputNumber id="vf-odo" className="w-full" min={0} value={form.currentOdometerKm} onChange={(v) => set('currentOdometerKm', v)} /></Field>
          <Field id="vf-rate" label="Giá thuê (đ/ngày)"><InputNumber id="vf-rate" className="w-full" min={0} step={10000} disabled={!isAdmin} value={form.dailyRate} onChange={(v) => set('dailyRate', v)} /></Field>
          <Field id="vf-deposit" label="Tiền cọc (đ)"><InputNumber id="vf-deposit" className="w-full" min={0} step={500000} disabled={!isAdmin} value={form.requiredDeposit} onChange={(v) => set('requiredDeposit', v)} /></Field>
        </div>
        {isPartner && <p className="text-xs text-stone-500">Giá xe ký gửi phải nằm trong biên độ Phụ lục 02 đã ký với chủ xe.</p>}

        {vehicle && (
          <Field id="vf-status" label="Trạng thái xe">
            <Select id="vf-status" className="w-full" value={form.physicalStatus} onChange={(v) => set('physicalStatus', v)}
              options={[...new Set([vehicle.physicalStatus as string, ...Object.keys(MANUAL_STATUS)])]
                .filter((s) => s === vehicle.physicalStatus || s !== 'Decommissioned' || isAdmin)
                .map((s) => ({ value: s, label: physicalStatusLabel(s) }))} />
            <p className="mt-1 text-xs text-stone-500">Đưa xe đi bảo dưỡng ở mục Bảo trì. Giao và nhận xe ở mục Giao nhận xe.</p>
          </Field>
        )}
        <Field id="vf-features" label="Tiện nghi (gõ rồi nhấn Enter)">
          <Select id="vf-features" mode="tags" className="w-full" maxCount={12} value={form.features} onChange={(v) => set('features', v)}
            options={options(['Camera lùi', 'Camera 360', 'Cảm biến lùi', 'Cửa sổ trời', 'Apple CarPlay / Android Auto', 'Thu phí tự động ETC'])} />
        </Field>
        <Field id="vf-desc" label="Mô tả cho khách">
          <Input.TextArea id="vf-desc" rows={3} maxLength={1000} value={form.description} onChange={(e) => set('description', e.target.value)} />
        </Field>
        {needsReason && (
          <Field id="vf-reason" label="Lý do thay đổi (ít nhất 5 ký tự)">
            <Input id="vf-reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
      </div>
    </Modal>
  );
};
