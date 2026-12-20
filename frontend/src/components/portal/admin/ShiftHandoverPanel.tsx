import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Checkbox, Input, Select, Tag } from 'antd';
import dayjs from 'dayjs';
import { ArrowRight, Banknote, ClipboardList } from 'lucide-react';
import { shiftHandoversApi, type HandoverPreview, type HandoverSummary, type ShiftHandoverRow } from '../../../api';
import { message, modal } from '../../../antdStatic';

const utc = (v?: string) => (v ? dayjs(/Z$|[+-]\d\d:\d\d$/.test(v) ? v : v + 'Z') : null);
const at = (v?: string) => utc(v)?.format('HH:mm DD/MM') ?? '';

const RENTAL_STATUS: Record<string, string> = {
  PendingConfirmation: 'Chờ duyệt',
  Confirmed: 'Đã duyệt, chờ ký và cọc',
  Deposited: 'Đã cọc, chờ giao xe',
  InProgress: 'Khách đang thuê',
  Completed: 'Đã hoàn tất',
  Cancelled: 'Đã huỷ',
  Rejected: 'Đã từ chối',
};

const HANDOVER_STATUS: Record<ShiftHandoverRow['status'], { label: string; color?: string }> = {
  Pending: { label: 'Chờ nhận ca', color: 'gold' },
  Accepted: { label: 'Đã nhận ca', color: 'green' },
  Rejected: { label: 'Không nhận', color: 'red' },
  Cancelled: { label: 'Đã huỷ' },
};

/** Việc kế tiếp của một đơn, để người nhận ca biết phải làm gì */
const nextStep = (r: { status: string; startDate: string; endDate: string }) => {
  if (r.status === 'InProgress') {
    return utc(r.endDate)!.isBefore(dayjs()) ? `Quá hạn trả từ ${at(r.endDate)}` : `Trả xe ${at(r.endDate)}`;
  }
  if (r.status === 'PendingConfirmation') return `Duyệt đơn, nhận xe ${at(r.startDate)}`;
  return `Giao xe ${at(r.startDate)}`;
};

