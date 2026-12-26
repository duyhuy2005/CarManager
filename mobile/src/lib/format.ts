import dayjs, { type Dayjs } from 'dayjs';
import 'dayjs/locale/vi';
import utcPlugin from 'dayjs/plugin/utc';

dayjs.extend(utcPlugin);
dayjs.locale('vi');

const VN_OFFSET_MINUTES = 7 * 60;

/** Mọi giờ trong ứng dụng là giờ Việt Nam, kể cả khi điện thoại đặt múi giờ khác. Máy chủ trả giờ UTC. */
export const vn = (value?: string | Date | Dayjs): Dayjs => {
  if (typeof value === 'string' && !/(Z|[+-]\d\d:?\d\d)$/.test(value)) value += 'Z';
  return dayjs(value).utcOffset(VN_OFFSET_MINUTES);
};
export const now = () => vn();
export const toApi = (value: Dayjs) => value.toISOString();

/** Ngày không kèm giờ (yyyy-MM-dd), không quy đổi múi giờ */
export const plainDate = (value?: string) => (value ? value.slice(0, 10).split('-').reverse().join('/') : '');
/** "25/12/1999" -> "1999-12-25"; null nếu ngày không có thật */
export function parsePlainDate(text: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(iso) ? iso : null;
}

export const dateTime = (v?: string) => (v ? vn(v).format('HH:mm DD/MM/YYYY') : '');
export const shortDateTime = (v?: string) => (v ? vn(v).format('HH:mm DD/MM') : '');
export const date = (v?: string) => (v ? vn(v).format('DD/MM/YYYY') : '');

// Không dùng toLocaleString: máy Android cũ thiếu dữ liệu vi-VN và sẽ in dấu phẩy
export const number = (n: number) => {
  const rounded = Math.round(n);
  return (rounded < 0 ? '-' : '') + String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};
/** "5 triệu", "7,5 triệu" */
export const million = (n: number) => `${String(Math.round(n / 100_000) / 10).replace('.', ',')} triệu`;
export const money = (n?: number) => `${number(n ?? 0)} đ`;

/** "3 ngày", "5 giờ" kể từ mốc đã qua */
export const since = (v: string) => {
  const hours = now().diff(vn(v), 'hour');
  return hours >= 24 ? `${Math.floor(hours / 24)} ngày` : `${Math.max(1, hours)} giờ`;
};
export const relative = (v: string) => {
  const minutes = now().diff(vn(v), 'minute');
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} giờ trước`;
  return minutes < 7 * 24 * 60 ? `${Math.floor(minutes / 1440)} ngày trước` : date(v);
};

const strip = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
export const withoutAccents = strip;
export const matches = (query: string, ...fields: (string | undefined)[]) => {
  const q = strip(query).toLowerCase().trim();
  return !q || fields.some((f) => f && strip(f).toLowerCase().includes(q));
};
