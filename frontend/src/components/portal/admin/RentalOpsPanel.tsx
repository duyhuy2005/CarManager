import React, { useEffect, useState } from 'react';
import { Button, DatePicker, Input, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { rentalsApi, type FollowUpRow } from '../../../api';
import { message } from '../../../antdStatic';
import type { Rental, SystemUser } from '../../../types';

const utc = (v?: string | null) => (v ? dayjs(/Z$|[+-]\d\d:\d\d$/.test(v) ? v : v + 'Z') : null);
const fmt = (v?: string | null) => utc(v)?.format('HH:mm DD/MM/YYYY') ?? '';
const since = (v?: string | null) => {
  const m = dayjs().diff(utc(v), 'minute');
  return m < 60 ? `${m} phút` : m < 2880 ? `${Math.floor(m / 60)} giờ` : `${Math.floor(m / 1440)} ngày`;
};

export const CHANNELS = ['Điện thoại', 'Zalo', 'Tin nhắn', 'Trực tiếp', 'Email', 'Trang web'];
const OUTCOMES: { value: string; label: string }[] = [
  { value: 'Reached', label: 'Liên lạc được' },
  { value: 'NoAnswer', label: 'Không nghe máy, không trả lời' },
  { value: 'Promised', label: 'Khách hẹn' },
  { value: 'Refused', label: 'Khách từ chối hợp tác' },
];
const KIND_LABEL: Record<FollowUpRow['kind'], string> = {
  Contact: 'Liên hệ khách',
  Escalation: 'Báo quản trị viên',
  Recovery: 'Quyết định xử lý',
  ExtensionRequest: 'Khách xin gia hạn',
  Extension: 'Phụ lục gia hạn',
  AutoSettlement: 'Tự hoàn tất',
  DisputeResolution: 'Kết quả khiếu nại',
};

/**
 * Xử lý đơn bất thường trong chi tiết đơn: người phụ trách, xe quá hạn, khách không đến,
 * chờ khách quyết toán, khiếu nại, yêu cầu gia hạn, và nhật ký từng lần liên hệ khách.
 */
export const RentalOpsPanel: React.FC<{
  rental: Rental;
  isAdmin: boolean;
  meId?: number;
  staff: SystemUser[];
  onChanged: () => void;
}> = ({ rental: r, isAdmin, meId, staff, onChanged }) => {
  const [log, setLog] = useState<FollowUpRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [channel, setChannel] = useState('Điện thoại');
  const [outcome, setOutcome] = useState<string>();
  const [promised, setPromised] = useState<Dayjs | null>(null);
  const [note, setNote] = useState('');
  const [resolution, setResolution] = useState('');
  const [decision, setDecision] = useState('');
  const [declineNote, setDeclineNote] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    rentalsApi.followUps(r.id).then((rows) => live && setLog(rows)).catch(() => live && setLog([]));
    return () => { live = false; };
  }, [r.id, reload]);

  const returned = !!r.handovers?.some((h: any) => h.type === 'Return');
  const now = dayjs();
  const overdue = r.status === 'InProgress' && !returned && utc(r.endDate)!.isBefore(now);
  const noShow = r.status === 'Deposited' && utc(r.startDate)!.isBefore(now);
  const waitingSettle = r.status === 'InProgress' && returned;
  const disputeOpen = !!r.settlementDisputedAt && (!r.disputeResolvedAt || utc(r.disputeResolvedAt)!.isBefore(utc(r.settlementDisputedAt)!));
  const open = ['PendingConfirmation', 'Confirmed', 'Deposited', 'InProgress'].includes(r.status);

  const run = async (fn: () => Promise<{ message: string }>, after?: () => void) => {
    setBusy(true);
    try {
      const res = await fn();
      message.success(res.message);
      after?.();
      setReload((n) => n + 1);
      onChanged();
    } catch (e: any) {
      message.error(e.response?.data?.message || 'Không lưu được.');
    } finally {
      setBusy(false);
    }
  };

  const saveContact = () => {
    if (!outcome) { message.error('Chọn kết quả liên hệ.'); return; }
    if (note.trim().length < 10) { message.error('Ghi nội dung ít nhất 10 ký tự.'); return; }
    if (outcome === 'Promised' && !promised) { message.error('Khách hẹn thì chọn giờ hẹn.'); return; }
    run(() => rentalsApi.addFollowUp(r.id, { kind: 'Contact', channel, outcome, note: note.trim(), promisedAt: outcome === 'Promised' ? promised!.toISOString() : undefined }),
      () => { setNote(''); setOutcome(undefined); setPromised(null); });
  };

  const assignBlock = open && (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-stone-700">Phụ trách: <span className="font-medium text-stone-900">{r.assignedStaffName ?? 'chưa có'}</span></span>
      {isAdmin ? (
        <Select size="small" className="min-w-48" allowClear placeholder="Giao cho nhân viên" value={r.assignedStaffId ?? undefined}
          aria-label="Giao người phụ trách"
          options={staff.filter((u) => u.role !== 'Customer' && u.isActive !== false).map((u) => ({ value: u.id, label: u.fullName }))}
          onChange={(v) => run(() => rentalsApi.assign(r.id, v ?? null))} />
      ) : r.assignedStaffId == null ? (
        <Button size="small" loading={busy} onClick={() => run(() => rentalsApi.assign(r.id, meId ?? null))}>Nhận xử lý</Button>
      ) : r.assignedStaffId === meId ? (
        <Button size="small" loading={busy} onClick={() => run(() => rentalsApi.assign(r.id, null))}>Trả lại</Button>
      ) : null}
    </div>
  );

  return (
    <div className="bg-white p-4 rounded-lg border border-stone-200 text-xs space-y-3">
      {assignBlock}

      {overdue && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 space-y-2 text-red-900">
          <p className="font-medium">Xe quá hạn {since(r.endDate)}, chưa về bãi</p>
          <p>Lần liên hệ khách gần nhất: {r.lastContactAt ? `${fmt(r.lastContactAt)} (${since(r.lastContactAt)} trước)` : 'chưa có'}. Liên hệ đều đặn và ghi lại từng lần ở dưới.</p>
          {r.overdueEscalatedAt ? (
            <p>Đã báo quản trị viên lúc {fmt(r.overdueEscalatedAt)}.</p>
          ) : (
            <Button size="small" danger loading={busy}
              onClick={() => run(() => rentalsApi.addFollowUp(r.id, { kind: 'Escalation', note: `Xe quá hạn ${since(r.endDate)}, đã liên hệ khách nhưng chưa trả xe.` }))}>
              Báo quản trị viên
            </Button>
          )}
          {isAdmin && r.overdueEscalatedAt && (
            <div className="space-y-1">
              <label htmlFor="ops-recovery" className="block font-medium">Quyết định xử lý của quản trị viên</label>
              <Input.TextArea id="ops-recovery" rows={2} maxLength={1000} value={decision} onChange={(e) => setDecision(e.target.value)}
                placeholder="Thu hồi xe ở đâu, ai đi, đã báo cơ quan nào" />
              <Button size="small" type="primary" danger disabled={decision.trim().length < 20} loading={busy}
                onClick={() => run(() => rentalsApi.addFollowUp(r.id, { kind: 'Recovery', note: decision.trim() }), () => setDecision(''))}>Ghi quyết định</Button>
            </div>
          )}
        </div>
      )}

      {noShow && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900 space-y-1">
          <p className="font-medium">Khách chưa đến nhận xe, trễ {since(r.startDate)}</p>
          <p>Gọi hoặc nhắn khách rồi ghi lại bên dưới. Hết thời gian chờ theo chính sách mà khách vẫn không đến thì huỷ đơn ở ô huỷ phía dưới; cọc xử lý theo chính sách huỷ sau giờ nhận xe.</p>
        </div>
      )}

      {waitingSettle && !disputeOpen && (
        <div className="rounded-md border border-stone-200 bg-stone-50 p-3 text-stone-800">
          Xe đã về bãi, chờ khách xác nhận phiếu nghiệm thu
          {r.settlementDueAt ? ` đến ${fmt(r.settlementDueAt)}. Quá hạn mà khách không khiếu nại thì hệ thống tự hoàn tất theo phiếu (khi đã thu đủ tiền thuê).` : '.'}
          {r.disputeResolution && <span className="block mt-1">Khiếu nại trước đã xử lý: {r.disputeResolution}</span>}
        </div>
      )}

      {disputeOpen && (
        <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-rose-900 space-y-2">
          <p className="font-medium">Khách khiếu nại phiếu nghiệm thu lúc {fmt(r.settlementDisputedAt)}</p>
          <p className="whitespace-pre-line">{r.settlementDisputeReason}</p>
          <p className="text-rose-700">Đối chiếu ảnh bàn giao và liên hệ khách. Cần sửa phiếu thì quản trị viên điều chỉnh biên bản trả xe trước, rồi ghi kết quả. Hệ thống không tự hoàn tất khi khiếu nại còn mở.</p>
          <label htmlFor="ops-resolve" className="block font-medium">Kết quả xử lý</label>
          <Input.TextArea id="ops-resolve" rows={2} maxLength={500} value={resolution} onChange={(e) => setResolution(e.target.value)}
            placeholder="Đã bỏ phí vệ sinh theo ảnh giao xe, đã báo khách qua Zalo" />
          <Button size="small" type="primary" disabled={resolution.trim().length < 15} loading={busy}
            onClick={() => run(() => rentalsApi.resolveDispute(r.id, resolution.trim()), () => setResolution(''))}>Ghi kết quả, báo khách xác nhận lại</Button>
        </div>
      )}

      {r.extensionRequestedTo && (
        <div className="rounded-md border border-sky-200 bg-sky-50 p-3 text-sky-950 space-y-2">
          <p className="font-medium">Khách xin gia hạn đến {fmt(r.extensionRequestedTo)}</p>
          <p>Đồng ý thì dùng ô Gia hạn (kênh: Trang web). Không được thì ghi lý do từ chối để báo khách.</p>
          <div className="flex gap-2">
            <Input maxLength={500} value={declineNote} onChange={(e) => setDeclineNote(e.target.value)} placeholder="Xe đã có khách đặt từ ngày hôm sau" aria-label="Lý do từ chối gia hạn" />
            <Button size="small" disabled={declineNote.trim().length < 10} loading={busy}
              onClick={() => run(() => rentalsApi.declineExtension(r.id, declineNote.trim()), () => setDeclineNote(''))}>Từ chối</Button>
          </div>
        </div>
      )}

      <details open={overdue || noShow || disputeOpen}>
        <summary className="cursor-pointer font-medium text-stone-800">Nhật ký xử lý ({log.length})</summary>
        <div className="mt-2 space-y-3">
          {['Confirmed', 'Deposited', 'InProgress', 'Completed', 'Cancelled'].includes(r.status) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Select size="small" value={channel} onChange={setChannel} aria-label="Kênh liên hệ" options={CHANNELS.map((c) => ({ value: c, label: c }))} />
              <Select size="small" value={outcome} onChange={setOutcome} placeholder="Kết quả" aria-label="Kết quả liên hệ" options={OUTCOMES} />
              {outcome === 'Promised' && (
                <DatePicker size="small" showTime={{ format: 'HH:mm', minuteStep: 15 }} format="HH:mm DD/MM/YYYY" value={promised} onChange={setPromised}
                  placeholder="Khách hẹn lúc" className="sm:col-span-2" disabledDate={(d) => d.isBefore(dayjs(), 'day') || d.isAfter(dayjs().add(14, 'day'))} />
              )}
              <Input.TextArea className="sm:col-span-2" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)}
                placeholder="Đã nói gì với khách, khách trả lời ra sao" aria-label="Nội dung liên hệ" />
              <div className="sm:col-span-2">
                <Button size="small" type="primary" loading={busy} onClick={saveContact}>Ghi lần liên hệ</Button>
              </div>
            </div>
          )}
          {log.length === 0 ? <p className="text-stone-500">Chưa có ghi chép.</p> : (
            <ul className="divide-y divide-stone-100">
              {log.map((f) => (
                <li key={f.id} className="py-1.5">
                  <div className="flex flex-wrap justify-between gap-2 text-stone-500">
                    <span className="font-medium text-stone-800">{KIND_LABEL[f.kind]}{f.channel ? ` · ${f.channel}` : ''}{f.outcome ? ` · ${OUTCOMES.find((o) => o.value === f.outcome)?.label ?? f.outcome}` : ''}</span>
                    <span>{fmt(f.createdAt)} · {f.createdBy}</span>
                  </div>
                  <p className="text-stone-700">{f.note}</p>
                  {f.promisedAt && <p className="text-stone-600">Hẹn: {fmt(f.promisedAt)}</p>}
                  {f.kind === 'Extension' && <p className="text-stone-600">Giờ trả {fmt(f.oldEndDate)} → {fmt(f.newEndDate)}, thêm {(f.amount ?? 0).toLocaleString('vi-VN')} đ</p>}
                  {f.kind === 'ExtensionRequest' && <p className="text-stone-600">Xin đến {fmt(f.newEndDate)}{f.handledAt ? ', đã xử lý' : ', đang chờ'}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </div>
  );
};
