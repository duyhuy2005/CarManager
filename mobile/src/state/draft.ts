import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';

const PREFIX = 'draft:';

/**
 * Bản nháp biểu mẫu giao nhận xe. Android có thể tắt ứng dụng khi mở máy ảnh,
 * nên số liệu và ảnh đã gửi phải còn nguyên lúc nhân viên quay lại.
 */
export function useDraft<T extends object>(key: string, initial: T) {
  const [value, setValue] = useState(initial);
  const [ready, setReady] = useState(false);
  const discarded = useRef(false);

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(PREFIX + key)
      .then((text) => { if (live && text) setValue({ ...initial, ...(JSON.parse(text) as Partial<T>) }); })
      .catch(() => undefined)
      .finally(() => { if (live) setReady(true); });
    return () => { live = false; };
    // Chỉ đọc một lần khi mở màn hình
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!ready || discarded.current) return;
    const timer = setTimeout(() => { if (!discarded.current) void AsyncStorage.setItem(PREFIX + key, JSON.stringify(value)).catch(() => undefined); }, 300);
    return () => clearTimeout(timer);
  }, [key, ready, value]);

  const discard = async () => {
    discarded.current = true;
    await AsyncStorage.removeItem(PREFIX + key).catch(() => undefined);
  };
  return { value, setValue, ready, discard };
}

export async function clearDrafts() {
  const keys = await AsyncStorage.getAllKeys().catch(() => [] as readonly string[]);
  await Promise.all(keys.filter((k) => k.startsWith(PREFIX)).map((k) => AsyncStorage.removeItem(k).catch(() => undefined)));
}
