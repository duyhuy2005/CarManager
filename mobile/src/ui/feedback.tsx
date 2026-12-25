import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Txt } from './base';
import { Sheet } from './sheet';
import { color, radius } from './theme';

interface ConfirmOptions { title: string; body?: string; action: string; danger?: boolean }
type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

let showToast: (text: string) => void = () => undefined;
let askConfirm: (pending: Pending) => void = (p) => p.resolve(false);

/** Báo kết quả một việc vừa xong; lỗi thì hiện ngay tại biểu mẫu, không dùng hàm này */
export const toast = (text: string) => showToast(text);
export const confirm = (options: ConfirmOptions) => new Promise<boolean>((resolve) => askConfirm({ ...options, resolve }));

export function FeedbackHost() {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    showToast = (next) => {
      clearTimeout(timer);
      setText(next);
      AccessibilityInfo.announceForAccessibility(next);
      timer = setTimeout(() => setText(null), Math.max(3000, next.length * 60));
    };
    askConfirm = setPending;
    return () => { clearTimeout(timer); showToast = () => undefined; askConfirm = (p) => p.resolve(false); };
  }, []);

  const answer = (ok: boolean) => { pending?.resolve(ok); setPending(null); };
  return (
    <>
      <Sheet visible={!!pending} title={pending?.title ?? ''} onClose={() => answer(false)}>
        {pending?.body ? <Txt>{pending.body}</Txt> : null}
        <Button title={pending?.action ?? ''} kind={pending?.danger ? 'danger' : 'primary'} onPress={() => answer(true)} />
        <Button title="Để sau" kind="secondary" onPress={() => answer(false)} />
      </Sheet>
      {text ? (
        <View style={[s.wrap, { bottom: insets.bottom + 76, pointerEvents: 'none' }]}>
          <View style={s.toast}><Txt v="label" style={{ color: color.white }}>{text}</Txt></View>
        </View>
      ) : null}
    </>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: { backgroundColor: color.ink, borderRadius: radius.control, paddingHorizontal: 16, paddingVertical: 12, maxWidth: 480 },
});
