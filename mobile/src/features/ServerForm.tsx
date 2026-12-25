import { useState } from 'react';
import { apiBaseUrl, defaultApiUrl, normalizeServerUrl, saveServerUrl } from '@/api/baseUrl';
import { Button, Card, Field, FormError, toast, Txt } from '@/ui';

/** Đổi địa chỉ máy chủ, chỉ có trong bản chạy thử */
export function ServerForm({ onSaved }: { onSaved?: () => void }) {
  const [text, setText] = useState(apiBaseUrl());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const url = normalizeServerUrl(text);
    if (!url) { setError('Nhập địa chỉ dạng 192.168.1.10 hoặc http://192.168.1.10:5050/api.'); return; }
    setBusy(true);
    setError(null);
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 6000);
    try {
      const res = await fetch(`${url}/health`, { signal: abort.signal });
      if (!res.ok) throw new Error();
      await saveServerUrl(url === defaultApiUrl() ? null : url);
      setText(url);
      toast('Đã kết nối máy chủ');
      onSaved?.();
    } catch {
      setError(`Không kết nối được ${url}. Kiểm tra backend đang chạy, máy tính và điện thoại chung mạng Wi-Fi, tường lửa cho phép cổng 5050.`);
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  };

  return (
    <Card>
      <Txt>Điện thoại cần địa chỉ mạng nội bộ của máy tính đang chạy backend, không dùng được localhost.</Txt>
      <Field label="Địa chỉ máy chủ" value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="192.168.1.10" />
      <FormError text={error} />
      <Button title="Kiểm tra và lưu" busy={busy} onPress={save} />
    </Card>
  );
}
