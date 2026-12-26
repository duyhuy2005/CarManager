import type { Dayjs } from 'dayjs';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BlockedInterval } from '@/api/types';
import { dateTime, now, shortDateTime, vn } from '@/lib/format';
import { Button, FormError, IconButton, Txt } from './base';
import { Stepper } from './form';
import { Sheet } from './sheet';
import { color, font, TAP, useAccent } from './theme';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const HALF_HOURS = 48;
const dayKey = (d: Dayjs) => d.format('YYYYMMDD');
const slotOf = (d: Dayjs) => d.hour() * 2 + Math.floor(d.minute() / 30);
const at = (day: Dayjs, slot: number) => day.startOf('day').add(slot * 30, 'minute');
const slotText = (slot: number) => `${String(Math.floor(slot / 2)).padStart(2, '0')}:${slot % 2 ? '30' : '00'}`;

/** Khoảng bận chạm vào [start, end) */
export const overlap = (blocked: BlockedInterval[], start: Dayjs, end: Dayjs) => blocked.find((b) => vn(b.start).isBefore(end) && vn(b.end).isAfter(start));

function Calendar({ start, end, onPick, min, max, blocked = [] }: { start: Dayjs | null; end?: Dayjs | null; onPick: (day: Dayjs) => void; min: Dayjs; max: Dayjs; blocked?: BlockedInterval[] }) {
  const accent = useAccent();
  const [month, setMonth] = useState((start ?? min).startOf('month'));
  const lead = (month.day() + 6) % 7;
  const cells: (Dayjs | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: month.daysInMonth() }, (_, i) => month.add(i, 'day'))];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const from = start && dayKey(start);
  const to = end && dayKey(end);

  return (
    <View style={{ gap: 4 }}>
      <View style={s.monthRow}>
        <IconButton icon={ChevronLeft} label="Tháng trước" onPress={() => { if (month.isAfter(min.startOf('month'))) setMonth(month.subtract(1, 'month')); }} />
        <Txt v="name" accessibilityLiveRegion="polite">Tháng {month.format('M/YYYY')}</Txt>
        <IconButton icon={ChevronRight} label="Tháng sau" onPress={() => { if (month.add(1, 'month').isBefore(max)) setMonth(month.add(1, 'month')); }} />
      </View>
      <View style={s.week}>{WEEKDAYS.map((d) => <Txt key={d} v="small" style={s.weekday}>{d}</Txt>)}</View>
      {weeks.map((week, i) => (
        <View key={i} style={s.week}>
          {week.map((day, j) => {
            if (!day) return <View key={j} style={s.day} />;
            const key = dayKey(day);
            const off = key < dayKey(min) || key > dayKey(max);
            const busy = !off && !!overlap(blocked, day, day.add(1, 'day'));
            const edge = key === from || key === to;
            const inside = !!from && !!to && key > from && key < to;
            return (
              <Pressable
                key={j} disabled={off} onPress={() => onPick(day)} accessibilityRole="button" accessibilityState={{ selected: edge, disabled: off }}
                accessibilityLabel={`${day.format('dddd, D MMMM')}${busy ? ', xe có lịch bận' : ''}`}
                style={[s.day, { borderRadius: accent.radius.control }, inside && { backgroundColor: accent.soft, borderRadius: 0 }, edge && { backgroundColor: accent.main }]}
              >
                <Text allowFontScaling={false} style={[s.dayText, off && { color: color.lineStrong }, busy && !edge && s.dayBusy, edge && { color: color.white, fontFamily: font.semibold }]}>{day.date()}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function DateButton({ label, text, onPress, error }: { label: string; text: string | null; onPress: () => void; error?: string | null }) {
  const round = useAccent().radius.control;
  return (
    <View style={{ gap: 6 }}>
      <Txt v="label">{label}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${text ?? 'chưa chọn'}`} onPress={onPress} style={({ pressed }) => [s.button, { borderRadius: round }, pressed && { opacity: 0.75 }]}>
        <CalendarDays size={20} color={color.muted} strokeWidth={1.75} />
        <Txt style={{ flex: 1, color: text ? color.ink : color.faint }} tabular>{text ?? 'Chọn ngày giờ'}</Txt>
      </Pressable>
      {error ? <Txt v="small" tone="bad">{error}</Txt> : null}
    </View>
  );
}

/** Ô chọn một mốc ngày giờ */
export function DateTimeField({ label, value, onChange, min, max, error }: { label: string; value: Dayjs | null; onChange: (value: Dayjs) => void; min: Dayjs; max: Dayjs; error?: string | null }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Dayjs>(value ?? min);
  const problem = draft.isBefore(min) ? `Chọn từ ${shortDateTime(min.toISOString())} trở đi.` : draft.isAfter(max) ? `Chọn trước ${shortDateTime(max.toISOString())}.` : null;
  return (
    <>
      <DateButton label={label} error={error} text={value ? dateTime(value.toISOString()) : null} onPress={() => { setDraft(value ?? min.add(30 - (min.minute() % 30), 'minute').startOf('minute')); setOpen(true); }} />
      <Sheet visible={open} title={label} onClose={() => setOpen(false)} footer={<Button title={`Chọn ${draft.format('HH:mm, DD/MM')}`} disabled={!!problem} onPress={() => { onChange(draft); setOpen(false); }} />}>
        <Calendar start={draft} onPick={(day) => setDraft(at(day, slotOf(draft)))} min={min} max={max} />
        <Stepper label="Giờ" value={slotOf(draft)} min={0} max={HALF_HOURS - 1} format={slotText} onChange={(slot) => setDraft(at(draft, slot))} />
        <FormError text={problem} />
      </Sheet>
    </>
  );
}

export interface Range { start: Dayjs; end: Dayjs }
const MIN_HOURS = 4;
const MAX_DAYS = 30;
const MAX_ADVANCE_DAYS = 90;

/** Lỗi của khoảng thuê theo quy định của máy chủ; null là hợp lệ */
export function rangeProblem({ start, end }: Range, blocked: BlockedInterval[] = []): string | null {
  if (start.isBefore(now().subtract(30, 'minute'))) return 'Giờ nhận xe đã qua, chọn giờ khác.';
  if (start.isAfter(now().add(MAX_ADVANCE_DAYS, 'day'))) return `Chỉ nhận đặt trước tối đa ${MAX_ADVANCE_DAYS} ngày.`;
  if (end.diff(start, 'minute') < MIN_HOURS * 60) return `Thuê ít nhất ${MIN_HOURS} giờ.`;
  if (end.diff(start, 'minute') > MAX_DAYS * 24 * 60) return `Mỗi đơn thuê tối đa ${MAX_DAYS} ngày.`;
  const busy = overlap(blocked, start, end);
  return busy ? `Xe bận từ ${shortDateTime(busy.start)} đến ${shortDateTime(busy.end)}, chọn giờ khác.` : null;
}

export function RangeSheet({ visible, value, onClose, onApply, blocked }: { visible: boolean; value: Range; onClose: () => void; onApply: (value: Range) => void; blocked?: BlockedInterval[] }) {
  return (
    // key dựng lại phần nháp mỗi lần mở
    visible ? <RangeBody key={value.start.valueOf()} value={value} onClose={onClose} onApply={onApply} blocked={blocked} /> : null
  );
}

function RangeBody({ value, onClose, onApply, blocked }: { value: Range; onClose: () => void; onApply: (value: Range) => void; blocked?: BlockedInterval[] }) {
  const [start, setStart] = useState(value.start);
  const [end, setEnd] = useState<Dayjs | null>(value.end);
  const [endSlot, setEndSlot] = useState(slotOf(value.end));
  const range = end && { start, end };
  const problem = range && rangeProblem(range, blocked);

  const pick = (day: Dayjs) => {
    // Lần bấm đầu chọn ngày nhận, lần sau chọn ngày trả
    if (end || day.isBefore(start.startOf('day'))) { setStart(at(day, slotOf(start))); setEnd(null); } else setEnd(at(day, endSlot));
  };
  return (
    <Sheet
      visible title="Thời gian thuê" onClose={onClose}
      footer={<Button title={range ? 'Áp dụng' : 'Chọn ngày trả xe'} disabled={!range || !!problem} onPress={() => { if (range) { onApply(range); onClose(); } }} />}
    >
      <Txt accessibilityLiveRegion="polite">{range ? `Nhận ${start.format('HH:mm DD/MM')}, trả ${range.end.format('HH:mm DD/MM')}` : `Nhận ${start.format('HH:mm DD/MM')}. Chọn ngày trả xe.`}</Txt>
      <Calendar start={start} end={end} onPick={pick} min={now()} max={now().add(MAX_ADVANCE_DAYS + MAX_DAYS, 'day')} blocked={blocked} />
      {blocked?.length ? <Txt v="small">Ngày gạch ngang là ngày xe có lịch bận.</Txt> : null}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><Stepper label="Giờ nhận" value={slotOf(start)} min={0} max={HALF_HOURS - 1} format={slotText} onChange={(slot) => setStart(at(start, slot))} /></View>
        <View style={{ flex: 1 }}><Stepper label="Giờ trả" value={endSlot} min={0} max={HALF_HOURS - 1} format={slotText} onChange={(slot) => { setEndSlot(slot); if (end) setEnd(at(end, slot)); }} /></View>
      </View>
      <FormError text={problem} />
    </Sheet>
  );
}

/** Mặc định: nhận 8 giờ sáng mai, trả 8 giờ sáng ngày kia */
export const defaultRange = (): Range => {
  const start = now().add(1, 'day').startOf('day').add(8, 'hour');
  return { start, end: start.add(1, 'day') };
};

const s = StyleSheet.create({
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center' },
  day: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontFamily: font.medium, fontSize: 15, color: color.ink, fontVariant: ['tabular-nums'] },
  dayBusy: { color: color.faint, textDecorationLine: 'line-through' },
  button: { minHeight: TAP, borderWidth: 1, borderColor: color.lineStrong, backgroundColor: color.surface, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
});
