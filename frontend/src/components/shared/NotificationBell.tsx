import React, { useCallback, useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { Popover } from 'antd';
import dayjs from 'dayjs';
import { notificationsApi, type NotificationRow } from '../../api';

const utc = (v: string) => dayjs(/Z$|[+-]\d\d:\d\d$/.test(v) ? v : v + 'Z');

interface Props {
  /** Bấm vào một thông báo có đơn thuê kèm theo */
  onOpenRental: (n: NotificationRow) => void;
  /** Kiểu nút trong cổng nhân viên và quản trị (màu xanh dương, nút vuông) */
  portalButtonClass?: string;
}

/**
 * Chuông thông báo. Khách: đơn được duyệt, biên bản chờ xác nhận, nhắc giờ trả, kết quả khiếu nại.
 * Nhân viên: đơn mới, khách báo cọc, báo trả xe, xin gia hạn, khiếu nại, xe quá hạn.
 */
export const NotificationBell: React.FC<Props> = ({ onOpenRental, portalButtonClass }) => {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await notificationsApi.list();
      setItems(r.data);
      setUnread(r.unread);
    } catch { /* mất kết nối: giữ danh sách cũ */ }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 60_000);
    return () => window.clearInterval(t);
  }, [load]);

  const openItem = async (n: NotificationRow) => {
    if (!n.readAt) {
      await notificationsApi.read(n.id).catch(() => undefined);
      load();
    }
    setOpen(false);
    // Thông báo bàn giao ca không gắn đơn nào nhưng vẫn mở được mục Bàn giao ca
    if (n.rentalId || n.kind === 'STAFF_SHIFT_HANDOVER') onOpenRental(n);
  };

  const readAll = async () => {
    await notificationsApi.readAll().catch(() => undefined);
    load();
  };

  const panel = (
    <div className={`cr-notes${portalButtonClass ? ' cr-notes--portal' : ''}`}>
      <div className="cr-notes__head">
        <span>Thông báo</span>
        {unread > 0 && <button type="button" className="cr-notes__all" onClick={readAll}>Đánh dấu đã đọc hết</button>}
      </div>
      {items.length === 0 ? (
        <p className="cr-notes__empty">{portalButtonClass ? 'Chưa có thông báo. Khi khách đặt xe, báo cọc, báo trả xe hay xin gia hạn, hệ thống báo ở đây và qua email.' : 'Chưa có thông báo nào. Khi đơn thuê có thay đổi, cơ sở sẽ báo ở đây và qua email.'}</p>
      ) : (
        <ul className="cr-notes__list">
          {items.map((n) => (
            <li key={n.id}>
              <button type="button" className={`cr-notes__item${n.readAt ? '' : ' is-unread'}`} onClick={() => openItem(n)}>
                <span className="cr-notes__title">{n.title}</span>
                <span className="cr-notes__body">{n.body}</span>
                <span className="cr-notes__time">{utc(n.createdAt).format('HH:mm DD/MM/YYYY')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <Popover content={panel} trigger="click" placement="bottomRight" open={open} onOpenChange={(v) => { setOpen(v); if (v) load(); }} arrow={false}>
      {portalButtonClass ? (
        <button type="button" className={`${portalButtonClass} relative`} title="Thông báo" aria-label={unread > 0 ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}>
          <Bell className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          {unread > 0 && <span aria-hidden="true" className="absolute top-0.5 right-0.5 lg:-top-0.5 lg:-right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[11px] leading-[18px] text-center font-medium tabular-nums">{unread > 9 ? '9+' : unread}</span>}
        </button>
      ) : (
        <button type="button" className="cr-icon-btn cr-bell" aria-label={unread > 0 ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}>
          <Bell className="w-5 h-5" aria-hidden="true" />
          {unread > 0 && <span className="cr-bell__count" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
        </button>
      )}
    </Popover>
  );
};
