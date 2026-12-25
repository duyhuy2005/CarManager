import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus, Trash2 } from 'lucide-react-native';
import { useCallback } from 'react';
import { rentalsApi, type FacilityPolicy, type Handover, type Rental } from '@/api';
import { PenaltyRows } from '@/features/rentalParts';
import { AngleGrid, anglePaths, FuelStepper, photoProblem, sameName, usePhotoUploads, type Slots } from '@/features/staff/handover';
import { dateTime, money, now, number } from '@/lib/format';
import { estimatePenalty } from '@/lib/pricing';
import { customerName, handover, isReturned, rentalPlate, rentalVehicle, rentDue } from '@/lib/rental';
import { checkText } from '@/lib/validate';
import { useAuth } from '@/state/auth';
import { useDraft } from '@/state/draft';
import { useAction, usePolicy, useRental, useRentalFees } from '@/state/queries';
import { Button, Card, CheckRow, Choice, confirm, Divider, Field, FormError, Loading, Notice, NumberField, PhotoSlot, QueryView, Row, Screen, Section, Txt } from '@/ui';

const QUOTE_FROM = 2_000_000;
const MAX_DAMAGES = 10;
interface Damage { id: string; description: string; cost: number | null; quoteRef: string }

export default function ReturnScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const query = useRental(id);
  const { query: policy } = usePolicy();
  // Phụ phí tính theo hợp đồng khách đã ký, không theo mức sửa sau đó
  const fees = useRentalFees(id);
  return (
    <QueryView query={query}>
      {(r) => {
        const delivery = handover(r, 'Delivery');
        if (r.status !== 'InProgress' || isReturned(r) || !delivery) return <Screen><Notice tone="info">Đơn này không ở bước nhận xe về.</Notice></Screen>;
        return <QueryView query={policy}>{(p) => <QueryView query={fees}>{(f) => <Form rental={r} delivery={delivery} policy={{ ...p, ...f }} />}</QueryView>}</QueryView>;
      }}
    </QueryView>
  );
}

