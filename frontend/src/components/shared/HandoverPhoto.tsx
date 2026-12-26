import React, { useEffect, useState } from 'react';
import { Image } from 'antd';
import { rentalsApi } from '../../api';

/** Ảnh biên bản giao nhận: tải qua máy chủ kèm quyền đăng nhập, không để lộ đường dẫn công khai */
export const HandoverPhoto: React.FC<{
  rentalId: number;
  path: string;
  alt: string;
  className?: string;
  preview?: boolean;
}> = ({ rentalId, path, alt, className, preview }) => {
  const [loaded, setLoaded] = useState<{ key: string; url: string } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const key = `${rentalId}|${path}`;

  useEffect(() => {
    let objectUrl: string | null = null;
    let live = true;
    rentalsApi.getHandoverPhoto(rentalId, path)
      .then((blob) => {
        if (!live) return;
        objectUrl = URL.createObjectURL(blob);
        setLoaded({ key, url: objectUrl });
      })
      .catch(() => { if (live) setFailedKey(key); });
    return () => {
      live = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [rentalId, path, key]);

  const url = loaded?.key === key ? loaded.url : null;
  if (!url) {
    return (
      <div className={`${className ?? ''} flex items-center justify-center bg-stone-100 text-[11px] text-stone-500`}>
        {failedKey === key ? 'Không tải được ảnh' : 'Đang tải ảnh…'}
      </div>
    );
  }
  const photo = preview
    ? <Image src={url} alt={alt} className={className} />
    : <img src={url} alt={alt} className={className} />;
  if (!path.includes('/mau/')) return photo;
  return (
    <div className="relative">
      {photo}
      <span className="absolute bottom-1 right-1 z-10 pointer-events-none rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">Ảnh mẫu</span>
    </div>
  );
};
