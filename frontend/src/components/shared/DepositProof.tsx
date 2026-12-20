import React, { useEffect, useRef, useState } from 'react';
import { Button, Image } from 'antd';
import { Upload as UploadIcon } from 'lucide-react';
import { rentalsApi } from '../../api';
import { message } from '../../antdStatic';

/** Ảnh biên lai chuyển khoản cọc: tải bằng phiên đăng nhập (không mở được bằng đường link trần) */
export const DepositProofImage: React.FC<{ rentalId: number; version?: number; className?: string }> = ({ rentalId, version, className }) => {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let url: string | null = null;
    let alive = true;
    setFailed(false);
    rentalsApi.getDepositProof(rentalId)
      .then((blob) => { url = URL.createObjectURL(blob); if (alive) setSrc(url); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [rentalId, version]);
  if (failed) return <span className="text-xs text-stone-500">Không mở được ảnh biên lai</span>;
  if (!src) return <span className="text-xs text-stone-500">Đang tải ảnh biên lai</span>;
  return <Image src={src} alt="Ảnh biên lai chuyển khoản cọc" className={className ?? 'max-h-48 rounded-lg border border-stone-200 object-contain'} />;
};

/** Khách chọn ảnh chụp màn hình giao dịch chuyển cọc rồi mới báo đã chuyển */
export const DepositProofUpload: React.FC<{ rentalId: number; hasProof: boolean; onUploaded: () => void }> = ({ rentalId, hasProof, onUploaded }) => {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  const pick = async (file?: File) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { message.error('Ảnh vượt quá 10 MB.'); return; }
    setBusy(true);
    try {
      const res = await rentalsApi.uploadDepositProof(rentalId, file);
      message.success(res.message);
      setVersion((v) => v + 1);
      onUploaded();
    } catch (e: any) {
      message.error(e.response?.data?.message || 'Không tải được ảnh.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="text-[11px] text-slate-600">Ảnh chụp màn hình giao dịch, thấy số tiền, nội dung chuyển khoản và thời gian.</div>
      {hasProof && <DepositProofImage rentalId={rentalId} version={version} />}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} aria-label="Chọn ảnh biên lai" />
      <Button size="small" icon={<UploadIcon className="w-3.5 h-3.5" />} loading={busy} onClick={() => input.current?.click()}>
        {hasProof ? 'Đổi ảnh biên lai' : 'Tải ảnh biên lai chuyển khoản'}
      </Button>
    </div>
  );
};
