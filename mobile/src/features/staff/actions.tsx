import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { rentalsApi, type CancelPreview, type PayMethod, type Rental } from '@/api';
import { dateTime, money, now, shortDateTime, toApi, vn } from '@/lib/format';
import { CHANNELS, handover, canCancel, isDisputed, isOverdue, isReturned, isSigned, OUTCOMES, rentDue, extraOwed, refundOwed } from '@/lib/rental';
import { checkText } from '@/lib/validate';
import { useAuth } from '@/state/auth';
import { useAction } from '@/state/queries';
import { Button, Card, CheckRow, Choice, DateTimeField, Field, FormError, Notice, Row, Section, Sheet, Txt } from '@/ui';
import { SettlementCard } from '../rentalParts';

type Which = 'approve' | 'reject' | 'deposit' | 'badDeposit' | 'badRent' | 'reconcile' | 'Rent' | 'Refund' | 'Extra' | 'extend' | 'decline' | 'contact' | 'escalate' | 'recovery' | 'resolve' | 'cancel';

/** Các việc nhân viên làm được với đơn ở trạng thái hiện tại; việc chính đứng đầu */
export function StaffActions({ rental: r }: { rental: Rental }) {
  const router = useRouter();
  const { user, isAdmin } = useAuth();
  const assign = useAction();
  const [open, setOpen] = useState<Which | null>(null);
  const due = rentDue(r);
  const delivery = handover(r, 'Delivery');
  const returned = isReturned(r);
  const disputed = isDisputed(r);
  const extra = extraOwed(r);
  const mine = r.assignedStaffId === user?.id;
  const askedMore = r.status === 'InProgress' && !returned && !!r.extensionRequestedTo;
  const act = (which: Which) => () => setOpen(which);
  const close = () => setOpen(null);

  const main: ReactNode[] = [];
  const more: ReactNode[] = [];
  const licenceNotice = (text: string) => <Notice key="l" tone="warn" title="Giấy phép lái xe của khách chưa duyệt" action={<Button title="Mở hồ sơ để duyệt" kind="secondary" compact onPress={() => router.push({ pathname: '/staff/customer/[id]', params: { id: r.customerId } })} />}>{text}</Notice>;
  if (r.status === 'PendingConfirmation' && r.customer?.drivingLicenseStatus !== 'Verified') main.push(licenceNotice('Vẫn duyệt đơn được nếu giấy phép không bị từ chối, nhưng nên kiểm tra trước.'));
  if (r.status === 'PendingConfirmation') main.push(<Button key="a" title="Duyệt đơn" onPress={act('approve')} />, <Button key="r" title="Từ chối" kind="danger" onPress={act('reject')} />);
  if (r.status === 'Confirmed') {
    if (!isSigned(r)) main.push(<Notice key="s" tone="info">Chờ khách ký hợp đồng trên ứng dụng hoặc trang web.</Notice>);
    if (r.depositReportedAt) main.push(<Notice key="n" tone="warn" title="Khách báo đã chuyển cọc">{`Lúc ${shortDateTime(r.depositReportedAt)}${r.depositReportReference ? `, nội dung ${r.depositReportReference}` : ''}. ${r.customerRefundAccountNumber ? ` Tài khoản của khách: ${r.customerRefundBankName ?? ''} đuôi ${r.customerRefundAccountNumber.slice(-4)}.` : ''} Kiểm tra sao kê rồi phản hồi khách.`}</Notice>);
    else if (r.depositCashRequestedAt) main.push(<Notice key="cash" tone="warn" title="Khách đặt cọc tiền mặt">{`Khách sẽ mang ${money(r.depositAmount)} đến cơ sở${r.depositDueAt ? ` trước ${shortDateTime(r.depositDueAt)}` : ''}. Nhận đủ tiền rồi ghi nhận.`}</Notice>);
    else if (r.depositDueAt) main.push(<Notice key="due" tone="info">{`Hạn đặt cọc ${shortDateTime(r.depositDueAt)}. Quá hạn đơn tự huỷ, xe mở lại lịch.`}</Notice>);
    main.push(<Button key="d" title={r.depositReportedAt ? 'Đã nhận được tiền' : 'Ghi nhận tiền cọc'} disabled={!isSigned(r)} onPress={act('deposit')} />);
    if (r.depositReportedAt) main.push(<Button key="b" title="Chưa nhận được tiền" kind="danger" onPress={act('badDeposit')} />);
  }
  if (r.depositReconcilePending) main.push(<Button key="rc" title="Đối chiếu khoản cọc" onPress={act('reconcile')} />);
  const rentReported = due > 0 && !!r.rentReportedAt;
  if (rentReported) main.push(<Notice key="rn" tone="warn" title="Khách báo đã trả tiền thuê">{`${money(due)} bằng ${r.rentReportedCash ? 'tiền mặt' : 'chuyển khoản'}, lúc ${shortDateTime(r.rentReportedAt)}. Kiểm tra rồi phản hồi khách.`}</Notice>, <Button key="m" title={`Đã nhận ${money(due)} tiền thuê`} onPress={act('Rent')} />, <Button key="br" title="Chưa nhận được tiền" kind="danger" onPress={act('badRent')} />);
  if (r.status === 'Deposited') {
    if (r.customer?.drivingLicenseStatus !== 'Verified') main.push(licenceNotice('Chưa duyệt giấy phép thì chưa giao được xe.'));
    if (due && !rentReported) main.push(<Button key="m" title={`Thu tiền thuê ${money(due)}`} kind={delivery ? 'primary' : 'secondary'} onPress={act('Rent')} />);
    main.push(<Button key="h" title={delivery ? 'Giao xe theo biên bản đã gửi' : 'Lập biên bản giao xe'} kind={delivery && due ? 'secondary' : 'primary'} onPress={() => router.push({ pathname: '/staff/deliver/[id]', params: { id: r.id } })} />);
  }
  if (r.status === 'InProgress') {
    if (askedMore) main.push(<Notice key="x" tone="warn" title="Khách xin gia hạn">{`Đến ${dateTime(r.extensionRequestedTo)}.`}</Notice>, <Button key="e" title="Đồng ý gia hạn" onPress={act('extend')} />, <Button key="ed" title="Không gia hạn được" kind="secondary" onPress={act('decline')} />);
    if (due && !rentReported) main.push(<Button key="m" title={`Thu tiền thuê ${money(due)}`} kind={returned ? 'primary' : 'secondary'} onPress={act('Rent')} />);
    if (!returned) main.push(<Button key="t" title="Nhận xe và nghiệm thu" kind={askedMore ? 'secondary' : 'primary'} onPress={() => router.push({ pathname: '/staff/return/[id]', params: { id: r.id } })} />);
    else if (disputed) main.push(<Notice key="dn" tone="bad" title="Khách khiếu nại phiếu nghiệm thu">{r.settlementDisputeReason ?? ''}</Notice>, <Button key="rs" title="Trả lời khiếu nại" onPress={act('resolve')} />);
    else main.push(<Notice key="w" tone="info" title="Chờ khách xác nhận quyết toán">{r.settlementDueAt ? `Hạn trả lời ${dateTime(r.settlementDueAt)}.` : 'Khách xác nhận trên ứng dụng hoặc trang web.'}</Notice>);
  }
  if ((r.status === 'Deposited' || r.status === 'InProgress') && !returned && !askedMore) more.push(<Button key="e" title="Gia hạn" kind="secondary" onPress={act('extend')} />);
  if (extra > 0) main.push(<Button key="ex" title={`Thu phụ phí vượt cọc ${money(extra)}`} onPress={act('Extra')} />);
  if (refundOwed(r) > 0) main.push(<Button key="rf" title={`Ghi nhận hoàn cọc ${money(r.depositRefundAmount)}`} onPress={act('Refund')} />);
  if (!['PendingConfirmation', 'Rejected'].includes(r.status)) more.push(<Button key="c" title="Ghi lần liên hệ khách" kind="secondary" onPress={act('contact')} />);
  if (isOverdue(r) && !r.overdueEscalatedAt) more.push(<Button key="es" title="Báo quản trị viên" kind="secondary" onPress={act('escalate')} />);
  if (isAdmin && r.overdueEscalatedAt && !returned && r.status === 'InProgress') more.push(<Button key="rv" title="Ghi quyết định xử lý" kind="secondary" onPress={act('recovery')} />);
  if (r.status !== 'PendingConfirmation' && canCancel(r)) more.push(<Button key="cc" title="Huỷ đơn" kind="danger" onPress={act('cancel')} />);
  if (!['Completed', 'Cancelled', 'Rejected'].includes(r.status) && (mine || !r.assignedStaffId) && user) {
    more.push(<Button key="as" title={mine ? 'Thôi phụ trách đơn này' : 'Nhận phụ trách đơn này'} kind="quiet" busy={assign.busy} onPress={() => assign.run(() => rentalsApi.assign(r.id, mine ? null : user.id), mine ? 'Đã thôi phụ trách' : 'Bạn phụ trách đơn này')} />);
  }

  return (
    <>
      {main.length ? <Section title="Việc tiếp theo">{main}</Section> : null}
      {r.status === 'InProgress' && returned ? <SettlementCard rental={r} /> : null}
      <FormError text={assign.error} />
      {more.length ? <View style={{ gap: 10 }}>{more}</View> : null}

      {open === 'approve' ? <TextForm title="Duyệt đơn này?" intro="Giữ xe cho khách trong thời gian thuê và báo khách ký hợp đồng. Gọi khách xác nhận trước khi duyệt." label="Ghi chú nội bộ (không bắt buộc)" optional max={1000} action="Duyệt đơn" done="Đã duyệt đơn" onClose={close} send={(t) => rentalsApi.confirm(r.id, t || undefined)} /> : null}
      {open === 'reject' ? <TextForm title="Từ chối đơn này?" label="Lý do gửi khách" min={5} max={500} danger action="Từ chối đơn" done="Đã từ chối đơn" onClose={close} send={(t) => rentalsApi.reject(r.id, t)} /> : null}
      {open === 'badDeposit' ? <TextForm title="Báo chưa nhận được cọc" intro="Khách sẽ được báo để kiểm tra lại giao dịch." label="Đã kiểm tra những gì" min={10} max={300} danger action="Báo khách" done="Đã báo khách" onClose={close} send={(t) => rentalsApi.rejectDepositReport(r.id, t)} /> : null}
      {open === 'badRent' ? <TextForm title="Báo chưa nhận được tiền thuê" intro="Khách sẽ được báo để kiểm tra lại." label="Đã kiểm tra những gì" min={10} max={300} danger action="Báo khách" done="Đã báo khách" onClose={close} send={(t) => rentalsApi.rejectRentReport(r.id, t)} /> : null}
      {open === 'decline' ? <TextForm title="Không gia hạn được" label="Lý do gửi khách" min={10} max={500} action="Trả lời khách" done="Đã trả lời khách" onClose={close} send={(t) => rentalsApi.declineExtension(r.id, t)} /> : null}
      {open === 'escalate' ? <TextForm title="Báo quản trị viên" intro="Dùng khi xe quá hạn lâu và đã liên hệ khách mà chưa có kết quả." label="Tình hình" min={10} max={1000} action="Báo quản trị viên" done="Đã báo quản trị viên" onClose={close} send={(note) => rentalsApi.addFollowUp(r.id, { kind: 'Escalation', note })} /> : null}
      {open === 'recovery' ? <TextForm title="Quyết định xử lý" label="Quyết định và người thực hiện" min={10} max={1000} action="Lưu quyết định" done="Đã lưu quyết định" onClose={close} send={(note) => rentalsApi.addFollowUp(r.id, { kind: 'Recovery', note })} /> : null}
      {open === 'resolve' ? <TextForm title="Trả lời khiếu nại" intro="Khách đọc được câu trả lời và có thêm thời gian xác nhận quyết toán. Cần sửa số liệu trong phiếu thì quản trị viên làm trên web trước." label="Trả lời" min={15} max={500} action="Gửi trả lời" done="Đã trả lời khiếu nại" onClose={close} send={(t) => rentalsApi.resolveDispute(r.id, t)} /> : null}
      {open === 'deposit' ? <MoneyForm title="Ghi nhận tiền cọc" amount={r.depositAmount} first={r.depositReportedAt ? 2 : r.depositCashRequestedAt ? 1 : undefined} onClose={close} done="Đã ghi nhận tiền cọc" send={(m, ref) => rentalsApi.recordDeposit(r.id, r.depositAmount, m, ref)} /> : null}
      {open === 'Rent' ? <MoneyForm title="Thu tiền thuê" amount={due} first={r.rentReportedAt ? (r.rentReportedCash ? 1 : 2) : undefined} onClose={close} done="Đã ghi nhận tiền thuê" send={(m, ref) => rentalsApi.recordMoney(r.id, 'Rent', m, ref)} /> : null}
      {open === 'Extra' ? <MoneyForm title="Thu phụ phí vượt cọc" amount={extra} onClose={close} done="Đã ghi nhận phụ phí" send={(m, ref) => rentalsApi.recordMoney(r.id, 'Extra', m, ref)} /> : null}
      {open === 'Refund' ? (
        <MoneyForm title="Hoàn cọc cho khách" amount={r.depositRefundAmount} first={2} onClose={close} done="Đã ghi nhận hoàn cọc" send={(m, ref) => rentalsApi.recordMoney(r.id, 'Refund', m, ref)}>
          {r.customerRefundAccountNumber ? (
            <Card><Row label="Ngân hàng" value={r.customerRefundBankName} /><Row label="Số tài khoản" value={r.customerRefundAccountNumber} /><Row label="Chủ tài khoản" value={r.customerRefundAccountName} /></Card>
          ) : <Notice tone="warn">Khách chưa khai tài khoản nhận hoàn cọc. Gọi khách để lấy số tài khoản.</Notice>}
        </MoneyForm>
      ) : null}
      {open === 'reconcile' ? <ReconcileForm rental={r} onClose={close} /> : null}
      {open === 'extend' ? <ExtendForm rental={r} onClose={close} /> : null}
      {open === 'contact' ? <ContactForm rental={r} onClose={close} /> : null}
      {open === 'cancel' ? <CancelForm rental={r} onClose={close} /> : null}
    </>
  );
}