function Form({ rental: r, delivery, policy: p }: { rental: Rental; delivery: Handover; policy: FacilityPolicy }) {
  const router = useRouter();
  const { isAdmin } = useAuth();
  const { busy, error, setError, run } = useAction();
  const { value: form, setValue, ready, discard } = useDraft(`return-${r.id}`, {
    odo: null as number | null, fuel: delivery.fuelLevelPercent, note: '', cleaning: 0, deodorize: false, damages: [] as Damage[], photos: {} as Slots, paper: false, signer: '',
  });
  const setForm: typeof setValue = useCallback((next) => { setError(null); setValue(next); }, [setError, setValue]);
  const upload = usePhotoUploads(r.id, setForm);
  if (!ready) return <Loading />;

  const maxOdo = delivery.odometerKm + Math.max(1000, r.rentalDays * 1500);
  const damage = form.damages.reduce((sum, d) => sum + (d.cost ?? 0), 0);
  const penalty = estimatePenalty(r, p, { deliveryOdo: delivery.odometerKm, deliveryFuel: delivery.fuelLevelPercent, odo: form.odo ?? delivery.odometerKm, fuel: form.fuel, atMs: now().valueOf(), cleaning: form.cleaning, deodorize: form.deodorize, damage });
  const balance = r.depositAmount - penalty.totalPenalty;
  const setDamage = (id: string, patch: Partial<Damage>) => setForm((f) => ({ ...f, damages: f.damages.map((d) => (d.id === id ? { ...d, ...patch } : d)) }));

  const check = (): string | null => {
    const photos = photoProblem(form.photos);
    if (photos) return photos;
    if (form.odo === null) return 'Nhập số km trên đồng hồ.';
    if (form.odo < delivery.odometerKm || form.odo > maxOdo) return `Số km phải từ ${number(delivery.odometerKm)} đến ${number(maxOdo)}.`;
    const note = checkText(10, 600, 'Tình trạng xe')(form.note);
    if (note) return note;
    if ((form.cleaning || form.deodorize) && !/bẩn|mùi/i.test(form.note)) return 'Có thu phí vệ sinh hoặc khử mùi thì ghi rõ xe bẩn hoặc ám mùi thế nào trong tình trạng xe.';
    for (const [i, d] of form.damages.entries()) {
      const at = `Hư hỏng ${i + 1}: `;
      const text = checkText(5, 500, 'mô tả')(d.description);
      if (text) return at + text;
      if (!d.cost) return `${at}nhập số tiền bồi thường.`;
      if (form.photos[d.id]?.status !== 'done') return `${at}cần một ảnh chụp vết hỏng.`;
      if (d.cost >= QUOTE_FROM && d.quoteRef.trim().length < 3) return `${at}từ ${money(QUOTE_FROM)} cần số báo giá của gara.`;
    }
    if (!isAdmin && p.damageStaffLimit && damage > p.damageStaffLimit) return `Bồi thường ${money(damage)} vượt hạn mức ${money(p.damageStaffLimit)} của nhân viên. Nhờ quản trị viên lập phiếu.`;
    if (form.paper && rentDue(r)) return `Thu ${money(rentDue(r))} tiền thuê trước khi quyết toán tại chỗ.`;
    if (form.paper && !sameName(form.signer, customerName(r))) return 'Tên người ký phải khớp họ tên khách trong đơn.';
    return null;
  };

  const send = async () => {
    const problem = check();
    if (problem) { setError(problem); return; }
    if (!(await confirm({
      title: form.paper ? 'Quyết toán tại chỗ?' : 'Gửi phiếu cho khách?',
      body: `Tổng phụ phí ${money(penalty.totalPenalty)}. ${balance >= 0 ? `Hoàn khách ${money(balance)}.` : `Khách trả thêm ${money(-balance)}.`} Phiếu được khoá sau khi gửi.`,
      action: form.paper ? 'Quyết toán' : 'Gửi phiếu',
    }))) return;
    const ok = await run(async () => {
      await rentalsApi.handoverReturn(r.id, {
        ...anglePaths(form.photos), odometerKm: form.odo, fuelLevelPercent: form.fuel, vehicleConditionNote: form.note.trim(), cleaningPenalty: form.cleaning, deodorize: form.deodorize,
        damages: form.damages.map((d) => ({ description: d.description.trim(), cost: d.cost ?? 0, photoPath: form.photos[d.id]?.path, quoteRef: d.quoteRef.trim() || undefined })),
        finalizeNow: form.paper, customerSignedOnPaper: form.paper || undefined, customerSignerName: form.paper ? form.signer.trim() : undefined,
      });
      await discard();
    }, form.paper ? 'Đã quyết toán' : 'Đã gửi phiếu nghiệm thu');
    if (ok) router.back();
  };

  return (
    <Screen footer={<><FormError text={error} /><Button title={form.paper ? 'Quyết toán tại chỗ' : 'Gửi phiếu cho khách'} busy={busy} onPress={send} /></>}>
      <Card>
        <Txt v="name">{rentalVehicle(r)} · {rentalPlate(r)}</Txt>
        <Row label="Khách" value={customerName(r)} />
        <Row label="Hẹn trả" value={dateTime(r.endDate)} tone={penalty.lateHours ? 'bad' : undefined} />
        <Row label="Lúc giao" value={`${number(delivery.odometerKm)} km, ${delivery.fuelLevelPercent}% nhiên liệu`} />
      </Card>
      <Section title="Ảnh hiện trạng"><AngleGrid photos={form.photos} upload={upload} /></Section>
      <Section title="Số liệu">
        <NumberField label="Số km trên đồng hồ" suffix="km" value={form.odo} onChange={(odo) => setForm((f) => ({ ...f, odo }))} />
        <FuelStepper value={form.fuel} onChange={(fuel) => setForm((f) => ({ ...f, fuel }))} />
        <Field label="Tình trạng xe" hint="So với biên bản lúc giao. Từ 10 ký tự" value={form.note} onChangeText={(note) => setForm((f) => ({ ...f, note }))} multiline maxLength={600} />
      </Section>
      <Section title="Vệ sinh">
        <Choice label="Phí vệ sinh" value={form.cleaning} onChange={(cleaning) => setForm((f) => ({ ...f, cleaning }))} options={[...new Set([0, p.cleaningFeeMin, Math.round((p.cleaningFeeMin + p.cleaningFeeMax) / 20_000) * 10_000, p.cleaningFeeMax])].map((v) => ({ value: v, label: v ? money(v) : 'Xe sạch' }))} />
        <CheckRow checked={form.deodorize} onChange={(deodorize) => setForm((f) => ({ ...f, deodorize }))} sub={money(p.deodorizeFee)}>Xe ám mùi, cần khử mùi</CheckRow>
      </Section>
      <Section title="Hư hỏng mới">
        {form.damages.map((d, i) => (
          <Card key={d.id} style={{ gap: 14 }}>
            <Row label={`Hư hỏng ${i + 1}`}><Button title="Bỏ" icon={Trash2} kind="quiet" compact onPress={() => setForm((f) => ({ ...f, damages: f.damages.filter((x) => x.id !== d.id) }))} /></Row>
            <Field label="Mô tả" placeholder="Xước 10 cm ở cửa sau bên phải" value={d.description} onChangeText={(description) => setDamage(d.id, { description })} maxLength={500} multiline />
            <NumberField label="Tiền bồi thường" suffix="đ" value={d.cost} onChange={(cost) => setDamage(d.id, { cost })} />
            {(d.cost ?? 0) >= QUOTE_FROM ? <Field label="Số báo giá của gara" value={d.quoteRef} onChangeText={(quoteRef) => setDamage(d.id, { quoteRef })} maxLength={100} /> : null}
            <PhotoSlot label="Vết hỏng" state={form.photos[d.id]} onPicked={(image) => void upload(d.id, image)} />
          </Card>
        ))}
        {form.damages.length < MAX_DAMAGES ? <Button title="Thêm hư hỏng" icon={Plus} kind="secondary" onPress={() => setForm((f) => ({ ...f, damages: [...f.damages, { id: `damage-${Date.now()}`, description: '', cost: null, quoteRef: '' }] }))} /> : null}
      </Section>
      <Section title="Tạm tính">
        <Card>
          <PenaltyRows penalty={penalty} />
          <Divider />
          <Row label="Tiền cọc" value={money(r.depositAmount)} />
          <Row label={balance >= 0 ? 'Hoàn khách' : 'Khách trả thêm'} value={money(Math.abs(balance))} strong tone={balance >= 0 ? 'good' : 'bad'} />
          <Txt v="small">Số chính thức do máy chủ tính theo giờ gửi phiếu.</Txt>
        </Card>
      </Section>
      <Section title="Khách ký ở đâu">
        <CheckRow checked={form.paper} onChange={(paper) => setForm((f) => ({ ...f, paper }))} sub="Bỏ trống thì khách xem và đồng ý trên điện thoại">Khách đã ký phiếu giấy, quyết toán ngay</CheckRow>
        {form.paper ? <Field label="Họ tên người ký" hint={`Khớp với ${customerName(r)}`} value={form.signer} onChangeText={(signer) => setForm((f) => ({ ...f, signer }))} autoCapitalize="words" /> : null}
      </Section>
    </Screen>
  );
}
