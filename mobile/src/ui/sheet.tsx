import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, Txt } from './base';
import { color, CONTENT_WIDTH, radius } from './theme';

interface SheetProps { visible: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }

/** Khung nhập liệu trượt từ dưới lên */
export function Sheet(props: SheetProps) {
  return (
    <Modal visible={props.visible} transparent statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={props.onClose}>
      <SafeAreaProvider><Body {...props} /></SafeAreaProvider>
    </Modal>
  );
}

function Body({ title, onClose, children, footer }: SheetProps) {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 16);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.root}>
      <Pressable accessibilityLabel="Đóng" style={s.scrim} onPress={onClose} />
      <View accessibilityViewIsModal style={[s.panel, { marginTop: insets.top + 24 }]}>
        <View style={s.head}>
          <Txt v="heading" accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>
          <IconButton icon={X} label="Đóng" onPress={onClose} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={[s.content, { paddingBottom: footer ? 16 : bottom }]}>{children}</ScrollView>
        {footer ? <View style={[s.footer, { paddingBottom: bottom }]}>{footer}</View> : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: color.scrim },
  panel: { width: '100%', maxWidth: CONTENT_WIDTH, flexShrink: 1, backgroundColor: color.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 8, paddingTop: 12, paddingBottom: 4 },
  content: { paddingHorizontal: 20, paddingTop: 8, gap: 16 },
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 10, borderTopWidth: 1, borderTopColor: color.line },
});