function TextForm({ title, intro, label, min = 0, max, optional, danger, action, done, onClose, send }: {
  title: string; intro?: string; label: string; min?: number; max: number; optional?: boolean; danger?: boolean; action: string; done: string; onClose: () => void; send: (text: string) => Promise<unknown>;
}) {
  const { busy, error, setError, run } = useAction();
  const [text, setText] = useState('');
  const submit = async () => {
    const problem = optional ? null : checkText(min, max, 'Nội dung')(text);
    if (problem) { setError(problem); return; }
    if (await run(() => send(text.trim()), done)) onClose();
  };
  return (
    <Sheet visible title={title} onClose={onClose}>
      {intro ? <Txt>{intro}</Txt> : null}
      <Field label={label} value={text} onChangeText={setText} multiline maxLength={max} hint={optional ? undefined : `Từ ${min} ký tự`} />
      <FormError text={error} />
      <Button title={action} kind={danger ? 'danger' : 'primary'} busy={busy} onPress={submit} />
    </Sheet>
  );
}

const METHODS: { value: PayMethod; label: string }[] = [{ value: 1, label: 'Tiền mặt' }, { value: 2, label: 'Chuyển khoản' }];
function MoneyForm({ title, amount, first, done, onClose, send, children }: { title: string; amount: number; first?: PayMethod; done: string; onClose: () => void; send: (method: PayMethod, reference?: string) => Promise<unknown>; children?: ReactNode }) {
  const { busy, error, setError, run } = useAction();
  const [method, setMethod] = useState<PayMethod | null>(first ?? null);
  const [reference, setReference] = useState('');
  const submit = async () => {
    if (!method) { setError('Chọn cách thanh toán.'); return; }
    if (method === 2 && reference.trim().length < 3) { setError('Nhập mã giao dịch trên sao kê.'); return; }
    if (await run(() => send(method, method === 2 ? reference.trim() : undefined), done)) onClose();
  };
  return (
    <Sheet visible title={title} onClose={onClose}>
      <Txt v="title" tabular>{money(amount)}</Txt>
      {children}
      <Choice label="Cách thanh toán" options={METHODS} value={method} onChange={setMethod} />
      {method === 2 ? <Field label="Mã giao dịch" hint="Mã trên sao kê ngân hàng" value={reference} onChangeText={setReference} autoCapitalize="characters" autoCorrect={false} maxLength={100} /> : null}
      {method ? <Txt v="small">{method === 1 ? 'Khoản này tính vào quỹ tiền mặt của bạn hôm nay. ' : ''}Đã ghi thì không sửa được, kiểm tra kỹ trước khi bấm.</Txt> : null}
      <FormError text={error} />
      <Button title={`Ghi nhận ${money(amount)}`} busy={busy} onPress={submit} />
    </Sheet>
  );
}

