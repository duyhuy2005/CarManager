import { Check, Eye, EyeOff, Minus, Plus } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { number } from '@/lib/format';
import { Txt } from './base';
import { color, font, TAP, toneColor, useAccent } from './theme';

interface FieldProps extends Omit<TextInputProps, 'style' | 'onChange'> {
  label: string;
  hint?: string;
  error?: string | null;
  suffix?: string;
}
export function Field({ label, hint, error, suffix, multiline, secureTextEntry, ...input }: FieldProps) {
  const accent = useAccent();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Txt v="label">{label}</Txt>
      <View style={[s.box, { borderRadius: accent.radius.control }, multiline && { minHeight: 96, alignItems: 'flex-start' }, focused && { borderColor: accent.main }, !!error && { borderColor: toneColor.bad.fg }, input.editable === false && { backgroundColor: color.sunken }]}>
        <TextInput
          accessibilityLabel={label} placeholderTextColor={color.faint} maxFontSizeMultiplier={1.4} multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'}
          {...input}
          secureTextEntry={secureTextEntry && !shown}
          onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
          style={[s.input, multiline && { minHeight: 94, paddingTop: 12 }]}
        />
        {suffix ? <Txt v="small" style={{ paddingRight: 14 }}>{suffix}</Txt> : null}
        {secureTextEntry ? (
          <Pressable accessibilityRole="button" accessibilityLabel={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onPress={() => setShown(!shown)} style={s.eye}>
            {shown ? <EyeOff size={20} color={color.muted} strokeWidth={1.75} /> : <Eye size={20} color={color.muted} strokeWidth={1.75} />}
          </Pressable>
        ) : null}
      </View>
      {error ? <Txt v="small" tone="bad">{error}</Txt> : hint ? <Txt v="small">{hint}</Txt> : null}
    </View>
  );
}

/** Ô số nguyên không âm, tự chấm phần nghìn. null khi để trống. */
export function NumberField({ value, onChange, ...rest }: Omit<FieldProps, 'value' | 'onChangeText'> & { value: number | null; onChange: (value: number | null) => void }) {
  return (
    <Field
      {...rest} keyboardType="number-pad" value={value === null ? '' : number(value)}
      onChangeText={(text) => { const digits = text.replace(/\D/g, '').slice(0, 12); onChange(digits ? Number(digits) : null); }}
    />
  );
}

/** Ô ngày gõ tay, tự thêm dấu gạch vì bàn phím số không có dấu này */
export function DateField({ onChangeText, value = '', ...rest }: FieldProps) {
  return (
    <Field
      {...rest} value={value} keyboardType="number-pad" maxLength={10}
      onChangeText={(text) => {
        const d = text.replace(/\D/g, '').slice(0, 8);
        // Đang xoá thì không thêm lại dấu gạch vừa xoá
        const more = text.length > value.length;
        onChangeText?.(d.length > 4 || (d.length === 4 && more) ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 || (d.length === 2 && more) ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
      }}
    />
  );
}

export interface Option<T> { value: T; label: string }
/** Chọn một trong ít mục; tự xuống dòng khi không đủ chỗ */
export function Choice<T extends string | number>({ label, options, value, onChange, error }: { label?: string; options: readonly Option<T>[]; value: T | null; onChange: (value: T) => void; error?: string | null }) {
  return (
    <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {label ? <Txt v="label">{label}</Txt> : null}
      <View style={s.wrap}>{options.map((o) => <Chip key={o.value} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />)}</View>
      {error ? <Txt v="small" tone="bad">{error}</Txt> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress, count }: { label: string; selected?: boolean; onPress: () => void; count?: number }) {
  const accent = useAccent();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: !!selected }} onPress={onPress} style={({ pressed }) => [s.chip, { borderRadius: accent.radius.control }, selected && { backgroundColor: accent.soft, borderColor: accent.main }, pressed && { opacity: 0.75 }]}>
      <Text maxFontSizeMultiplier={1.3} style={[s.chipText, selected && { color: accent.main, fontFamily: font.semibold }]}>{label}{count ? ` ${count}` : ''}</Text>
    </Pressable>
  );
}

/** Dải lọc cuộn ngang */
export function FilterBar<T extends string>({ options, value, onChange }: { options: readonly (Option<T> & { count?: number })[]; value: T; onChange: (value: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
      {options.map((o) => <Chip key={o.value} label={o.label} count={o.count} selected={o.value === value} onPress={() => onChange(o.value)} />)}
    </ScrollView>
  );
}

export function CheckRow({ checked, onChange, children, sub }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode; sub?: string }) {
  const accent = useAccent();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => onChange(!checked)} style={s.check}>
      <View style={[s.tick, checked && { backgroundColor: accent.main, borderColor: accent.main }]}>{checked ? <Check size={16} color={color.white} strokeWidth={2.5} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Txt style={{ color: color.ink }}>{children}</Txt>
        {sub ? <Txt v="small">{sub}</Txt> : null}
      </View>
    </Pressable>
  );
}

export function Stepper({ label, value, onChange, min, max, step = 1, format = String }: { label: string; value: number; onChange: (value: number) => void; min: number; max: number; step?: number; format?: (value: number) => string }) {
  const accent = useAccent();
  const button = (Icon: typeof Plus, name: string, next: number, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name} ${label.toLowerCase()}`} disabled={off} onPress={() => onChange(next)} style={({ pressed }) => [s.step, (off || pressed) && { opacity: 0.4 }]}>
      <Icon size={20} color={color.ink} strokeWidth={1.75} />
    </Pressable>
  );
  return (
    <View style={{ gap: 6 }}>
      <Txt v="label">{label}</Txt>
      <View style={[s.box, { justifyContent: 'space-between', borderRadius: accent.radius.control }]}>
        {button(Minus, 'Giảm', Math.max(min, value - step), value <= min)}
        <Txt v="name" tabular accessibilityLiveRegion="polite">{format(value)}</Txt>
        {button(Plus, 'Tăng', Math.min(max, value + step), value >= max)}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: { minHeight: TAP, borderWidth: 1, borderColor: color.lineStrong, backgroundColor: color.surface, flexDirection: 'row', alignItems: 'center' },
  // outlineStyle chỉ có tác dụng trên web: viền xanh của ô đã báo đang nhập
  input: { flex: 1, minHeight: TAP - 2, paddingHorizontal: 14, paddingVertical: 10, fontFamily: font.regular, fontSize: 16, color: color.ink, outlineStyle: 'none' as 'solid' },
  eye: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, borderWidth: 1, borderColor: color.lineStrong, backgroundColor: color.surface, paddingHorizontal: 14, justifyContent: 'center' },
  chipText: { fontFamily: font.medium, fontSize: 14, color: color.text },
  check: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 44, paddingVertical: 8 },
  tick: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: color.lineStrong, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  step: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
});
