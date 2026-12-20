import dayjs from 'dayjs';

export type HomePeriod = 'TODAY' | '7DAYS' | 'MONTH' | '6MONTHS' | 'YEAR';
export const PERIODS: { key: HomePeriod; label: string; previous: string }[] = [
  { key: 'TODAY', label: 'Hôm nay', previous: 'hôm qua' },
  { key: '7DAYS', label: '7 ngày qua', previous: '7 ngày trước đó' },
  { key: 'MONTH', label: 'Tháng này', previous: 'cùng số ngày tháng trước' },
  { key: '6MONTHS', label: '6 tháng gần nhất', previous: '6 tháng trước đó' },
  { key: 'YEAR', label: 'Năm nay', previous: 'cùng kỳ năm trước' },
];

export interface Range { from: string; to: string }
const STEP = { TODAY: [1, 'day'], '7DAYS': [7, 'day'], MONTH: [1, 'month'], '6MONTHS': [6, 'month'], YEAR: [1, 'year'] } as const;

const startOf = (period: HomePeriod, today: dayjs.Dayjs): dayjs.Dayjs => {
  switch (period) {
    case 'TODAY': return today.startOf('day');
    case '7DAYS': return today.startOf('day').subtract(6, 'day');
    case 'MONTH': return today.startOf('month');
    case '6MONTHS': return today.startOf('month').subtract(5, 'month');
    case 'YEAR': return today.startOf('year');
  }
};

export const currentRange = (period: HomePeriod, today: dayjs.Dayjs): Range => ({ from: startOf(period, today).format('YYYY-MM-DD'), to: today.format('YYYY-MM-DD') });

/** Kỳ trước dừng ở cùng ngày với kỳ này, để không so nửa tháng với cả tháng */
export const previousDay = (period: HomePeriod, today: dayjs.Dayjs) => today.subtract(STEP[period][0], STEP[period][1]);
export const previousRange = (period: HomePeriod, today: dayjs.Dayjs): Range => currentRange(period, previousDay(period, today));

export interface Slot { key: string; label: string; name: string; start: dayjs.Dayjs; end: dayjs.Dayjs }

/** Chia kỳ thành các cột: 3 giờ, ngày hoặc tháng; cột cuối dừng ở hết ngày `today` */
export const slotsOf = (period: HomePeriod, today: dayjs.Dayjs): Slot[] => {
  const start = startOf(period, today);
  const close = today.endOf('day');
  const [size, unit] = period === 'TODAY' ? [3, 'hour'] as const : period === 'YEAR' || period === '6MONTHS' ? [1, 'month'] as const : [1, 'day'] as const;
  const slots: Slot[] = [];
  for (let at = start; at.isBefore(close); at = at.add(size, unit)) {
    const end = at.add(size, unit);
    slots.push({
      key: at.format('YYYY-MM-DD-HH'), start: at, end: end.isAfter(close) ? close : end,
      label: unit === 'hour' ? `${at.hour()}h` : unit === 'month' ? `T${at.month() + 1}` : at.format(period === 'MONTH' ? 'D' : 'DD/MM'),
      name: unit === 'hour' ? `${at.format('DD/MM')}, từ ${at.hour()}h đến ${at.hour() + 3}h` : unit === 'month' ? `Tháng ${at.month() + 1}/${at.year()}` : `Ngày ${at.format('DD/MM/YYYY')}`,
    });
  }
  return slots;
};