const SummaryStrip: React.FC<{ s: HandoverSummary }> = ({ s }) => {
  const cells: [string, number, boolean][] = [
    ['Đơn chờ duyệt', s.pendingConfirmation, s.pendingConfirmation > 0],
    ['Xe quá hạn trả', s.overdue, s.overdue > 0],
    ['Giao xe hôm nay', s.pickupsToday, false],
    ['Khách trả xe hôm nay', s.returnsToday, false],
    ['Đơn chưa ai phụ trách', s.unassigned, s.unassigned > 0],
  ];
  return (
    <dl className="grid grid-cols-2 sm:grid-cols-5 gap-px rounded-lg overflow-hidden border border-stone-200 bg-stone-200">
      {cells.map(([label, value, warn]) => (
        <div key={label} className="bg-white px-3 py-2">
          <dt className="text-xs text-stone-500">{label}</dt>
          <dd className={`text-lg font-medium tabular-nums ${warn ? 'text-amber-700' : 'text-stone-900'}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
};

const CashLine: React.FC<{ s: HandoverSummary }> = ({ s }) => (
  <p className={`flex items-center gap-2 text-xs ${s.cashTransactionsToday > 0 && !s.cashClosed ? 'text-amber-800' : 'text-stone-600'}`}>
    <Banknote className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
    {s.cashClosed
      ? 'Đã chốt quỹ tiền mặt hôm nay.'
      : s.cashTransactionsToday > 0
        ? `Hôm nay có ${s.cashTransactionsToday} khoản tiền mặt chưa chốt quỹ. Nên chốt quỹ trước khi giao ca (mục Giao nhận xe, Sổ tiền trong ngày).`
        : 'Hôm nay không thu chi tiền mặt.'}
  </p>
);

/**
 * Bàn giao ca: người hết ca giao các đơn mình phụ trách cho người vào ca kèm việc dở;
 * người nhận bấm Nhận ca thì đơn chuyển người phụ trách, không nhận thì ghi lý do.
 */
export const ShiftHandoverPanel: React.FC<{ meId?: number; isAdmin: boolean; onChanged?: () => void }> = ({ meId, isAdmin, onChanged }) => {
  const [preview, setPreview] = useState<HandoverPreview | null>(null);
  const [rows, setRows] = useState<ShiftHandoverRow[]>([]);
  const [toStaffId, setToStaffId] = useState<number>();
  const [picked, setPicked] = useState<Record<number, boolean>>({});
  const [itemNotes, setItemNotes] = useState<Record<number, string>>({});
  const [note, setNote] = useState('');
  const [replyNote, setReplyNote] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, l] = await Promise.all([shiftHandoversApi.preview(), shiftHandoversApi.list()]);
      setPreview(p);
      setRows(l.data);
      setPicked(Object.fromEntries(p.rentals.map((r) => [r.id, true])));
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const incoming = useMemo(() => rows.filter((h) => h.status === 'Pending' && h.toStaffId === meId), [rows, meId]);
  const history = useMemo(() => rows.filter((h) => !(h.status === 'Pending' && h.toStaffId === meId)), [rows, meId]);
  const chosen = preview?.rentals.filter((r) => picked[r.id]) ?? [];

  const run = async (fn: () => Promise<{ message: string }>, after?: () => void) => {
    setBusy(true);
    try {
      const res = await fn();
      message.success(res.message);
      after?.();
      await load();
      onChanged?.();
    } catch (e: any) {
      message.error(e.response?.data?.message || 'Không lưu được, thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (!toStaffId) { message.error('Chọn người nhận ca.'); return; }
    if (note.trim().length < 10) { message.error('Ghi chú bàn giao ít nhất 10 ký tự.'); return; }
    const receiver = preview?.receivers.find((u) => u.id === toStaffId)?.fullName;
    modal.confirm({
      title: `Giao ca cho ${receiver}?`,
      content: `${chosen.length} đơn sẽ chuyển sang ${receiver} phụ trách khi người đó bấm Nhận ca. Trước đó các đơn vẫn do bạn phụ trách.`,
      okText: 'Gửi bàn giao',
      cancelText: 'Xem lại',
      onOk: () => run(
        () => shiftHandoversApi.create({ toStaffId, note: note.trim(), items: chosen.map((r) => ({ rentalId: r.id, note: itemNotes[r.id]?.trim() || undefined })) }),
        () => { setNote(''); setItemNotes({}); setToStaffId(undefined); },
      ),
    });
  };

  if (loadError) {
    return (
      <div className="rounded-lg border border-stone-200 bg-white p-6 text-sm text-stone-700">
        Không tải được dữ liệu bàn giao ca. <Button size="small" onClick={load}>Tải lại</Button>
      </div>
    );
  }
  if (!preview) return <div className="p-6 text-sm text-stone-500">Đang tải…</div>;

  return (
    <div className="space-y-6 max-w-5xl">
      {incoming.map((h) => (
        <section key={h.id} className="rounded-lg border border-amber-300 bg-amber-50/60 p-4 space-y-3" aria-label={`Ca chờ nhận ${h.handoverCode}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-medium text-stone-900">{h.fromStaffName} giao ca cho bạn</h3>
            <span className="text-xs text-stone-500 font-mono">{h.handoverCode} · {at(h.createdAt)}</span>
          </div>
          <p className="text-sm text-stone-800 whitespace-pre-line">{h.note}</p>
          {h.summary && <SummaryStrip s={h.summary} />}
          {h.summary && <CashLine s={{ ...h.summary, cashClosed: h.cashClosed }} />}
          <HandoverItems items={h.items} />
          <div className="flex flex-col sm:flex-row gap-2">
            <Input size="middle" maxLength={500} placeholder="Ghi chú khi nhận, hoặc lý do không nhận (thiếu chìa khoá, giấy tờ…)"
              value={replyNote[h.id] ?? ''} onChange={(e) => setReplyNote({ ...replyNote, [h.id]: e.target.value })} aria-label="Ghi chú nhận ca" />
            <Button type="primary" loading={busy} onClick={() => run(() => shiftHandoversApi.accept(h.id, replyNote[h.id]?.trim() || undefined))}>Nhận ca</Button>
            <Button danger loading={busy} onClick={() => {
              const reason = replyNote[h.id]?.trim() ?? '';
              if (reason.length < 10) { message.error('Ghi lý do không nhận ca, ít nhất 10 ký tự.'); return; }
              run(() => shiftHandoversApi.reject(h.id, reason));
            }}>Không nhận</Button>
          </div>
        </section>
      ))}

      <section className="rounded-lg border border-stone-200 bg-white p-4 space-y-4" aria-label="Lập phiếu bàn giao ca">
        <div className="flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-stone-500" strokeWidth={1.75} aria-hidden="true" />
          <h3 className="font-medium text-stone-900">Giao ca của bạn</h3>
        </div>
        <SummaryStrip s={preview.summary} />
        <CashLine s={preview.summary} />

        {preview.pendingFromMe ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-stone-50 border border-stone-200 p-3 text-sm">
            <span>Phiếu <span className="font-mono">{preview.pendingFromMe.handoverCode}</span> đang chờ {preview.pendingFromMe.toStaffName} nhận ca.</span>
            <Button loading={busy} onClick={() => modal.confirm({
              title: 'Huỷ phiếu bàn giao?', content: 'Người nhận được báo là phiếu đã huỷ. Các đơn vẫn do bạn phụ trách.',
              okText: 'Huỷ phiếu', cancelText: 'Giữ lại', okButtonProps: { danger: true },
              onOk: () => run(() => shiftHandoversApi.cancel(preview.pendingFromMe!.id)),
            })}>Huỷ phiếu</Button>
          </div>
        ) : (
          <>
            <label className="block text-sm">
              <span className="block mb-1 text-stone-700">Người nhận ca</span>
              <Select className="w-full sm:w-80" placeholder="Chọn nhân viên vào ca" value={toStaffId} onChange={setToStaffId}
                options={preview.receivers.map((u) => ({ value: u.id, label: u.role === 'Admin' ? `${u.fullName} (quản trị)` : u.fullName }))} />
            </label>

            <div className="text-sm">
              <div className="flex items-center justify-between mb-1">
                <span className="text-stone-700">Đơn bạn đang phụ trách ({chosen.length}/{preview.rentals.length} được giao)</span>
                {preview.rentals.length > 0 && (
                  <Checkbox checked={chosen.length === preview.rentals.length} indeterminate={chosen.length > 0 && chosen.length < preview.rentals.length}
                    onChange={(e) => setPicked(Object.fromEntries(preview.rentals.map((r) => [r.id, e.target.checked])))}>Chọn tất cả</Checkbox>
                )}
              </div>
              {preview.rentals.length === 0 ? (
                <p className="text-xs text-stone-500 rounded-md bg-stone-50 border border-stone-200 p-3">Bạn không phụ trách đơn nào đang mở. Vẫn lập phiếu được để ghi việc dở, chìa khoá và giấy tờ đang giữ.</p>
              ) : (
                <ul className="divide-y divide-stone-100 border border-stone-200 rounded-md">
                  {preview.rentals.map((r) => (
                    <li key={r.id} className="grid grid-cols-1 md:grid-cols-[1.5rem_1fr_1fr] gap-2 items-center px-3 py-2">
                      <Checkbox checked={!!picked[r.id]} onChange={(e) => setPicked({ ...picked, [r.id]: e.target.checked })} aria-label={`Giao đơn ${r.bookingCode}`} />
                      <div className="min-w-0">
                        <div className="font-mono text-xs text-stone-800">{r.bookingCode} · {r.vehiclePlate}</div>
                        <div className="text-xs text-stone-600">{r.customerName} · {RENTAL_STATUS[r.status] ?? r.status} · {nextStep(r)}</div>
                      </div>
                      <Input size="small" maxLength={500} placeholder="Việc dở của đơn này (không bắt buộc)" disabled={!picked[r.id]}
                        value={itemNotes[r.id] ?? ''} onChange={(e) => setItemNotes({ ...itemNotes, [r.id]: e.target.value })} aria-label={`Ghi chú đơn ${r.bookingCode}`} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <label className="block text-sm">
              <span className="block mb-1 text-stone-700">Ghi chú bàn giao</span>
              <Input.TextArea rows={3} maxLength={1000} showCount value={note} onChange={(e) => setNote(e.target.value)}
                placeholder="Việc còn dở, khách hẹn gọi lại, chìa khoá và giấy tờ xe đang để đâu, điều ca sau cần lưu ý" />
            </label>
            <div className="flex justify-end">
              <Button type="primary" loading={busy} onClick={submit} icon={<ArrowRight className="w-4 h-4" strokeWidth={1.75} />} iconPosition="end">Gửi bàn giao</Button>
            </div>
          </>
        )}
      </section>

      <section className="space-y-2" aria-label="Lịch sử bàn giao ca">
        <h3 className="font-medium text-stone-900">{isAdmin ? 'Bàn giao ca 30 ngày qua' : 'Phiếu bạn đã giao hoặc nhận, 30 ngày qua'}</h3>
        {history.length === 0 ? (
          <p className="text-xs text-stone-500">Chưa có phiếu bàn giao nào.</p>
        ) : (
          <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200 bg-white">
            {history.map((h) => (
              <li key={h.id}>
                <details className="group px-4 py-3">
                  <summary className="flex flex-wrap items-center gap-x-3 gap-y-1 cursor-pointer list-none text-sm">
                    <span className="font-mono text-xs text-stone-500">{h.handoverCode}</span>
                    <span className="text-stone-900">{h.fromStaffName} → {h.toStaffName}</span>
                    <span className="text-xs text-stone-500">{at(h.createdAt)} · {h.items.length} đơn</span>
                    <Tag className="ml-auto" color={HANDOVER_STATUS[h.status].color}>{HANDOVER_STATUS[h.status].label}</Tag>
                  </summary>
                  <div className="mt-3 space-y-2 text-sm">
                    <p className="text-stone-800 whitespace-pre-line">{h.note}</p>
                    {h.responseNote && <p className="text-stone-600">{h.toStaffName}: {h.responseNote}</p>}
                    {h.summary && <SummaryStrip s={h.summary} />}
                    <HandoverItems items={h.items} showTransfer={h.status === 'Accepted'} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

const HandoverItems: React.FC<{ items: ShiftHandoverRow['items']; showTransfer?: boolean }> = ({ items, showTransfer }) =>
  items.length === 0 ? null : (
    <ul className="divide-y divide-stone-100 rounded-md border border-stone-200 bg-white text-xs">
      {items.map((i) => (
        <li key={i.rentalId} className="px-3 py-2 space-y-0.5">
          <div className="flex flex-wrap gap-x-3">
            <span className="font-mono text-stone-800">{i.bookingCode} · {i.vehiclePlate}</span>
            <span className="text-stone-600">{i.customerName}</span>
            <span className="text-stone-500">
              {RENTAL_STATUS[i.currentStatus] ?? i.currentStatus}
              {i.currentStatus !== i.statusAtHandover ? ` (lúc giao: ${RENTAL_STATUS[i.statusAtHandover] ?? i.statusAtHandover})` : ''}
            </span>
            {showTransfer && !i.transferred && <span className="text-amber-700">Không chuyển: đơn đã đóng hoặc đã đổi người</span>}
          </div>
          {i.note && <p className="text-stone-700">{i.note}</p>}
        </li>
      ))}
    </ul>
  );
