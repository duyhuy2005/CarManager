import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { rentalsApi, type Rental } from '@/api';
import { HandoverView } from '@/features/rentalParts';
import { AngleGrid, anglePaths, FuelStepper, photoProblem, sameName, usePhotoUploads, type Slots } from '@/features/staff/handover';
import { money, number } from '@/lib/format';
import { customerName, handover, rentalPlate, rentalVehicle, rentDue } from '@/lib/rental';
import { checkText } from '@/lib/validate';
import { useDraft } from '@/state/draft';
import { useAction, useRental } from '@/state/queries';
import { Button, Card, CheckRow, confirm, Field, FormError, Loading, Notice, NumberField, QueryView, Row, Screen, Section, Txt } from '@/ui';

const ACCESSORIES = 'Bản sao đăng ký xe, đăng kiểm, bảo hiểm; lốp dự phòng, kích, bộ sơ cứu';

export default function DeliverScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const query = useRental(id);
  return <QueryView query={query}>{(r) => (r.status !== 'Deposited' ? <Screen><Notice tone="info">Đơn này không còn ở bước giao xe.</Notice></Screen> : handover(r, 'Delivery') ? <Activate rental={r} /> : <Create rental={r} />)}</QueryView>;
}

function Create({ rental: r }: { rental: Rental }) {
  const router = useRouter();
  const { busy, error, setError, run } = useAction();
  const base = r.vehicleOdometerKm ?? r.vehicle?.currentOdometerKm ?? 0;
  const { value: form, setValue, ready, discard } = useDraft(`deliver-${r.id}`, {
    odo: null as number | null, fuel: r.lastVehicleReturn?.fuelLevelPercent ?? r.vehicle?.fuelLevelPercent ?? 100, note: '', accessories: r.lastVehicleAccessories ?? ACCESSORIES, photos: {} as Slots,
  });
  const setForm: typeof setValue = useCallback((next) => { setError(null); setValue(next); }, [setError, setValue]);
  const upload = usePhotoUploads(r.id, setForm);
  if (!ready) return <Loading />;

  const send = async () => {
    const problem = photoProblem(form.photos)
      ?? (form.odo === null ? 'Nhập số km trên đồng hồ.' : form.odo < base || form.odo > base + 500 ? `Số km phải từ ${number(base)} đến ${number(base + 500)}.` : null)
      ?? checkText(10, 900, 'Tình trạng xe')(form.note);
    if (problem) { setError(problem); return; }
    if (!(await confirm({ title: 'Gửi biên bản cho khách?', body: 'Biên bản được khoá sau khi gửi. Khách kiểm tra rồi xác nhận nhận xe.', action: 'Gửi biên bản' }))) return;
    const ok = await run(async () => {
      await rentalsApi.handoverDelivery(r.id, {
        ...anglePaths(form.photos), recipientName: customerName(r), recipientPhone: r.customer?.phoneNumber, odometerKm: form.odo, fuelLevelPercent: form.fuel,
        vehicleConditionNote: form.note.trim(), includedAccessories: form.accessories.trim(), autoActivate: false,
      });
      await discard();
    }, 'Đã gửi biên bản cho khách');
    if (ok) router.back();
  };
  return (
    <Screen footer={<><FormError text={error} /><Button title="Gửi biên bản cho khách" busy={busy} onPress={send} /></>}>
      <Card>
        <Txt v="name">{rentalVehicle(r)} · {rentalPlate(r)}</Txt>
        <Row label="Người nhận" value={customerName(r)} />
        <Row label="Số km lần trước" value={`${number(base)} km`} />
        {rentDue(r) ? <Notice tone="warn">{`Còn ${money(rentDue(r))} tiền thuê. Thu xong khách mới xác nhận nhận xe được.`}</Notice> : null}
      </Card>
      <Section title="Ảnh hiện trạng"><AngleGrid photos={form.photos} upload={upload} /></Section>
      <Section title="Số liệu">
        <NumberField label="Số km trên đồng hồ" suffix="km" value={form.odo} onChange={(odo) => setForm((f) => ({ ...f, odo }))} hint="Đọc trên xe, không chép số cũ" />
        <FuelStepper value={form.fuel} onChange={(fuel) => setForm((f) => ({ ...f, fuel }))} />
        <Field label="Tình trạng xe" hint="Ghi cả vết xước cũ, vị trí và độ dài. Từ 10 ký tự" value={form.note} onChangeText={(note) => setForm((f) => ({ ...f, note }))} multiline maxLength={900} />
        <Field label="Phụ kiện và giấy tờ kèm xe" value={form.accessories} onChangeText={(accessories) => setForm((f) => ({ ...f, accessories }))} multiline maxLength={900} />
      </Section>
    </Screen>
  );
}

/** Khách không dùng điện thoại: ký biên bản giấy, nhân viên giao xe tại chỗ theo đúng biên bản đã gửi */
function Activate({ rental: r }: { rental: Rental }) {
  const router = useRouter();
  const { busy, error, setError, run } = useAction();
  const [paper, setPaper] = useState(false);
  const [name, setName] = useState('');
  const due = rentDue(r);
  const send = async () => {
    const problem = due ? `Thu ${money(due)} tiền thuê trước khi giao xe.` : !paper ? 'Khách cần ký biên bản giấy trước.' : !sameName(name, customerName(r)) ? 'Tên người ký phải khớp họ tên khách trong đơn.' : null;
    if (problem) { setError(problem); return; }
    const ok = await run(() => rentalsApi.handoverDelivery(r.id, { odometerKm: null, fuelLevelPercent: null, vehicleConditionNote: '', autoActivate: true, customerSignedOnPaper: true, customerSignerName: name.trim() }), 'Đã giao xe');
    if (ok) router.back();
  };
  return (
    <Screen footer={<><FormError text={error} /><Button title="Giao xe" busy={busy} disabled={!paper} onPress={send} /></>}>
      <Notice tone="info" title="Đã gửi biên bản cho khách">Khách bấm xác nhận trên điện thoại là xong. Chỉ dùng phần dưới khi khách ký giấy tại chỗ.</Notice>
      <HandoverView rentalId={r.id} record={handover(r, 'Delivery')!} />
      <CheckRow checked={paper} onChange={setPaper}>Khách đã ký biên bản giấy và nhận chìa khoá</CheckRow>
      {paper ? <Field label="Họ tên người ký" hint={`Khớp với ${customerName(r)}`} value={name} onChangeText={setName} autoCapitalize="words" /> : null}
    </Screen>
  );
}
