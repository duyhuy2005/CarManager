import type { ContractContent, FacilityPolicy, Rental } from '@/api/types';
import { date, dateTime, money, number } from './format';
import { rentalPlate, rentalVehicle } from './rental';

export interface ContractDoc { number: string; partyA: [string, string][]; partyB: [string, string][]; articles: { title: string; lines: string[] }[]; signer: string }

const MISSING = 'Chưa có';

export const LEGAL_BASES = [
  'Bộ luật Dân sự số 91/2015/QH13',
  'Luật Giao thông đường bộ số 23/2008/QH12 và các quy chuẩn kỹ thuật an toàn',
  'Luật Giao dịch điện tử số 20/2023/QH15 về giá trị của chữ ký và chứng từ điện tử',
  'Nghị định 100/2019/NĐ-CP và Nghị định 123/2021/NĐ-CP về xử phạt vi phạm giao thông',
  'Nhu cầu thực tế và thoả thuận tự nguyện, bình đẳng giữa hai bên',
];

/** Nội dung hợp đồng. Đã ký thì lấy bản chụp lúc ký, không lấy dữ liệu hiện tại. */
export function buildContract(r: Rental, content: ContractContent, policy: FacilityPolicy, filled?: { citizenId: string; licence: string; address: string }): ContractDoc {
  const snap = content.snapshot;
  const f = snap?.Facility;
  const account = snap ? f?.DepositAccount && { bank: f.DepositAccount.BankName, no: f.DepositAccount.AccountNumber, name: f.DepositAccount.AccountName }
    : policy.hasDepositAccount ? { bank: policy.depositBankName, no: policy.depositAccountNumber, name: policy.depositAccountName } : null;
  const name = snap?.Customer.FullName ?? content.customer.fullName ?? '';
  const representative = (snap ? f?.RepresentativeName : policy.representativeName) || 'Cơ sở chưa khai báo';
  const title = snap ? f?.RepresentativeTitle : policy.representativeTitle;
  const start = snap?.StartDate ?? r.startDate;
  const end = snap?.EndDate ?? r.endDate;
  return {
    number: `HĐTX-${r.bookingCode}`,
    signer: name,
    partyA: [
      ['Đơn vị', (snap ? f?.Name : policy.facilityName) || 'Cơ sở cho thuê ô tô CarRental Mỹ Hào'],
      ['Đại diện', title ? `${representative}, ${title}` : representative],
      ['Đăng ký kinh doanh', (snap ? f?.BusinessRegistration : policy.businessRegistration) || 'Cơ sở chưa khai báo'],
      ['Địa chỉ', (snap ? f?.Address : policy.facilityAddress) || MISSING],
      ['Tài khoản nhận cọc', account ? `${account.bank ?? ''} ${account.no ?? ''}, ${account.name ?? ''}`.trim() : 'Nhận cọc tại cơ sở'],
    ],
    partyB: [
      ['Họ và tên', name.toUpperCase()],
      ['Số điện thoại', snap?.Customer.PhoneNumber ?? content.customer.phoneNumber ?? MISSING],
      ['Số CCCD', snap?.Customer.CitizenId || filled?.citizenId || content.customer.citizenId || MISSING],
      ['Số GPLX', snap?.Customer.DrivingLicenseNumber || filled?.licence || content.customer.drivingLicenseNumber || MISSING],
      ['Thường trú', snap?.Customer.Address || filled?.address || content.customer.address || MISSING],
    ],
    articles: [
      {
        title: 'Điều 1. Xe thuê, mục đích và thời hạn',
        lines: [
          `Xe ${rentalVehicle(r)}, biển số ${snap?.Vehicle.LicensePlate ?? rentalPlate(r)}. Thuê ${snap?.RentalDays ?? r.rentalDays} ngày, từ ${dateTime(start)} đến ${dateTime(end)}.`,
          `Nơi nhận xe: ${snap?.DeliveryAddress || r.deliveryAddress || 'tại cơ sở của Bên A'}.`,
          'Bên B thuê xe phục vụ đi lại cá nhân, công tác, du lịch chính đáng.',
          'Không chở hàng cấm, vũ khí, ma tuý, chất cháy nổ; không cầm cố, thế chấp, gán nợ, bán hoặc cho bên thứ ba thuê lại dưới bất kỳ hình thức nào.',
        ],
      },
      {
        title: 'Điều 2. Giá thuê và tiền cọc',
        lines: [
          `Đơn giá ${money(snap?.DailyRateSnapshot ?? r.dailyRateSnapshot)} mỗi ngày. Tiền thuê ${money(snap?.BaseRentalFee ?? r.baseRentalFee)}. Tổng thanh toán ${money(snap?.TotalAmount ?? r.totalAmount)}.`,
          `Tiền đặt cọc bảo đảm ${money(snap?.DepositAmount ?? r.depositAmount)} theo Điều 292 và Điều 328 Bộ luật Dân sự 2015, hoàn 100% khi nghiệm thu xe nguyên vẹn.`,
        ],
      },
      {
        title: 'Điều 3. Định mức vận hành và phụ phí',
        lines: [
          `Định mức ${number(policy.kmLimitPerDay)} km mỗi ngày, cộng dồn cả chuyến. Vượt mức tính ${money(policy.excessKmRate)} mỗi km.`,
          `Trễ trong 60 phút đầu không tính phí. Trễ dưới 5 giờ tính ${money(policy.lateFeePerHour)} mỗi giờ, từ 5 giờ tính tròn ngày thuê.`,
          `Trả nhiên liệu đúng mức lúc nhận. Thiếu thì thu theo giá nhiên liệu cộng ${money(policy.fuelServiceFee)} phí nạp.`,
          `Xe bẩn thu ${money(policy.cleaningFeeMin)} đến ${money(policy.cleaningFeeMax)}. Ám mùi thuốc lá, hải sản, sầu riêng thu ${money(policy.deodorizeFee)} khử mùi.`,
        ],
      },
      {
        title: 'Điều 4. Vi phạm giao thông và phạt nguội',
        lines: [
          'Bên B chịu trách nhiệm hành chính và hình sự với mọi vi phạm trật tự an toàn giao thông phát sinh trong thời gian thuê.',
          'Khi có thông báo phạt nguội trong giờ thuê của Bên B, Bên A chuyển hình ảnh và quyết định xử phạt. Bên B tự nộp phạt hoặc chuyển tiền để Bên A nộp thay trong 03 ngày làm việc. Nếu trốn tránh, Bên A chuyển hồ sơ cho cơ quan Công an.',
          'Xe bị tạm giữ do lỗi Bên B thì Bên B vẫn trả tiền thuê theo đơn giá ngày đến khi nhận lại xe, cùng toàn bộ tiền phạt, bến bãi, cứu hộ.',
        ],
      },
      {
        title: 'Điều 5. Quyền và nghĩa vụ của Bên A',
        lines: [
          'Giao xe an toàn, sạch sẽ, đủ giấy tờ hợp lệ và bảo hiểm trách nhiệm dân sự.',
          'Hỗ trợ kỹ thuật và cứu hộ 24/7 khi xe gặp sự cố dọc đường.',
          'Được đơn phương chấm dứt hợp đồng và thu hồi xe ngay nếu Bên B lái xe khi say, mang xe đi cầm cố, dùng xe phạm pháp hoặc ngắt định vị của xe.',
        ],
      },
      {
        title: 'Điều 6. Nghĩa vụ của Bên B',
        lines: [
          'Trực tiếp lái xe, có GPLX hợp lệ; không giao xe cho người không đủ điều kiện.',
          'Không lái xe vào vùng ngập sâu, không nổ máy lại khi xe ngập nước chết máy. Thuỷ kích do vi phạm thì Bên B chịu 100% chi phí sửa chữa chính hãng.',
          'Khi va chạm phải giữ nguyên hiện trường, báo ngay cho Bên A và cơ quan chức năng. Bên B chịu chi phí sửa chữa (hoặc mức miễn thường 2.000.000 đ mỗi vụ nếu có bảo hiểm vật chất) và tiền xe nằm xưởng bằng 70% đơn giá thuê ngày.',
        ],
      },
      {
        title: 'Điều 7. Bất khả kháng, huỷ đơn và chấm dứt',
        lines: [
          'Thiên tai, bão lũ bất thường, lệnh phong toả được xem xét miễn một phần trách nhiệm bồi thường nếu báo trong 06 giờ. Hợp đồng chấm dứt sau khi giao lại xe, đối trừ công nợ và hoàn cọc.',
          'Huỷ từ 72 giờ trước giờ nhận xe hoàn 100% cọc; từ 24 đến dưới 72 giờ hoàn 50%; dưới 24 giờ hoặc không đến nhận xe thì không hoàn. Bên A không giao được xe thì hoàn 100%.',
        ],
      },
      {
        title: 'Điều 8. Giá trị pháp lý và giải quyết tranh chấp',
        lines: [
          'Hợp đồng xác lập bằng giao dịch điện tử theo Luật Giao dịch điện tử số 20/2023/QH15, có giá trị như văn bản giấy.',
          'Tranh chấp không tự hoà giải được thì đưa ra Toà án nhân dân có thẩm quyền tại thị xã Mỹ Hào, tỉnh Hưng Yên. Hai bên đã đọc kỹ và hiểu rõ quyền, nghĩa vụ trước khi ký.',
        ],
      },
      ...(content.appendices?.length ? [{
        title: 'Phụ lục gia hạn',
        lines: content.appendices.map((a, i) => `Phụ lục ${i + 1}, lập ${date(a.createdAt)}${a.channel ? ` qua ${a.channel}` : ''}: giờ trả đổi từ ${dateTime(a.oldEndDate)} sang ${dateTime(a.newEndDate)}, thêm ${money(a.amount)}.${a.note ? ` Lý do: ${a.note}` : ''}`),
      }] : []),
    ],
  };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const table = (rows: [string, string][]) => `<table>${rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table>`;

export function contractHtml(doc: ContractDoc, content: ContractContent) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>
@page{margin:18mm}body{font-family:"Times New Roman",serif;font-size:12.5pt;line-height:1.45;color:#000}
h1{font-size:15pt;text-align:center;margin:18px 0 2px}h2{font-size:12.5pt;margin:14px 0 4px}p{margin:3px 0}.c{text-align:center}
table{width:100%;border-collapse:collapse}td{padding:2px 0;vertical-align:top}td:first-child{width:34%}.s{display:flex;margin-top:24px;page-break-inside:avoid}.s div{flex:1;text-align:center}.g{height:90px}
</style></head><body>
<p class="c"><b>CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br><b>Độc lập - Tự do - Hạnh phúc</b></p>
<h1>HỢP ĐỒNG THUÊ XE Ô TÔ TỰ LÁI</h1><p class="c">Số: ${esc(doc.number)}</p>
${LEGAL_BASES.map((b) => `<p><i>Căn cứ ${esc(b)};</i></p>`).join('')}
<h2>Bên cho thuê (Bên A)</h2>${table(doc.partyA)}<h2>Bên thuê xe (Bên B)</h2>${table(doc.partyB)}
${doc.articles.map((a) => `<h2>${esc(a.title)}</h2>${a.lines.map((l) => `<p>- ${esc(l)}</p>`).join('')}`).join('')}
<div class="s"><div><b>Đại diện Bên A</b><p>(Ký, đóng dấu)</p><div class="g"></div></div>
<div><b>Bên B</b><p>${content.signedAt ? 'Đã ký điện tử' : '(Chưa ký)'}</p><div class="g">${content.signedAt ? `<p><b>${esc(doc.signer)}</b></p><p>${esc(dateTime(content.signedAt))}</p>` : ''}</div></div></div>
${content.signatureSha256 ? `<p style="font-size:9pt">Mã băm nội dung lúc ký (SHA-256): ${esc(content.signatureSha256)}</p>` : ''}
</body></html>`;
}
