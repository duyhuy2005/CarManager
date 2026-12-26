import { CalendarDays, MapPin } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { money } from '@/lib/format';
import { DELIVERY_AREAS, deliveryFee } from '@/lib/pricing';
import { areaText, setArea, setRange, useTripSearch } from '@/state/search';
import { color, List, ListItem, RangeSheet, Sheet, TAP, Txt, useAccent } from '@/ui';

function PickField({ icon: Icon, label, value, onPress }: { icon: LucideIcon; label: string; value: string; onPress: () => void }) {
  const accent = useAccent();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Bấm để đổi`} onPress={onPress} style={({ pressed }) => [s.field, { borderRadius: accent.radius.control }, pressed && { opacity: 0.8 }]}>
      <Icon size={20} color={accent.main} strokeWidth={1.75} />
      <View style={{ flex: 1 }}><Txt v="small">{label}</Txt><Txt v="label" tabular>{value}</Txt></View>
    </Pressable>
  );
}

export function TimeField() {
  const { range } = useTripSearch();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PickField icon={CalendarDays} label="Nhận và trả xe" value={`${range.start.format('HH:mm DD/MM')} – ${range.end.format('HH:mm DD/MM')}`} onPress={() => setOpen(true)} />
      <RangeSheet visible={open} value={range} onClose={() => setOpen(false)} onApply={setRange} />
    </>
  );
}

export function AreaField() {
  const { area } = useTripSearch();
  const [open, setOpen] = useState(false);
  const pick = (name: string | null) => { setArea(name); setOpen(false); };
  return (
    <>
      <PickField icon={MapPin} label="Nhận xe ở" value={areaText(area)} onPress={() => setOpen(true)} />
      <Sheet visible={open} title="Nhận xe ở đâu" onClose={() => setOpen(false)}>
        <Txt>Cơ sở giao xe trong bán kính 20 km, phí 25.000 đ/km, tối thiểu 50.000 đ.</Txt>
        <List>
          <ListItem title="Nhận tại cơ sở" sub="Miễn phí" onPress={() => pick(null)} />
          {DELIVERY_AREAS.map((a) => <ListItem key={a.name} title={a.name} sub={`${a.note}, phí ${money(deliveryFee(a.km))}`} onPress={() => pick(a.name)} />)}
        </List>
      </Sheet>
    </>
  );
}

const s = StyleSheet.create({
  field: { minHeight: TAP + 12, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: color.surface, borderWidth: 1, borderColor: color.lineStrong },
});