function ReconcileForm({ rental: r, onClose }: { rental: Rental; onClose: () => void }) {
  const { busy, error, setError, run } = useAction();
  const [received, setReceived] = useState<'yes' | 'no' | null>(null);
  const [reference, setReference] = useState('');
  const submit = async () => {
    if (!received) { setError('Chọn kết quả đối chiếu.'); return; }
    if (reference.trim().length < 3) { setError(received === 'yes' ? 'Nhập mã giao dịch trên sao kê.' : 'Ghi đã kiểm tra sao kê nào, ngày nào.'); return; }
    if (await run(() => rentalsApi.reconcileDeposit(r.id, received === 'yes', reference.trim()), 'Đã lưu kết quả đối chiếu')) onClose();
  };
  return (
    <Sheet visible title="Đối chiếu khoản cọc" onClose={onClose}>
      <Txt>Đơn đã đóng nhưng khách từng báo chuyển {money(r.depositAmount)}. Kiểm tra sao kê để biết có phải hoàn lại không.</Txt>
      <Choice options={[{ value: 'yes', label: 'Có tiền về' }, { value: 'no', label: 'Không có tiền về' }]} value={received} onChange={setReceived} />
      <Field label={received === 'no' ? 'Đã kiểm tra sao kê nào' : 'Mã giao dịch'} value={reference} onChangeText={setReference} maxLength={100} />
      <FormError text={error} />
      <Button title="Lưu kết quả" busy={busy} onPress={submit} />
    </Sheet>
  );
}

