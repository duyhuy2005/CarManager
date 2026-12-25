import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { rentalsApi, type CashClosing } from '@/api';
import { money, now, vn } from '@/lib/format';
import { PAYMENT_LABEL, TRANSACTION_LABEL, type Tone } from '@/lib/rental';
import { useAuth } from '@/state/auth';
import { useAction } from '@/state/queries';
import { Badge, Button, Card, Field, FormError, IconButton, Notice, NumberField, QueryView, Row, Screen, Section, Sheet, Txt } from '@/ui';

const STATUS: Record<CashClosing['status'], { label: string; tone: Tone }> = {
  Submitted: { label: 'Chờ quản trị xác nhận', tone: 'warn' }, Confirmed: { label: 'Đã xác nhận', tone: 'good' }, Reopened: { label: 'Mở lại, cần chốt lại', tone: 'bad' },
};
const dayText = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export default function CashScreen() {
  const { user, isAdmin } = useAuth();
  const [day, setDay] = useState(() => now().startOf('day'));
  const key = day.format('YYYY-MM-DD');
  const isToday = key === now().format('YYYY-MM-DD');
  const ledger = useQuery({ queryKey: ['cash-ledger', key], queryFn: () => rentalsApi.cashLedger(key) });
  const closings = useQuery({ queryKey: ['cash-closings'], queryFn: rentalsApi.cashClosings });
  const [closing, setClosing] = useState(false);

  return (
    <Screen onRefresh={() => Promise.all([ledger.refetch(), closings.refetch()])}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon={ChevronLeft} label="Ngày trước" onPress={() => setDay(day.subtract(1, 'day'))} />
        <Txt v="name" tabular>{isToday ? 'Hôm nay' : day.format('dddd')}, {day.format('DD/MM/YYYY')}</Txt>
        <IconButton icon={ChevronRight} label="Ngày sau" onPress={() => { if (!isToday) setDay(day.add(1, 'day')); }} />
      </View>
      <QueryView query={ledger}>
        {(l) => {
          const mine = l.byStaff.find((x) => x.recordedByStaffId === user?.id);
          const done = closings.data?.data.find((c) => c.staffId === user?.id && c.businessDate.slice(0, 10) === key && c.status !== 'Reopened');
          return (
            <>
              <Section title="Quỹ của tôi">
                <Card>
                  <Row label="Tiền mặt đang cầm" value={money(mine?.cashNet)} strong />
                  <Row label="Chuyển khoản đã ghi" value={money(mine?.transferNet)} />
                  <Row label="Số giao dịch" value={String(mine?.count ?? 0)} />
                  {done ? <Notice tone="good">{`Đã chốt quỹ ngày này, đếm được ${money(done.countedCash)}.`}</Notice> : mine ? <Button title="Chốt quỹ" onPress={() => setClosing(true)} /> : <Txt v="small">Bạn không thu chi trong ngày này.</Txt>}
                </Card>
              </Section>
              {isAdmin && l.byStaff.length ? (
                <Section title="Theo nhân viên"><Card>{l.byStaff.map((x) => <Row key={x.staffName} label={`${x.staffName}, ${x.count} giao dịch`} value={money(x.cashNet)} />)}</Card></Section>
              ) : null}
              <Section title="Giao dịch">
                {l.data.length ? (
                  <Card>{l.data.map((t) => (
                    <Row key={t.transactionCode} label={`${TRANSACTION_LABEL[t.type] ?? t.type}\n${vn(t.transactionTime).format('HH:mm')}, ${t.bookingCode}, ${(PAYMENT_LABEL[t.method] ?? '').toLowerCase()}`} value={money(t.signedAmount)} tone={t.signedAmount < 0 ? 'bad' : undefined} />
                  ))}</Card>
                ) : <Txt>Không có giao dịch trong ngày này.</Txt>}
              </Section>
              {closing ? <CloseForm date={key} expected={mine?.cashNet ?? 0} onClose={() => setClosing(false)} /> : null}
            </>
          );
        }}
      </QueryView>
      <Section title="Các lần chốt quỹ">
        <QueryView query={closings}>
          {(c) => (
            <>
              {c.unclosed.map((u) => <Notice key={`${u.staffId}${u.businessDate}`} tone="warn">{`${u.staffId === user?.id ? 'Bạn' : u.staffName} chưa chốt quỹ ngày ${dayText(u.businessDate)}.`}</Notice>)}
              {c.data.length ? c.data.map((x) => <ClosingCard key={x.id} closing={x} />) : <Txt>Chưa có lần chốt quỹ nào.</Txt>}
            </>
          )}
        </QueryView>
      </Section>
    </Screen>
  );
}

