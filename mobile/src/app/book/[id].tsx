import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { rentalsApi } from '@/api';
import { money, toApi, vn } from '@/lib/format';
import { ADD_ON_PER_DAY, DELIVERY_AREAS, deliveryFee, KM_PACKAGES, quote } from '@/lib/pricing';
import { LICENCE_STATUS, vehicleName } from '@/lib/rental';
import { checkText } from '@/lib/validate';
import { useAuth } from '@/state/auth';
import { useAction, useBlocked, useVehicle } from '@/state/queries';
import { useTripSearch } from '@/state/search';
import { Button, Card, CheckRow, Choice, defaultRange, Divider, Field, FormError, Notice, QueryView, RangeSheet, rangeProblem, Row, Screen, Section, Txt, type Range } from '@/ui';

export default function BookScreen() {
  const params = useLocalSearchParams<{ id: string; start?: string; end?: string }>();
  const id = Number(params.id);
  const router = useRouter();
  const { user } = useAuth();
  const vehicle = useVehicle(id);
  const blocked = useBlocked(id);
  const { busy, error, setError, run } = useAction();
  const chosen = useTripSearch();
  const [range, setRange] = useState<Range>(() => (params.start && params.end ? { start: vn(params.start), end: vn(params.end) } : defaultRange()));
  const [picking, setPicking] = useState(false);
  const [deliver, setDeliver] = useState<'SelfPickup' | 'DoorDelivery'>(chosen.area ? 'DoorDelivery' : 'SelfPickup');
  const [area, setArea] = useState<string | null>(chosen.area);
  const [address, setAddress] = useState('');
  const [insurance, setInsurance] = useState(false);
  const [childSeat, setChildSeat] = useState(false);
  const [extraKm, setExtraKm] = useState(0);
  const [notes, setNotes] = useState('');
  const [agreed, setAgreed] = useState(false);

  const door = deliver === 'DoorDelivery';
  const km = door ? DELIVERY_AREAS.find((a) => a.name === area)?.km ?? 0 : 0;
  const timeProblem = rangeProblem(range, blocked.data);

  const submit = async () => {
    const problem = timeProblem
      ?? (door && !area ? 'Chọn khu vực giao xe.' : null)
      ?? (door ? checkText(10, 200, 'Địa chỉ giao xe')(address) : null)
      ?? (agreed ? null : 'Đọc và đồng ý điều kiện thuê trước khi gửi.');
    if (problem) { setError(problem); return; }
    let rentalId = 0;
    const ok = await run(async () => {
      const res = await rentalsApi.create({
        vehicleId: id, startDate: toApi(range.start), endDate: toApi(range.end), deliveryMethod: deliver, deliveryAddress: door ? `${address.trim()}, ${area}` : undefined, deliveryDistanceKm: km,
        customerNotes: notes.trim() || undefined, addOnPassengerInsurance: insurance, addOnChildSeat: childSeat, addOnExtendedDistanceKm: extraKm,
      });
      rentalId = res.rentalId;
    }, 'Đã gửi yêu cầu đặt xe');
    if (ok) { router.dismissAll(); router.push({ pathname: '/trip/[id]', params: { id: rentalId } }); }
  };

  return (
    <QueryView query={vehicle}>
      {(car) => {
        const q = quote(car, range.start.valueOf(), range.end.valueOf(), { deliveryKm: km, insurance, childSeat, extraKm });
        const licence = user?.drivingLicenseStatus ?? 'None';
        return (
          <Screen footer={<><FormError text={error} /><Button title={`Gửi yêu cầu, ${money(q.total)}`} busy={busy} onPress={submit} /></>}>
            <Section title={vehicleName(car)}>
              <Card>
                <Row label="Nhận xe" value={range.start.format('HH:mm, DD/MM/YYYY')} />
                <Row label="Trả xe" value={range.end.format('HH:mm, DD/MM/YYYY')} />
                <FormError text={timeProblem} />
                <Button title="Đổi thời gian" kind="secondary" compact onPress={() => setPicking(true)} />
              </Card>
            </Section>
            <Section title="Nhận xe ở đâu">
              <Choice options={[{ value: 'SelfPickup', label: 'Tự đến cơ sở, miễn phí' }, { value: 'DoorDelivery', label: 'Giao tận nơi' }]} value={deliver} onChange={setDeliver} />
              {door ? (
                <>
                  <Choice label="Khu vực" options={DELIVERY_AREAS.map((a) => ({ value: a.name, label: `${a.name}, ${money(deliveryFee(a.km))}` }))} value={area} onChange={setArea} />
                  {area ? <Txt v="small">{DELIVERY_AREAS.find((a) => a.name === area)?.note}. Nhân viên xác nhận lại khoảng cách khi duyệt đơn.</Txt> : null}
                  <Field label="Địa chỉ cụ thể" value={address} onChangeText={setAddress} maxLength={200} multiline autoComplete="street-address" />
                </>
              ) : null}
            </Section>
            <Section title="Dịch vụ thêm">
              <Card style={{ gap: 4 }}>
                <CheckRow checked={insurance} onChange={setInsurance} sub={`${money(ADD_ON_PER_DAY)} mỗi ngày`}>Bảo hiểm người ngồi trên xe</CheckRow>
                <CheckRow checked={childSeat} onChange={setChildSeat} sub={`${money(ADD_ON_PER_DAY)} mỗi ngày`}>Ghế trẻ em</CheckRow>
              </Card>
              <Choice label="Mua thêm quãng đường cho cả chuyến" options={KM_PACKAGES.map((p) => ({ value: p.km, label: p.km ? `${p.km} km, ${money(p.price)}` : 'Không mua' }))} value={extraKm} onChange={setExtraKm} />
            </Section>
            <Field label="Lời nhắn cho cơ sở (không bắt buộc)" value={notes} onChangeText={setNotes} multiline maxLength={500} />
            <Section title="Chi phí">
              <Card>
                <Row label={`Thuê ${q.days} ngày × ${money(car.dailyRate)}`} value={money(q.base)} />
                {q.delivery ? <Row label="Giao xe tận nơi" value={money(q.delivery)} /> : null}
                {q.insurance ? <Row label="Bảo hiểm người ngồi" value={money(q.insurance)} /> : null}
                {q.childSeat ? <Row label="Ghế trẻ em" value={money(q.childSeat)} /> : null}
                {q.extraKm ? <Row label={`Thêm ${extraKm} km`} value={money(q.extraKm)} /> : null}
                <Divider />
                <Row label="Tiền thuê, trả khi nhận xe" value={money(q.total)} strong />
                <Row label="Tiền cọc, chuyển sau khi ký hợp đồng" value={money(q.deposit)} />
                <Txt v="small">Cọc được hoàn sau khi trả xe, trừ phụ phí nếu có. Cơ sở xác nhận đơn và số tiền cuối cùng trước khi bạn nhận xe.</Txt>
              </Card>
            </Section>
            {licence !== 'Verified' ? (
              <Notice tone="warn" title={`Giấy phép lái xe: ${LICENCE_STATUS[licence].label.toLowerCase()}`} action={licence === 'Pending' ? undefined : <Button title="Gửi giấy phép lái xe" kind="secondary" compact onPress={() => router.push('/account/licence')} />}>
                Bạn vẫn gửi được yêu cầu. Cần gửi ảnh giấy phép trước khi ký hợp đồng và được duyệt trước khi nhận xe.
              </Notice>
            ) : null}
            <CheckRow checked={agreed} onChange={setAgreed}>Tôi từ 18 tuổi, có giấy phép lái xe còn hạn và đồng ý điều kiện thuê, chính sách cọc và huỷ đơn</CheckRow>
            <Button title="Đọc điều kiện thuê" kind="quiet" onPress={() => router.push('/account/privacy')} />
            <RangeSheet visible={picking} value={range} onClose={() => setPicking(false)} onApply={setRange} blocked={blocked.data} />
          </Screen>
        );
      }}
    </QueryView>
  );
}
