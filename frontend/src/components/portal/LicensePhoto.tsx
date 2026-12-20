import { useEffect, useState } from 'react';
import { Image } from 'antd';
import { authApi } from '../../api';

// Ảnh GPLX nằm trong kho bảo mật: tải bằng phiên đăng nhập rồi hiện qua đường dẫn tạm
export const LicensePhoto = ({ userId }: { userId: number }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'none'>('loading');

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    authApi
      .getLicensePhoto(userId)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        setState('ok');
      })
      .catch(() => !cancelled && setState('none'));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [userId]);

  if (state === 'loading') return <div className="h-48 rounded-lg bg-slate-100 flex items-center justify-center text-xs text-slate-500">Đang tải ảnh GPLX…</div>;
  if (state === 'none' || !url) return <div className="h-48 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-500">Khách chưa tải ảnh GPLX</div>;
  return (
    <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-900">
      <Image src={url} alt="Ảnh mặt trước GPLX của khách" width="100%" className="max-h-72 object-contain" />
    </div>
  );
};
