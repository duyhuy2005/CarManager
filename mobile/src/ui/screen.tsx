import type { UseQueryResult } from '@tanstack/react-query';
import { CloudOff, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorText } from '@/api';
import { vn } from '@/lib/format';
import { Button, Notice, Txt } from './base';
import { color, CONTENT_WIDTH, useAccent } from './theme';

interface ScreenProps {
  children: ReactNode;
  /** Thanh nút cố định ở cuối màn hình */
  footer?: ReactNode;
  onRefresh?: () => Promise<unknown>;
  /** Màn hình ẩn thanh tiêu đề thì phải tự chừa vùng tai thỏ */
  topInset?: boolean;
  /** Màn hình trong tab đã có thanh tab chừa phần đáy */
  inTab?: boolean;
}
export function Screen({ children, footer, onRefresh, topInset, inTab }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try { await onRefresh?.(); } finally { setRefreshing(false); }
  };
  const bottom = inTab ? 0 : insets.bottom;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={topInset ? 0 : insets.top + 44}>
      <ScrollView
        keyboardShouldPersistTaps="handled" style={{ flex: 1 }}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={accent.main} colors={[accent.main]} /> : undefined}
        contentContainerStyle={[s.content, { paddingTop: (topInset ? insets.top : 0) + 16, paddingBottom: (footer ? 0 : bottom) + 24 }]}
      >
        {children}
      </ScrollView>
      {footer ? <View style={[s.footer, { paddingBottom: bottom + 12 }]}><View style={s.footerInner}>{footer}</View></View> : null}
    </KeyboardAvoidingView>
  );
}

export function Loading({ label = 'Đang tải' }: { label?: string }) {
  const accent = useAccent();
  return <View style={s.center} accessibilityLabel={label}><ActivityIndicator size="large" color={accent.main} /></View>;
}

export function Empty({ icon: Icon, title, body, action }: { icon?: LucideIcon; title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={s.center}>
      {Icon ? <Icon size={32} color={color.faint} strokeWidth={1.5} /> : null}
      <Txt v="name" style={{ textAlign: 'center' }}>{title}</Txt>
      {body ? <Txt style={{ textAlign: 'center', maxWidth: 340 }}>{body}</Txt> : null}
      {action}
    </View>
  );
}

/** Ba trạng thái của mọi màn hình có dữ liệu: đang tải, lỗi kèm nút thử lại, có dữ liệu */
export function QueryView<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) {
    return (
      <>
        {query.isError ? <Notice tone="warn">{`Chưa cập nhật được, đang xem dữ liệu lúc ${vn(new Date(query.dataUpdatedAt)).format('HH:mm DD/MM')}. Kéo xuống để thử lại.`}</Notice> : null}
        {children(query.data)}
      </>
    );
  }
  if (query.isError) {
    return <Empty icon={CloudOff} title="Chưa tải được dữ liệu" body={errorText(query.error)} action={<Button title="Thử lại" kind="secondary" busy={query.isFetching} onPress={() => query.refetch()} />} />;
  }
  return <Loading />;
}

const s = StyleSheet.create({
  content: { width: '100%', maxWidth: CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: 16, gap: 20, flexGrow: 1 },
  footer: { backgroundColor: color.surface, borderTopWidth: 1, borderTopColor: color.line, paddingHorizontal: 16, paddingTop: 12 },
  footerInner: { width: '100%', maxWidth: CONTENT_WIDTH, alignSelf: 'center', gap: 10 },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 56, paddingHorizontal: 16 },
});
