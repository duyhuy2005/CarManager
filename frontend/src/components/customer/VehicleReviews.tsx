import React, { useCallback, useEffect, useState } from 'react';
import { Rate } from 'antd';
import { vehiclesApi } from '../../api';
import type { VehicleReviewRow } from '../../api';
import { message, modal } from '../../antdStatic';

/** Đánh giá của khách đã thuê xe; quản trị thấy cả đánh giá đã ẩn và nút ẩn */
export const VehicleReviews: React.FC<{ vehicleId: number; isAdmin?: boolean }> = ({ vehicleId, isAdmin }) => {
  const [rows, setRows] = useState<VehicleReviewRow[]>([]);
  const [count, setCount] = useState(0);
  const [avg, setAvg] = useState(0);

  const load = useCallback(() => {
    vehiclesApi.getReviews(vehicleId).then((r) => { setRows(r.data); setCount(r.count); setAvg(r.average); }).catch(() => setRows([]));
  }, [vehicleId]);
  useEffect(load, [load]);

  const hide = (id: number) => {
    let reason = '';
    modal.confirm({
      title: 'Ẩn đánh giá này?',
      content: <textarea className="w-full border rounded p-2 text-sm" rows={3} maxLength={200} placeholder="Lý do, ví dụ: có số điện thoại cá nhân" onChange={(e) => { reason = e.target.value; }} aria-label="Lý do ẩn" />,
      okText: 'Ẩn',
      okButtonProps: { danger: true },
      cancelText: 'Đóng',
      onOk: async () => {
        try { const r = await vehiclesApi.hideReview(id, reason.trim()); message.success(r.message); load(); }
        catch (e: any) { message.error(e.response?.data?.message || 'Không ẩn được.'); throw e; }
      },
    });
  };

  return (
    <section className="cr-detail__block">
      <h2 className="cr-name">Đánh giá của khách đã thuê</h2>
      {count === 0 && !rows.length ? (
        <p className="cr-muted">Xe chưa có đánh giá. Đánh giá chỉ đến từ khách đã hoàn tất chuyến.</p>
      ) : (
        <>
          <p className="cr-num" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Rate disabled allowHalf value={avg} /> <strong>{avg.toLocaleString('vi-VN')}</strong> <span className="cr-muted">· {count} đánh giá</span>
          </p>
          <ul className="cr-plain-list" style={{ listStyle: 'none', paddingLeft: 0 }}>
            {rows.map((r) => (
              <li key={r.id} style={{ padding: '10px 0', borderTop: '1px solid rgba(0,0,0,.06)', opacity: r.hidden ? 0.55 : 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong>{r.reviewer}</strong> <Rate disabled value={r.rating} style={{ fontSize: 13 }} />
                  <span className="cr-muted cr-num">{new Date(r.createdAt).toLocaleDateString('vi-VN')}</span>
                  {r.hidden && <span className="cr-muted">Đã ẩn: {r.hiddenReason}</span>}
                  {isAdmin && !r.hidden && <button type="button" className="cr-link cr-muted" onClick={() => hide(r.id)}>Ẩn</button>}
                </div>
                {r.comment && <p style={{ margin: '4px 0 0' }}>{r.comment}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};