const channelOptions = CHANNELS.map((c) => ({ value: c, label: c }));
function ExtendForm({ rental: r, onClose }: { rental: Rental; onClose: () => void }) {
  const { busy, error, setError, run } = useAction();
  const requested = r.extensionRequestedTo;
  const [until, setUntil] = useState(() => (requested ? vn(requested) : vn(r.endDate).add(Math.max(1, Math.ceil(now().diff(vn(r.endDate), 'day', true))), 'day')));
  // Quy định của cơ sở: giờ trả mới phải ở tương lai và không quá 30 ngày kể từ giờ trả cũ
  const latest = vn(r.endDate).add(30, 'day');
  const [channel, setChannel] = useState<string | null>(requested ? 'Trang web' : null);
  const [reason, setReason] = useState(requested ? 'Khách xin gia hạn trên ứng dụng' : '');
  const days = Math.max(r.rentalDays, Math.ceil(until.diff(vn(r.startDate), 'hour', true) / 24));
  if (!latest.isAfter(now())) return <Sheet visible title="Gia hạn thuê" onClose={onClose}><Notice tone="warn">Đơn đã quá hạn hơn 30 ngày nên không gia hạn được. Nhận xe về và tính phí trả muộn.</Notice></Sheet>;
  const submit = async () => {
    const problem = checkText(5, 500, 'Lý do')(reason) ?? (channel ? null : 'Chọn cách khách liên hệ.');
    if (problem || !channel) { setError(problem); return; }
    if (await run(() => rentalsApi.extend(r.id, toApi(until), reason.trim(), channel), 'Đã gia hạn')) onClose();
  };
  return (
    <Sheet visible title="Gia hạn thuê" onClose={onClose}>
      <Txt>Giờ trả hiện tại: {dateTime(r.endDate)}. Máy chủ kiểm tra xe có trùng lịch không.</Txt>
      <DateTimeField label="Giờ trả mới" value={until} onChange={setUntil} min={(vn(r.endDate).isAfter(now()) ? vn(r.endDate) : now()).add(1, 'minute')} max={latest} />
      <Row label={`Thêm ${days - r.rentalDays} ngày thuê`} value={money((days - r.rentalDays) * r.dailyRateSnapshot)} />
      <Choice label="Khách liên hệ qua" options={requested ? [...channelOptions, { value: 'Trang web', label: 'Ứng dụng, trang web' }] : channelOptions} value={channel} onChange={setChannel} />
      <Field label="Lý do" value={reason} onChangeText={setReason} multiline maxLength={500} />
      <FormError text={error} />
      <Button title="Gia hạn" busy={busy} onPress={submit} />
    </Sheet>
  );
}

