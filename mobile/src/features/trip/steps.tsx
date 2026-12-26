import { Check } from 'lucide-react-native';
import { useEffect, useRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import type { Rental } from '@/api';
import { RENTAL_STEPS, rentalStep, type Tone } from '@/lib/rental';
import { Badge, Card, color, Txt, useAccent } from '@/ui';

const STEP_WIDTH = 132;
/** Dải 12 bước, tự cuộn đến bước đang đứng */
export function StepStrip({ rental }: { rental: Rental }) {
  const accent = useAccent();
  const strip = useRef<ScrollViewInstance>(null);
  const current = rentalStep(rental);
  const offset = Math.max(0, (current - 1) * (STEP_WIDTH + 6) - 40);
  useEffect(() => { strip.current?.scrollTo({ x: offset, animated: true }); }, [offset]);
  return (
    <Card>
      <View accessible style={{ gap: 2 }}>
        <Txt v="small">Tiến độ thuê xe</Txt>
        <Txt v="name" style={{ color: accent.main }}>Bước {current}/12: {RENTAL_STEPS[current - 1].title}</Txt>
        <Txt v="small">{RENTAL_STEPS[current - 1].desc}</Txt>
      </View>
      <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} onLayout={() => strip.current?.scrollTo({ x: offset, animated: false })} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 16 }}>
        {RENTAL_STEPS.map(({ title }, i) => {
          const done = i + 1 < current || current === 12;
          const here = i + 1 === current && !done;
          return (
            <View
              key={title} accessible accessibilityLabel={`Bước ${i + 1}, ${title}${done ? ', đã xong' : here ? ', đang ở bước này' : ''}`}
              style={[s.step, { borderRadius: accent.radius.control }, done && { backgroundColor: accent.soft, borderColor: accent.soft }, here && { backgroundColor: accent.main, borderColor: accent.main }]}
            >
              {done ? <Check size={16} color={accent.main} strokeWidth={2.5} /> : <Txt v="label" style={{ color: here ? color.white : color.muted, fontSize: 13 }}>{String(i + 1).padStart(2, '0')}</Txt>}
              <Txt v="small" numberOfLines={2} style={{ flex: 1, fontSize: 12, lineHeight: 16, color: here ? color.white : done ? accent.main : color.muted }}>{title}</Txt>
            </View>
          );
        })}
      </ScrollView>
    </Card>
  );
}

/** Khung việc cần làm ở một bước: số bước, tên bước, tình trạng, nội dung */
export function StepCard({ step, title, badge, children }: { step: number; title: string; badge?: { label: string; tone: Tone }; children: ReactNode }) {
  const accent = useAccent();
  return (
    <Card style={{ borderColor: accent.main, borderWidth: 1.5, gap: 14 }}>
      <View style={s.head}>
        <View style={[s.number, { backgroundColor: accent.main, borderRadius: accent.radius.control }]}><Txt v="name" style={{ color: color.white }}>{step}</Txt></View>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt v="heading" accessibilityRole="header">Bước {step}: {title}</Txt>
          {badge ? <Badge {...badge} /> : null}
        </View>
      </View>
      {children}
    </Card>
  );
}

const s = StyleSheet.create({
  step: { width: STEP_WIDTH, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface },
  head: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  number: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
