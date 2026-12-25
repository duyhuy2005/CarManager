import { useRouter } from 'expo-router';
import { useState } from 'react';
import { shiftsApi } from '@/api';
import { shortDateTime } from '@/lib/format';
import { RENTAL_STATUS } from '@/lib/rental';
import { checkText } from '@/lib/validate';
import { useAction, useShiftPreview } from '@/state/queries';
import { Button, Card, CheckRow, Choice, Field, FormError, Notice, QueryView, Screen, Section, Txt } from '@/ui';

export default function ShiftNewScreen() {
  const router = useRouter();
  const preview = useShiftPreview();
  const { busy, error, setError, run } = useAction();
  const [to, setTo] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [skipped, setSkipped] = useState<number[]>([]);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const rentals = preview.data?.rentals ?? [];

  const submit = async () => {
    const problem = to ? checkText(10, 1000, 'Nội dung bàn giao')(note) : 'Chọn người nhận ca.';
    if (problem || !to) { setError(problem); return; }
    const items = rentals.filter((r) => !skipped.includes(r.id)).map((r) => ({ rentalId: r.id, note: notes[r.id]?.trim() || undefined }));
    if (await run(() => shiftsApi.create({ toStaffId: to, note: note.trim(), items }), 'Đã gửi phiếu giao ca')) router.back();
  };
  return (
    <Screen footer={<><FormError text={error} /><Button title="Gửi phiếu giao ca" busy={busy} onPress={submit} /></>}>
      <QueryView query={preview}>
        {(p) => (
          <>
            {p.summary.cashTransactionsToday && !p.summary.cashClosed ? <Notice tone="warn">Bạn có thu chi hôm nay nhưng chưa chốt quỹ. Nên chốt trước khi giao ca.</Notice> : null}
            <Choice label="Người nhận ca" options={p.receivers.map((x) => ({ value: x.id, label: x.role === 'Admin' ? `${x.fullName} (quản trị)` : x.fullName }))} value={to} onChange={setTo} />
            <Field label="Nội dung bàn giao" hint="Chìa khoá, giấy tờ, việc còn dở. Từ 10 ký tự" value={note} onChangeText={setNote} multiline maxLength={1000} />
            <Section title="Đơn bàn giao">
              {rentals.length ? rentals.map((r) => {
                const on = !skipped.includes(r.id);
                return (
                  <Card key={r.id}>
                    <CheckRow checked={on} onChange={() => setSkipped(on ? [...skipped, r.id] : skipped.filter((x) => x !== r.id))} sub={`${r.customerName}, ${RENTAL_STATUS[r.status].label.toLowerCase()}, trả ${shortDateTime(r.endDate)}`}>{r.vehiclePlate} · {r.bookingCode}</CheckRow>
                    {on ? <Field label="Lưu ý (không bắt buộc)" value={notes[r.id] ?? ''} onChangeText={(v) => setNotes({ ...notes, [r.id]: v })} maxLength={300} /> : null}
                  </Card>
                );
              }) : <Txt>Bạn không phụ trách đơn nào. Phiếu chỉ gồm nội dung bàn giao.</Txt>}
            </Section>
          </>
        )}
      </QueryView>
    </Screen>
  );
}
