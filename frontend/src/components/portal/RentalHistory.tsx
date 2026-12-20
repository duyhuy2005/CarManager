import React, { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { rentalsApi } from '../../api';
import type { RentalHistoryRow } from '../../api';

const ACTION_LABEL: Record<string, string> = {
  CREATE_RENTAL: 'Tạo đơn',
  CONFIRM_RENTAL: 'Duyệt đơn',
  REJECT_RENTAL: 'Từ chối đơn',
  CANCEL_RENTAL: 'Huỷ đơn',
  AUTO_EXPIRE_RENTAL: 'Hệ thống tự đóng đơn quá giờ',
  SIGN_RENTAL_CONTRACT: 'Ký hợp đồng',
  REPORT_DEPOSIT: 'Khách báo đã chuyển cọc',
  RECORD_DEPOSIT: 'Ghi nhận cọc',
  RECONCILE_DEPOSIT: 'Đối chiếu cọc',
  HANDOVER_DELIVERY: 'Lập biên bản giao xe',
  CUSTOMER_CONFIRM_DELIVERY: 'Khách xác nhận nhận xe',
  CUSTOMER_RETURN_NOTICE: 'Khách báo đã trả xe',
  HANDOVER_DELIVERY_CORRECTION: 'Admin điều chỉnh biên bản giao xe',
  HANDOVER_DELIVERY_ON_SITE: 'Khách nhận xe tại bãi theo biên bản',
  HANDOVER_RETURN_CORRECTION: 'Admin điều chỉnh phiếu nghiệm thu',
  HANDOVER_RETURN_FINALIZE: 'Hoàn tất đơn theo phiếu nghiệm thu',
  HANDOVER_RETURN: 'Lập biên bản nhận lại xe',
  CUSTOMER_CONFIRM_SETTLEMENT: 'Khách xác nhận quyết toán',
};

// Lưu lại biên bản lần sau là sửa đè lên biên bản đã có
const EDIT_LABEL: Record<string, string> = {
  HANDOVER_DELIVERY: 'Sửa biên bản giao xe',
  HANDOVER_RETURN: 'Sửa biên bản nhận lại xe',
};

const labelRows = (rows: RentalHistoryRow[]) => {
  const seen = new Set<string>();
  return rows.map((r) => {
    const label = seen.has(r.action) && EDIT_LABEL[r.action] ? EDIT_LABEL[r.action] : (ACTION_LABEL[r.action] ?? r.action);
    seen.add(r.action);
    return label;
  });
};

/** Ai đã làm gì trên đơn, lúc nào */
export const RentalHistory: React.FC<{ rentalId: number }> = ({ rentalId }) => {
  const [rows, setRows] = useState<RentalHistoryRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    rentalsApi.getHistory(rentalId)
      .then((r) => { if (live) setRows(r.data); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [rentalId]);

  return (
    <details className="rounded-lg border border-stone-200 px-4 py-3 text-xs">
      <summary className="cursor-pointer font-medium text-stone-900">Nhật ký đơn{rows ? ` (${rows.length})` : ''}</summary>
      {failed && <p className="mt-2 text-red-700">Không tải được nhật ký.</p>}
      {rows?.length === 0 && <p className="mt-2 text-stone-500">Chưa có bước nào được ghi. Các bước làm trước khi có nhật ký không hiện ở đây.</p>}
      <ul className="mt-2 space-y-1">
        {rows && labelRows(rows).map((label, i) => ({ r: rows[i], label })).map(({ r, label }) => (
          <li key={r.id} className="flex flex-wrap gap-x-3">
            <span className="text-stone-500 tabular-nums">{dayjs(r.timestamp).format('HH:mm DD/MM/YYYY')}</span>
            <span className="text-stone-900">{label}</span>
            <span className="text-stone-500">{r.by ?? 'Hệ thống'}</span>
          </li>
        ))}
      </ul>
    </details>
  );
};
