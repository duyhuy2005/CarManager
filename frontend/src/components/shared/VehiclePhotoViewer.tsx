import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import dayjs from 'dayjs';
import { photoUrl } from '../../api';
import type { VehiclePhoto, VehiclePhotoGroup } from '../../types';
import { PHOTO_GROUPS } from '../../vehiclePhotos';
import '../../home.css';

interface Props {
  title: string;
  photos: VehiclePhoto[];
  startUrl?: string;
  onClose: () => void;
}

/** Bộ xem ảnh toàn màn hình: lọc theo nhóm, phím mũi tên, vuốt trên điện thoại */
export const VehiclePhotoViewer: React.FC<Props> = ({ title, photos, startUrl, onClose }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const touchX = useRef(0);
  const [group, setGroup] = useState<VehiclePhotoGroup | 'all'>('all');
  const [index, setIndex] = useState(() => Math.max(0, photos.findIndex((p) => p.url === startUrl)));

  const list = group === 'all' ? photos : photos.filter((p) => p.group === group);
  const current = list[Math.min(index, list.length - 1)];
  const move = (step: number) => setIndex((i) => (i + step + list.length) % list.length);

  useEffect(() => {
    dialog.current?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    strip.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [index, group]);

  if (!current) return null;
  return (
    <dialog
      ref={dialog}
      className="cr-viewer"
      aria-label={`Ảnh xe ${title}`}
      onClose={onClose}
      onKeyDown={(e) => {
        // Không để phím lọt ra hộp thoại bên dưới
        e.stopPropagation();
        if (e.key === 'ArrowRight') move(1);
        if (e.key === 'ArrowLeft') move(-1);
      }}
    >
      <div className="cr-viewer__bar">
        <span className="cr-viewer__title">{title}</span>
        <span>{list.indexOf(current) + 1}/{list.length}</span>
        <button type="button" aria-label="Đóng" onClick={() => dialog.current?.close()}><X className="w-5 h-5" strokeWidth={1.5} /></button>
      </div>
      <div className="cr-viewer__tabs">
        {[{ key: 'all' as const, label: 'Tất cả' }, ...PHOTO_GROUPS].map((g) => {
          const count = g.key === 'all' ? photos.length : photos.filter((p) => p.group === g.key).length;
          if (count === 0) return null;
          return (
            <button key={g.key} type="button" aria-pressed={group === g.key} onClick={() => { setGroup(g.key); setIndex(0); }}>
              {g.label} ({count})
            </button>
          );
        })}
      </div>
      <div
        className="cr-viewer__stage"
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touchX.current;
          if (Math.abs(dx) > 48 && list.length > 1) move(dx < 0 ? 1 : -1);
        }}
      >
        <img key={current.url} src={photoUrl(current.url)} alt={current.note || `${PHOTO_GROUPS.find((g) => g.key === current.group)?.label ?? 'Ảnh'} xe ${title}`} />
        {list.length > 1 && (
          <>
            <button type="button" className="cr-viewer__nav" style={{ left: 12 }} aria-label="Ảnh trước" onClick={() => move(-1)}><ChevronLeft className="w-6 h-6" strokeWidth={1.5} /></button>
            <button type="button" className="cr-viewer__nav" style={{ right: 12 }} aria-label="Ảnh sau" onClick={() => move(1)}><ChevronRight className="w-6 h-6" strokeWidth={1.5} /></button>
          </>
        )}
      </div>
      <p className="cr-viewer__note" aria-live="polite">
        {[current.note, current.addedAt && `Ảnh cập nhật ${dayjs(current.addedAt).format('DD/MM/YYYY')}`].filter(Boolean).join(' · ')}
      </p>
      <div className="cr-viewer__strip" ref={strip}>
        {list.map((p, i) => (
          <button key={p.url} type="button" aria-label={`Xem ảnh ${i + 1}`} aria-current={p === current || undefined} onClick={() => setIndex(i)}>
            <img src={photoUrl(p.url)} alt="" loading="lazy" />
          </button>
        ))}
      </div>
    </dialog>
  );
};
