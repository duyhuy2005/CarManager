// Tạo nội dung mã VietQR (chuẩn EMVCo của NAPAS) ngay trên trình duyệt.
// Không gọi dịch vụ ngoài, nên mã đơn và số tiền của khách không rời khỏi trang.

const field = (id: string, value: string) => id + value.length.toString().padStart(2, '0') + value;

function crc16(text: string) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Nội dung chuyển khoản chỉ giữ chữ không dấu, số và dấu cách, tối đa 25 ký tự */
export const transferNote = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 25);

export function vietQrPayload(bin: string, account: string, amount: number, note: string) {
  const beneficiary = field('00', bin) + field('01', account);
  const merchant = field('00', 'A000000727') + field('01', beneficiary) + field('02', 'QRIBFTTA');
  const body =
    field('00', '01') +
    field('01', amount > 0 ? '12' : '11') +
    field('38', merchant) +
    field('53', '704') +
    (amount > 0 ? field('54', String(Math.round(amount))) : '') +
    field('58', 'VN') +
    (note ? field('62', field('08', transferNote(note))) : '') +
    '6304';
  return body + crc16(body);
}
