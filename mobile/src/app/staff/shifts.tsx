import { useRouter } from 'expo-router';
import { useState } from 'react';
import { shiftsApi, type ShiftHandover } from '@/api';
import { dateTime } from '@/lib/format';
import type { Tone } from '@/lib/rental';
import { checkText } from '@/lib/validate';
import { useAuth } from '@/state/auth';
import { useAction, useShiftPreview, useShifts } from '@/state/queries';
import { Badge, Button, Card, confirm, Divider, Field, FormError, Notice, QueryView, Row, Screen, Section, Sheet, Txt } from '@/ui';

const STATUS: Record<ShiftHandover['status'], { label: string; tone: Tone }> = {
  Pending: { label: 'Chờ nhận', tone: 'warn' }, Accepted: { label: 'Đã nhận', tone: 'good' }, Rejected: { label: 'Không nhận', tone: 'bad' }, Cancelled: { label: 'Đã huỷ', tone: 'neutral' },
};

export default function ShiftsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const preview = useShiftPreview();
  const list = useShifts();
  return (
    <Screen onRefresh={() => Promise.all([preview.refetch(), list.refetch()])}>
      <QueryView query={preview}>
        {(p) => (
          <Section title="Ca hiện tại">
            <Card>
              <Row label="Đơn bạn phụ trách" value={String(p.rentals.length)} />
              <Row label="Đơn chờ duyệt" value={String(p.summary.pendingConfirmation)} />
              <Row label="Xe quá hạn" value={String(p.summary.overdue)} tone={p.summary.overdue ? 'bad' : undefined} />
              <Row label="Giao hôm nay, nhận về hôm nay" value={`${p.summary.pickupsToday}, ${p.summary.returnsToday}`} />
              <Row label="Đơn chưa ai phụ trách" value={String(p.summary.unassigned)} />
              <Row label="Quỹ hôm nay" value={p.summary.cashClosed ? 'Đã chốt' : p.summary.cashTransactionsToday ? 'Chưa chốt' : 'Không thu chi'} />
              {p.pendingFromMe ? <Notice tone="info">{`Phiếu ${p.pendingFromMe.handoverCode} đang chờ ${p.pendingFromMe.toStaffName} nhận.`}</Notice> : <Button title="Lập phiếu giao ca" onPress={() => router.push('/staff/shift-new')} />}
            </Card>
          </Section>
        )}
      </QueryView>
      <Section title="Phiếu trong 30 ngày">
        <QueryView query={list}>
          {(rows) => rows.length ? [...rows].sort((a, b) => Number(b.status === 'Pending' && b.toStaffId === user?.id) - Number(a.status === 'Pending' && a.toStaffId === user?.id)).map((h) => <ShiftCard key={h.id} shift={h} />) : <Txt>Chưa có phiếu giao ca nào.</Txt>}
        </QueryView>
      </Section>
    </Screen>
  );
}

function ShiftCard({ shift: h }: { shift: ShiftHandover }) {
  const { user } = useAuth();
  const { busy, error, setError, run } = useAction();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const pending = h.status === 'Pending';

  const accept = async () => {
    if (await confirm({ title: 'Nhận ca này?', body: `${h.items.length} đơn chuyển sang bạn phụ trách. Kiểm tra chìa khoá và giấy tờ xe trước khi nhận.`, action: 'Nhận ca' })) await run(() => shiftsApi.accept(h.id), 'Đã nhận ca');
  };
  const reject = async () => {
    const problem = checkText(10, 500, 'Lý do')(note);
    if (problem) { setError(problem); return; }
    if (await run(() => shiftsApi.reject(h.id, note.trim()), 'Đã báo không nhận')) setRejecting(false);
  };
  const cancel = async () => {
    if (await confirm({ title: 'Huỷ phiếu giao ca?', body: 'Các đơn vẫn do bạn phụ trách.', action: 'Huỷ phiếu', danger: true })) await run(() => shiftsApi.cancel(h.id), 'Đã huỷ phiếu');
  };
  return (
    <Card>
      <Txt v="name">{h.fromStaffName} giao {h.toStaffName}</Txt>
      <Txt v="small">{h.handoverCode}, {dateTime(h.createdAt)}</Txt>
      <Badge {...STATUS[h.status]} />
      <Txt>{h.note}</Txt>
      {h.items.length ? <Divider /> : null}
      {h.items.map((i) => <Row key={i.rentalId} label={`${i.customerName}${i.note ? `\n${i.note}` : ''}`} value={i.vehiclePlate} />)}
      {h.responseNote ? <Txt v="small">Người nhận: {h.responseNote}</Txt> : null}
      {rejecting ? null : <FormError text={error} />}
      {pending && h.toStaffId === user?.id ? (
        <>
          <Button title="Nhận ca" busy={busy} onPress={accept} />
          <Button title="Không nhận" kind="danger" disabled={busy} onPress={() => { setError(null); setRejecting(true); }} />
        </>
      ) : null}
      {pending && h.fromStaffId === user?.id ? <Button title="Huỷ phiếu" kind="danger" busy={busy} onPress={cancel} /> : null}
      <Sheet visible={rejecting} title="Không nhận ca" onClose={() => setRejecting(false)}>
        <Field label="Lý do" placeholder="Thiếu chìa khoá xe 89A-123.45" value={note} onChangeText={setNote} multiline maxLength={500} />
        <FormError text={error} />
        <Button title="Gửi" kind="danger" busy={busy} onPress={reject} />
      </Sheet>
    </Card>
  );
}
