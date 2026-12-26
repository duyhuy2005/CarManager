import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import type { Tone } from '@/lib/rental';
import { color, font, TAP, toneColor, useAccent } from './theme';

const variants = {
  title: { fontFamily: font.semibold, fontSize: 24, lineHeight: 32, color: color.ink, letterSpacing: -0.3 },
  heading: { fontFamily: font.semibold, fontSize: 18, lineHeight: 26, color: color.ink },
  name: { fontFamily: font.medium, fontSize: 16, lineHeight: 24, color: color.ink },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 23, color: color.text },
  label: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: color.ink },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 19, color: color.muted },
} satisfies Record<string, TextStyle>;

export interface TxtProps extends TextProps { v?: keyof typeof variants; tone?: Tone; tabular?: boolean }
export function Txt({ v = 'body', tone, tabular, style, ...rest }: TxtProps) {
  return <Text maxFontSizeMultiplier={1.5} {...rest} style={[variants[v], tone && { color: toneColor[tone].fg }, tabular && { fontVariant: ['tabular-nums'] }, style]} />;
}

export function Card({ children, style, onPress, label }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string }) {
  const round = { borderRadius: useAccent().radius.card };
  if (!onPress) return <View style={[s.card, round, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.card, round, pressed && s.pressed, style]}>
      {children}
    </Pressable>
  );
}

export function Section({ title, action, children, style }: { title?: string; action?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 12 }, style]}>
      {title ? <View style={s.sectionHead}><Txt v="heading" accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>{action}</View> : null}
      {children}
    </View>
  );
}

interface ButtonProps {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'quiet' | 'danger';
  icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}
export function Button({ title, onPress, kind = 'primary', icon: Icon, busy, disabled, compact, style }: ButtonProps) {
  const accent = useAccent();
  const look = {
    primary: { bg: accent.main, fg: color.white, border: accent.main },
    secondary: { bg: color.surface, fg: color.ink, border: color.lineStrong },
    quiet: { bg: 'transparent', fg: accent.main, border: 'transparent' },
    danger: { bg: color.surface, fg: toneColor.bad.fg, border: '#e7b9b5' },
  }[kind];
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress}
      style={({ pressed }) => [s.button, compact && s.buttonCompact, { backgroundColor: look.bg, borderColor: look.border, borderRadius: accent.radius.control }, off && { opacity: 0.5 }, pressed && { opacity: 0.8 }, style]}
    >
      {busy ? <ActivityIndicator color={look.fg} size="small" /> : Icon ? <Icon size={18} color={look.fg} strokeWidth={1.75} /> : null}
      <Text maxFontSizeMultiplier={1.4} style={[s.buttonText, compact && { fontSize: 14 }, { color: look.fg }]}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon: Icon, label, onPress, active, badge, style }: { icon: LucideIcon; label: string; onPress: () => void; active?: boolean; badge?: number; style?: StyleProp<ViewStyle> }) {
  const accent = useAccent();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} mới` : label} accessibilityState={{ selected: active }} onPress={onPress} hitSlop={4} style={({ pressed }) => [s.iconButton, pressed && s.pressed, style]}>
      <Icon size={22} color={active ? accent.main : color.ink} fill={active ? accent.main : 'none'} strokeWidth={1.75} />
      {badge ? <View style={s.dot}><Text allowFontScaling={false} style={s.dotText}>{badge > 9 ? '9+' : badge}</Text></View> : null}
    </Pressable>
  );
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const accent = useAccent();
  return <View style={[s.badge, { backgroundColor: toneColor[tone].bg, borderRadius: accent.radius.badge }]}><Text maxFontSizeMultiplier={1.3} style={[s.badgeText, { color: toneColor[tone].fg }]}>{label}</Text></View>;
}

export function Notice({ tone = 'info', title, children, action }: { tone?: Tone; title?: string; children?: ReactNode; action?: ReactNode }) {
  const accent = useAccent();
  return (
    <View accessibilityRole={tone === 'bad' ? 'alert' : undefined} style={[s.notice, { backgroundColor: toneColor[tone].bg, borderRadius: accent.radius.control }]}>
      {title ? <Txt v="label" tone={tone}>{title}</Txt> : null}
      {typeof children === 'string' ? <Txt v="small" tone={tone} style={{ fontSize: 14, lineHeight: 21 }}>{children}</Txt> : children}
      {action}
    </View>
  );
}
export const FormError = ({ text }: { text?: string | null }) => (text ? <Notice tone="bad">{text}</Notice> : null);

/** Dòng nhãn bên trái, giá trị bên phải */
export function Row({ label, value, strong, tone, children }: { label: string; value?: string; strong?: boolean; tone?: Tone; children?: ReactNode }) {
  return (
    <View style={s.row}>
      <Txt v="small" style={[{ flex: 1, fontSize: 14 }, strong && { color: color.ink, fontFamily: font.medium }]}>{label}</Txt>
      {children ?? <Txt v={strong ? 'name' : 'label'} tone={tone} tabular selectable style={s.rowValue}>{value || 'Chưa có'}</Txt>}
    </View>
  );
}
export const Divider = () => <View style={s.divider} />;

export function ListItem({ icon: Icon, title, sub, right, onPress, danger }: { icon?: LucideIcon; title: string; sub?: string; right?: ReactNode; onPress?: () => void; danger?: boolean }) {
  const fg = danger ? toneColor.bad.fg : color.ink;
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={({ pressed }) => [s.item, pressed && { backgroundColor: color.sunken }]}>
      {Icon ? <Icon size={20} color={danger ? fg : color.muted} strokeWidth={1.75} /> : null}
      <View style={{ flex: 1 }}>
        <Txt v="name" style={{ color: fg }}>{title}</Txt>
        {sub ? <Txt v="small">{sub}</Txt> : null}
      </View>
      {right}
      {onPress && !danger ? <ChevronRight size={18} color={color.faint} strokeWidth={1.75} /> : null}
    </Pressable>
  );
}
export function List({ children }: { children: ReactNode }) {
  const accent = useAccent();
  return <View style={[s.list, { borderRadius: accent.radius.card }]}>{children}</View>;
}

const s = StyleSheet.create({
  card: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, padding: 16, gap: 12 },
  pressed: { opacity: 0.75 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: { minHeight: TAP, borderWidth: 1, paddingHorizontal: 18, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonCompact: { minHeight: 44, paddingHorizontal: 14, paddingVertical: 8 },
  buttonText: { fontFamily: font.semibold, fontSize: 16, textAlign: 'center', flexShrink: 1 },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 4, right: 2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: toneColor.bad.fg, alignItems: 'center', justifyContent: 'center' },
  dotText: { color: color.white, fontFamily: font.semibold, fontSize: 11 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontFamily: font.medium, fontSize: 12, lineHeight: 17 },
  notice: { padding: 14, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  rowValue: { flexShrink: 1, maxWidth: '64%', textAlign: 'right' },
  divider: { height: 1, backgroundColor: color.line },
  list: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, overflow: 'hidden' },
  item: { minHeight: 56, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
});