function ContactForm({ rental: r, onClose }: { rental: Rental; onClose: () => void }) {
  const { busy, error, setError, run } = useAction();
  const [channel, setChannel] = useState<string | null>('Điện thoại');
  const [outcome, setOutcome] = useState<string | null>(null);
  const [promised, setPromised] = useState(() => now().add(2, 'hour').startOf('hour'));
  const [note, setNote] = useState('');
  const submit = async () => {
    const problem = !channel ? 'Chọn kênh liên hệ.' : !outcome ? 'Chọn kết quả liên hệ.' : checkText(10, 1000, 'Nội dung')(note);
    if (problem) { setError(problem); return; }
    if (await run(() => rentalsApi.addFollowUp(r.id, { kind: 'Contact', channel: channel ?? undefined, outcome: outcome ?? undefined, note: note.trim(), promisedAt: outcome === 'Promised' ? toApi(promised) : undefined }), 'Đã ghi lần liên hệ')) onClose();
  };
  return (
    <Sheet visible title="Ghi lần liên hệ khách" onClose={onClose}>
      <Choice label="Kênh" options={channelOptions} value={channel} onChange={setChannel} />
      <Choice label="Kết quả" options={OUTCOMES} value={outcome} onChange={setOutcome} />
      {outcome === 'Promised' ? <DateTimeField label="Khách hẹn lúc" value={promised} onChange={setPromised} min={now()} max={now().add(14, 'day')} /> : null}
      <Field label="Đã nói gì, khách trả lời ra sao" value={note} onChangeText={setNote} multiline maxLength={1000} />
      <FormError text={error} />
      <Button title="Lưu" busy={busy} onPress={submit} />
    </Sheet>
  );
}

