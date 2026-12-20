export const money = (n?: number | null) => (n == null ? '—' : `${n.toLocaleString('vi-VN')}\u00a0đ`);
