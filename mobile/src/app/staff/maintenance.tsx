import { Plus, Wrench } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { vehiclesApi, type MaintenanceRow, type Vehicle } from '@/api';
import { matches, money, now, number, shortDateTime, toApi } from '@/lib/format';
import { MAINTENANCE_STATUS, MAINTENANCE_TYPES, vehicleName } from '@/lib/rental';
import { checkText } from '@/lib/validate';
import { useAction, useMaintenance, useVehicles } from '@/state/queries';
import { Badge, Button, Card, CheckRow, Choice, confirm, DateTimeField, Empty, Field, FilterBar, FormError, List, ListItem, NumberField, QueryView, Row, Screen, Sheet, Txt } from '@/ui';

export default function MaintenanceScreen() {
  const query = useMaintenance();
  const [tab, setTab] = useState<'open' | 'closed'>('open');
  const [adding, setAdding] = useState(false);
  return (
    <Screen onRefresh={query.refetch} footer={<Button title="Lên lịch bảo dưỡng" icon={Plus} onPress={() => setAdding(true)} />}>
      <QueryView query={query}>
        {(all) => {
          const open = all.filter((m) => m.status === 'Scheduled' || m.status === 'InProgress');
          const list = tab === 'open' ? open : all.filter((m) => m.status === 'Completed' || m.status === 'Cancelled');
          return (
            <View style={{ gap: 12, flexGrow: 1 }}>
              <FilterBar options={[{ value: 'open', label: 'Đang theo dõi', count: open.length }, { value: 'closed', label: 'Đã đóng' }]} value={tab} onChange={setTab} />
              {list.length ? list.map((m) => <Item key={m.id} row={m} />) : <Empty icon={Wrench} title={tab === 'open' ? 'Không có xe chờ bảo dưỡng' : 'Chưa có lần nào'} />}
            </View>
          );
        }}
      </QueryView>
      {adding ? <AddForm onClose={() => setAdding(false)} /> : null}
    </Screen>
  );
}

function Item({ row: m }: { row: MaintenanceRow }) {
  const { busy, error, setError, run } = useAction();
  const [sheet, setSheet] = useState<'complete' | 'cancel' | null>(null);
  const [reason, setReason] = useState('');
  const start = async () => {
    if (await confirm({ title: 'Đưa xe vào xưởng?', body: `Xe ${m.licensePlate} tạm ngừng cho thuê đến khi làm xong.`, action: 'Bắt đầu' })) await run(() => vehiclesApi.startMaintenance(m.id), 'Đã bắt đầu');
  };
  const cancel = async () => {
    const problem = checkText(5, 500, 'Lý do')(reason);
    if (problem) { setError(problem); return; }
    if (await run(() => vehiclesApi.cancelMaintenance(m.id, reason.trim()), 'Đã huỷ lịch')) setSheet(null);
  };
  return (
    <Card>
      <Txt v="name">{m.vehicleName} · {m.licensePlate}</Txt>
      <Badge {...MAINTENANCE_STATUS[m.status]} />
      <Txt>{MAINTENANCE_TYPES.find((t) => t.key === m.blockType)?.label}: {m.reason}</Txt>
      <Row label="Thời gian" value={`${shortDateTime(m.startTime)} đến ${shortDateTime(m.endTime)}`} />
      {m.serviceProvider ? <Row label="Nơi làm" value={m.serviceProvider} /> : null}
      <Row label={m.status === 'Completed' ? 'Chi phí' : 'Dự kiến'} value={money(m.status === 'Completed' ? m.actualCost : m.estimatedCost)} />
      {sheet ? null : <FormError text={error} />}
      {m.status === 'Scheduled' ? <Button title="Bắt đầu" busy={busy} onPress={start} /> : null}
      {m.status === 'InProgress' ? <Button title="Ghi đã xong" onPress={() => setSheet('complete')} /> : null}
      {m.status === 'Scheduled' || m.status === 'InProgress' ? <Button title="Huỷ lịch" kind="danger" disabled={busy} onPress={() => { setError(null); setSheet('cancel'); }} /> : null}
      {sheet === 'complete' ? <CompleteForm row={m} onClose={() => setSheet(null)} /> : null}
      <Sheet visible={sheet === 'cancel'} title="Huỷ lịch bảo dưỡng" onClose={() => setSheet(null)}>
        <Field label="Lý do" value={reason} onChangeText={setReason} multiline maxLength={500} />
        <FormError text={error} />
        <Button title="Huỷ lịch" kind="danger" busy={busy} onPress={cancel} />
      </Sheet>
    </Card>
  );
}