function CancelForm({ rental: r, onClose }: { rental: Rental; onClose: () => void }) {
  const { isAdmin } = useAuth();
  const { busy, error, setError, run } = useAction();
  const [fault, setFault] = useState(false);
  const [preview, setPreview] = useState<CancelPreview | null>(null);
  const [reason, setReason] = useState('');
  const load = (facilityFault: boolean) => { setFault(facilityFault); setPreview(null); return run(async () => setPreview(await rentalsApi.cancelPreview(r.id, facilityFault))); };
  const submit = async () => {
    const problem = checkText(10, 500, 'Lý do')(reason);
    if (problem) { setError(problem); return; }
    if (await run(() => rentalsApi.cancel(r.id, reason.trim(), fault), 'Đã huỷ đơn')) onClose();
  };
  return (
    <Sheet visible title="Huỷ đơn này?" onClose={onClose}>
      {isAdmin ? <CheckRow checked={fault} onChange={(v) => { if (!busy) void load(v); }} sub="Hoàn toàn bộ cọc cho khách">Lỗi do cơ sở</CheckRow> : null}
      {preview ? (
        <>
          <Card><Row label="Cọc đang giữ" value={money(preview.heldDeposit)} /><Row label="Phí huỷ" value={money(preview.fee)} /><Row label="Hoàn khách" value={money(preview.refund)} strong /></Card>
          <Txt>{preview.rule}</Txt>
          <Field label="Lý do gửi khách" hint="Từ 10 ký tự" value={reason} onChangeText={setReason} multiline maxLength={500} />
        </>
      ) : null}
      <FormError text={error} />
      {preview ? <Button title="Huỷ đơn" kind="danger" busy={busy} onPress={submit} /> : <Button title="Xem phí huỷ" busy={busy} onPress={() => void load(fault)} />}
    </Sheet>
  );
}
