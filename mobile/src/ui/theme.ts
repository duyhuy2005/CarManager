import { createContext, useContext } from 'react';

export const color = {
  ink: '#10241a', text: '#33443b', muted: '#5b6b62', faint: '#87948d',
  bg: '#f4f7f5', surface: '#ffffff', sunken: '#edf2ef', line: '#dde5e0', lineStrong: '#c3cec8',
  white: '#ffffff', scrim: 'rgba(12, 24, 18, 0.45)', star: '#b7791f',
};

export const radius = { control: 10, card: 14, sheet: 20 };
export interface Accent { main: string; soft: string; dark: string; radius: { control: number; card: number; badge: number } }
/** Khách dùng xanh lá và góc vuông như trang khách trên web; nhân viên và quản trị dùng xanh dương, góc bo như trang quản lý */
export const CUSTOMER_ACCENT: Accent = { main: '#007a3d', soft: '#eef6f1', dark: '#0b3d22', radius: { control: 2, card: 2, badge: 2 } };
export const STAFF_ACCENT: Accent = { main: '#155ce6', soft: '#e8effd', dark: '#10306f', radius: { control: radius.control, card: radius.card, badge: 6 } };
export const AccentContext = createContext<Accent>(CUSTOMER_ACCENT);
export const useAccent = () => useContext(AccentContext);

export const toneColor = {
  neutral: { fg: '#4a5a51', bg: '#e9eeeb' },
  info: { fg: '#1a4fb0', bg: '#e6eefc' },
  good: { fg: '#0a6b38', bg: '#e1f3e8' },
  warn: { fg: '#8a5200', bg: '#fdf0d8' },
  bad: { fg: '#b3261e', bg: '#fce8e6' },
} as const;

export const font = { regular: 'WorkSans_400Regular', medium: 'WorkSans_500Medium', semibold: 'WorkSans_600SemiBold' } as const;
/** Chiều cao tối thiểu của mọi nút bấm, theo khuyến nghị của Android và iOS */
export const TAP = 48;
export const CONTENT_WIDTH = 640;