function CompleteForm({ row: m, onClose }: { row: MaintenanceRow; onClose: () => void }) {
  const { busy, error, setError, run } = useAction();
  const current = useVehicles().data?.find((v) => v.id === m.vehicleId)?.currentOdometerKm;
  const [cost, setCost] = useState<number | null>(null);
  const [odo, setOdo] = useState<number | null>(null);
  const [invoice, setInvoice] = useState('');
  const [cash, setCash] = useState(false);
  const [note, setNote] = useState('');
  const submit = async () => {
    const problem = cost === null ? 'Nhập chi phí, bằng 0 nếu không mất tiền.' : odo === null ? 'Nhập số km trên đồng hồ.' : current !== undefined && odo < current ? `Số km không nhỏ hơn ${number(current)}.` : cost > 0 && invoice.trim().length < 3 ? 'Có chi phí thì nhập số hoá đơn hoặc phiếu thu.' : null;
    if (problem || cost === null || odo === null) { setError(problem); return; }
    if (await run(() => vehiclesApi.completeMaintenance(m.id, { actualCost: cost, odometerKm: odo, invoiceRef: invoice.trim() || undefined, note: note.trim() || undefined, paidByCash: cash && cost > 0 }), 'Xe đã sẵn sàng cho thuê')) onClose();
  };
  return (
    <Sheet visible title="Bảo dưỡng xong" onClose={onClose}>
      <NumberField label="Chi phí thực tế" suffix="đ" value={cost} onChange={setCost} />
      <NumberField label="Số km trên đồng hồ" suffix="km" value={odo} onChange={setOdo} hint={current === undefined ? undefined : `Lần trước ${number(current)} km`} />
      {cost ? <Field label="Số hoá đơn hoặc phiếu thu" value={invoice} onChangeText={setInvoice} maxLength={100} /> : null}
      {cost ? <CheckRow checked={cash} onChange={setCash}>Trả bằng tiền mặt trong quỹ</CheckRow> : null}
      <Field label="Đã làm những gì (không bắt buộc)" value={note} onChangeText={setNote} multiline maxLength={500} />
      <FormError text={error} />
      <Button title="Lưu và mở lại xe" busy={busy} onPress={submit} />
    </Sheet>
  );
}

function AddForm({ onClose }: { onClose: () => void }) {
  const { busy, error, setError, run } = useAction();
  const vehicles = useVehicles();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [search, setSearch] = useState('');
  const [type, setType] = useState(1);
  const [start, setStart] = useState(() => now().add(1, 'day').startOf('day').add(8, 'hour'));
  const [end, setEnd] = useState(() => now().add(1, 'day').startOf('day').add(17, 'hour'));
  const [reason, setReason] = useState('');
  const [provider, setProvider] = useState('');
  const [cost, setCost] = useState<number | null>(null);

  if (!vehicle) {
    return (
      <Sheet visible title="Chọn xe" onClose={onClose}>
        <Field label="Tìm xe" placeholder="Tên xe hoặc biển số" value={search} onChangeText={setSearch} autoCorrect={false} />
        <QueryView query={vehicles}>
          {(all) => <List>{all.filter((v) => matches(search, vehicleName(v), v.licensePlate)).map((v) => <ListItem key={v.id} title={vehicleName(v)} sub={v.licensePlate} onPress={() => setVehicle(v)} />)}</List>}
        </QueryView>
      </Sheet>
    );
  }
  const submit = async () => {
    const problem = !end.isAfter(start) ? 'Giờ xong phải sau giờ bắt đầu.' : checkText(5, 300, 'Nội dung')(reason);
    if (problem) { setError(problem); return; }
    if (await run(() => vehiclesApi.scheduleMaintenance(vehicle.id, { blockType: type, startTime: toApi(start), endTime: toApi(end), reason: reason.trim(), serviceProvider: provider.trim() || undefined, estimatedCost: cost ?? 0 }), 'Đã lên lịch bảo dưỡng')) onClose();
  };
  return (
    <Sheet visible title={`${vehicleName(vehicle)}, ${vehicle.licensePlate}`} onClose={onClose}>
      <Choice label="Loại việc" options={MAINTENANCE_TYPES} value={type} onChange={setType} />
      <DateTimeField label="Bắt đầu" value={start} onChange={setStart} min={now().subtract(1, 'hour')} max={now().add(365, 'day')} />
      <DateTimeField label="Dự kiến xong" value={end} onChange={setEnd} min={start} max={start.add(180, 'day')} />
      <Field label="Nội dung" placeholder="Thay dầu, lọc gió" value={reason} onChangeText={setReason} multiline maxLength={300} />
      <Field label="Nơi làm (không bắt buộc)" value={provider} onChangeText={setProvider} maxLength={150} />
      <NumberField label="Chi phí dự kiến" suffix="đ" value={cost} onChange={setCost} />
      <FormError text={error} />
      <Button title="Lên lịch" busy={busy} onPress={submit} />
      <Button title="Chọn xe khác" kind="quiet" onPress={() => setVehicle(null)} />
    </Sheet>
  );
}
