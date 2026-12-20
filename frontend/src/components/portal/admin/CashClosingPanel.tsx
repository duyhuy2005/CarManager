import React, { useEffect, useState } from 'react';
import { Button, Input, InputNumber, Select, Tag } from 'antd';
import dayjs from 'dayjs';
import { rentalsApi, type CashClosingRow } from '../../../api';
import { message } from '../../../antdStatic';

const STATUS: Record<CashClosingRow['status'], { label: string; color?: string }> = {
  Submitted: { label: 'Chờ quản trị nhận tiền', color: 'gold' },
  Confirmed: { label: 'Đã nhận tiền', color: 'green' },
  Reopened: { label: 'Đã mở lại' },
};

/**
 * Chốt quỹ tiền mặt cuối ngày: nhân viên khai số tiền thực đếm, hệ thống so với sổ;
 * quản trị viên xác nhận đã nhận tiền hoặc mở lại để chốt lại.
 */
export const CashClosingPanel: React.FC<{ isAdmin: boolean; meId?: number; todayCash?: number }> = ({ isAdmin, meId, todayCash }) => {
  const [rows, setRows] = useState<CashClosingRow[]>([]);
  const [unclosed, setUnclosed] = useState<{ staffId: number; staffName: string; businessDate: string }[]>([]);
  const [date, setDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [counted, setCounted] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [reviewNote, setReviewNote] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    rentalsApi.cashClosings().then((r) => { setRows(r.data); setUnclosed(r.unclosed); }).catch(() => { setRows([]); setUnclosed([]); });
  }, [reload]);

  const mineUnclosed = unclosed.filter((u) => u.staffId === meId).map((u) => u.businessDate);
  const dayChoices = Array.from(new Set([dayjs().format('YYYY-MM-DD'), ...mineUnclosed]));
  const closedToday = rows.some((c) => c.staffId === meId && dayjs(c.businessDate).format('YYYY-MM-DD') === date && c.status !== 'Reopened');

  const submit = async () => {
    if (counted == null) { message.error('Nhập số tiền mặt thực đếm.'); return; }
    setBusy(true);
    try {
      const res = await rentalsApi.closeCash(date, counted, note.trim() || undefined);
      message.success(res.message);
      setCounted(null); setNote(''); setReload((n) => n + 1);
    } catch (e: any) {
      message.error(e.response?.data?.message || 'Không chốt được quỹ.');
    } finally { setBusy(false); }
  };

  const review = async (c: CashClosingRow, decision: 'confirm' | 'reopen') => {
    setBusy(true);
    try {
      const res = await rentalsApi.reviewCash(c.id, decision, reviewNote[c.id]?.trim() || undefined);
      message.success(res.message);
      setReload((n) => n + 1);
    } catch (e: any) {
      message.error(e.response?.data?.message || 'Không lưu được.');
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-3 border-t border-stone-200 pt-4">
      <h3 className="font-medium text-stone-900">Chốt quỹ tiền mặt</h3>
      {unclosed.length > 0 && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2">
          Ngày có tiền mặt chưa chốt: {unclosed.map((u) => `${isAdmin ? u.staffName + ' ' : ''}${dayjs(u.businessDate).format('DD/MM')}`).join(', ')}
        </p>
      )}
      {!closedToday ? (
        <div className="grid grid-cols-1 sm:grid-cols-[9rem_11rem_1fr_auto] gap-2 items-end text-xs">
          <label className="block">
            <span className="block mb-1 text-stone-600">Ngày</span>
            <Select size="small" className="w-full" value={date} onChange={setDate} options={dayChoices.map((d) => ({ value: d, label: dayjs(d).format('DD/MM/YYYY') }))} />
          </label>
          <label className="block">
            <span className="block mb-1 text-stone-600">Tiền mặt thực đếm</span>
            <InputNumber size="small" className="w-full" min={0} step={1000} value={counted} onChange={(v) => setCounted(v)} addonAfter="đ"
              formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')} parser={(v) => Number((v ?? '').replace(/\./g, ''))} />
          </label>
          <label className="block">
            <span className="block mb-1 text-stone-600">Ghi chú (bắt buộc khi lệch sổ)</span>
            <Input size="small" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <Button size="small" type="primary" loading={busy} onClick={submit}>Chốt quỹ</Button>
          {date === dayjs().format('YYYY-MM-DD') && todayCash != null && (
            <p className="sm:col-span-4 text-stone-500">Theo sổ hôm nay bạn đang giữ {todayCash.toLocaleString('vi-VN')} đ tiền mặt. Đã chốt thì không ghi thêm khoản tiền mặt nào trong ngày.</p>
          )}
        </div>
      ) : (
        <p className="text-xs text-stone-600">Bạn đã chốt quỹ ngày {dayjs(date).format('DD/MM/YYYY')}.</p>
      )}

      {rows.length > 0 && (
        <ul className="divide-y divide-stone-100 text-xs max-h-64 overflow-auto">
          {rows.map((c) => (
            <li key={c.id} className="py-2 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-stone-800">{dayjs(c.businessDate).format('DD/MM/YYYY')} · {c.staffName}</span>
                <Tag color={STATUS[c.status].color}>{STATUS[c.status].label}</Tag>
              </div>
              <div className="text-stone-600 tabular-nums">
                Sổ {c.expectedCash.toLocaleString('vi-VN')} đ · Đếm {c.countedCash.toLocaleString('vi-VN')} đ ·{' '}
                <span className={c.difference === 0 ? '' : 'text-red-700 font-medium'}>Lệch {c.difference.toLocaleString('vi-VN')} đ</span> · {c.transactionCount} khoản
              </div>
              {c.note && <p className="text-stone-600">Ghi chú: {c.note}</p>}
              {c.reviewedBy && <p className="text-stone-500">{c.reviewedBy}{c.reviewNote ? `: ${c.reviewNote}` : ''}</p>}
              {isAdmin && c.staffId !== meId && c.status !== 'Reopened' && (
                <div className="flex gap-2">
                  <Input size="small" maxLength={500} placeholder={c.difference !== 0 ? 'Cách xử lý chênh lệch' : 'Ghi chú (không bắt buộc)'}
                    value={reviewNote[c.id] ?? ''} onChange={(e) => setReviewNote({ ...reviewNote, [c.id]: e.target.value })} aria-label="Ghi chú duyệt chốt quỹ" />
                  {c.status === 'Submitted' && <Button size="small" type="primary" loading={busy} onClick={() => review(c, 'confirm')}>Đã nhận tiền</Button>}
                  <Button size="small" loading={busy} onClick={() => review(c, 'reopen')}>Mở lại</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
