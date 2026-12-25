// Gói qrcode chỉ khai báo kiểu cho bản đầy đủ; ứng dụng chỉ cần phần tạo ma trận, không cần phần vẽ ra tệp
declare module 'qrcode/lib/core/qrcode' {
  export function create(text: string, options?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' }): { modules: { size: number; data: Uint8Array } };
}