function CloseForm({ date, expected, onClose }: { date: string; expected: number; onClose: () => void }) {
  const { busy, error, setError, run } = useAction();
  const [counted, setCounted] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const difference = counted === null ? 0 : counted - expected;
  const submit = async () => {
    if (counted === null) { setError('Đếm tiền rồi nhập số thực có.'); return; }
    if (difference && note.trim().length < 10) { setError('Số tiền lệch thì ghi rõ lý do, từ 10 ký tự.'); return; }
    if (await run(() => rentalsApi.closeCash(date, counted, note.trim() || undefined), 'Đã chốt quỹ')) onClose();
  };
  return (
    <Sheet visible title={`Chốt quỹ ngày ${dayText(date)}`} onClose={onClose}>
      <Txt>Sau khi chốt, bạn không ghi thêm khoản tiền mặt nào cho ngày này.</Txt>
      <Row label="Theo sổ" value={money(expected)} />
      <NumberField label="Tiền mặt đếm được" suffix="đ" value={counted} onChange={setCounted} />
      {counted !== null ? <Row label={difference ? (difference > 0 ? 'Thừa' : 'Thiếu') : 'Khớp sổ'} value={money(Math.abs(difference))} strong tone={difference ? 'bad' : 'good'} /> : null}
      <Field label={difference ? 'Lý do lệch' : 'Ghi chú (không bắt buộc)'} value={note} onChangeText={setNote} multiline maxLength={500} />
      <FormError text={error} />
      <Button title="Chốt quỹ" busy={busy} onPress={submit} />
    </Sheet>
  );
}

function ClosingCard({ closing: c }: { closing: CashClosing }) {
  const { user, isAdmin } = useAuth();
  const { busy, error, setError, run } = useAction();
  const [form, setForm] = useState<'confirm' | 'reopen' | null>(null);
  const [note, setNote] = useState('');
  const open = (next: 'confirm' | 'reopen') => { setNote(''); setError(''); setForm(next); };
  const confirm = (text?: string) => run(() => rentalsApi.reviewClosing(c.id, 'confirm', text), 'Đã xác nhận chốt quỹ');
  const submit = async () => {
    const text = note.trim();
    if (text.length < 10) { setError(form === 'confirm' ? 'Ghi cách xử lý khoản lệch, từ 10 ký tự.' : 'Ghi lý do mở lại, từ 10 ký tự.'); return; }
    if (await (form === 'confirm' ? confirm(text) : run(() => rentalsApi.reviewClosing(c.id, 'reopen', text), 'Đã mở lại để chốt lại'))) setForm(null);
  };
  return (
    <Card>
      <Txt v="name">{c.staffName}, {dayText(c.businessDate)}</Txt>
      <Badge {...STATUS[c.status]} />
      <Row label="Theo sổ" value={money(c.expectedCash)} />
      <Row label="Đếm được" value={money(c.countedCash)} />
      {c.difference ? <Row label="Chênh lệch" value={money(c.difference)} tone="bad" /> : null}
      {c.note ? <Txt v="small">{c.note}</Txt> : null}
      {c.reviewNote ? <Txt v="small">Quản trị: {c.reviewNote}</Txt> : null}
      {form ? null : <FormError text={error} />}
      {isAdmin && c.status === 'Submitted' ? (
        c.staffId === user?.id ? <Txt v="small">Quản trị viên khác duyệt bản chốt này.</Txt> : (
          <>
            <Button title={c.difference ? 'Xử lý khoản lệch' : 'Đã nhận đủ tiền'} busy={busy && !form} onPress={() => (c.difference ? open('confirm') : confirm())} />
            <Button title="Mở lại" kind="secondary" disabled={busy} onPress={() => open('reopen')} />
          </>
        )
      ) : null}
      <Sheet visible={form !== null} title={form === 'confirm' ? 'Xác nhận quỹ bị lệch' : 'Mở lại lần chốt quỹ'} onClose={() => setForm(null)}>
        {form === 'confirm' ? <Row label="Chênh lệch" value={money(c.difference)} strong tone="bad" /> : null}
        <Field label={form === 'confirm' ? 'Cách xử lý' : 'Lý do'} hint={form === 'confirm' ? 'Ví dụ nhân viên nộp bù trong ngày' : undefined} value={note} onChangeText={setNote} multiline maxLength={500} />
        <FormError text={error} />
        <Button title={form === 'confirm' ? 'Xác nhận chốt quỹ' : 'Mở lại'} busy={busy} onPress={submit} />
      </Sheet>
    </Card>
  );
}
