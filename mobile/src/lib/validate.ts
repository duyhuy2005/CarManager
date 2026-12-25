/** Quy tắc nhập liệu giống máy chủ, để báo lỗi trước khi gửi. Trả null khi hợp lệ. */
export type Check = string | null;

export const checkUsername = (v: string): Check => (/^[A-Za-z0-9_.]{4,50}$/.test(v.trim()) ? null : 'Tên đăng nhập từ 4 đến 50 ký tự, gồm chữ không dấu, số, dấu chấm hoặc gạch dưới.');
export const checkPassword = (v: string): Check => (v.length >= 8 && v.length <= 100 && /[A-Za-z]/.test(v) && /\d/.test(v) ? null : 'Mật khẩu từ 8 ký tự, có cả chữ và số.');
export const checkName = (v: string): Check => (v.trim().length >= 2 && v.trim().length <= 100 ? null : 'Nhập họ tên đầy đủ như trên CCCD.');
export const checkPhone = (v: string): Check => (/^0\d{9}$/.test(v.trim()) ? null : 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.');
export const checkEmail = (v: string): Check => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) && v.trim().length <= 100 ? null : 'Email chưa đúng, ví dụ ten@vidu.example.');
export const checkOptionalEmail = (v: string): Check => (v.trim() ? checkEmail(v) : null);
export const checkAddress = (v: string): Check => (v.trim().length >= 5 && v.trim().length <= 255 ? null : 'Nhập địa chỉ từ 5 đến 255 ký tự.');
export const checkCitizenId = (v: string): Check => (/^(\d{9}|\d{12})$/.test(v.trim()) ? null : 'Số CCCD gồm 12 chữ số (CMND cũ 9 chữ số).');
export const checkLicenceNumber = (v: string): Check => (/^\d{12}$/.test(v.trim()) ? null : 'Số GPLX gồm 12 chữ số.');
export const checkText = (min: number, max: number, what: string) => (v: string): Check => (v.trim().length >= min && v.trim().length <= max ? null : `${what} từ ${min} đến ${max} ký tự.`);

/** Lỗi đầu tiên theo từng ô; đối tượng rỗng là hợp lệ */
export function collect<K extends string>(checks: Record<K, Check>): Partial<Record<K, string>> {
  return Object.fromEntries(Object.entries<Check>(checks).filter(([, error]) => error)) as Partial<Record<K, string>>;
}
