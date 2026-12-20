// Tìm ảnh minh hoạ sát với chiếc xe chủ xe khai (hãng, dòng, năm, màu) trên Wikimedia Commons.
// Commons cho gọi thẳng từ trình duyệt, không cần khoá API; ảnh có giấy phép mở, phải ghi tác giả.

export type PhotoSlot =
  | 'frontPhotoUrl'
  | 'rearPhotoUrl'
  | 'leftSidePhotoUrl'
  | 'rightSidePhotoUrl'
  | 'interiorPhotoUrl'
  | 'odometerPhotoUrl';

export interface PhotoCredit {
  author: string;
  license: string;
  pageUrl: string;
}

export interface FoundPhoto extends PhotoCredit {
  url: string;
  title: string;
}

export interface VehicleSpec {
  make?: string;
  model?: string;
  year?: number;
  color?: string;
}

const API = 'https://commons.wikimedia.org/w/api.php';

const stripHtml = (s?: string) => (s ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

async function search(query: string, limit = 30): Promise<FoundPhoto[]> {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `filetype:bitmap ${query}`,
    gsrnamespace: '6',
    gsrlimit: String(limit),
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiextmetadatafilter: 'Artist|LicenseShortName',
    iiurlwidth: '800',
    format: 'json',
    origin: '*',
  });
  const res = await fetch(`${API}?${params}`);
  if (!res.ok) return [];
  const data = await res.json();
  const pages = Object.values<any>(data?.query?.pages ?? {}).sort((a, b) => a.index - b.index);
  return pages
    .filter((p) => p.imageinfo?.[0]?.thumburl)
    .map((p) => {
      const info = p.imageinfo[0];
      return {
        title: String(p.title).replace(/^File:/, ''),
        url: info.thumburl,
        pageUrl: info.descriptionurl,
        author: stripHtml(info.extmetadata?.Artist?.value) || 'Không rõ tác giả',
        license: stripHtml(info.extmetadata?.LicenseShortName?.value) || 'Wikimedia Commons',
      };
    });
}

// Tên màu tiếng Việt sang các từ hay gặp trong tên ảnh
const COLOR_WORDS: Record<string, string[]> = {
  trang: ['white', 'weiss', 'blanc'],
  den: ['black', 'schwarz', 'noir'],
  do: ['red', 'rot', 'rouge'],
  bac: ['silver', 'silber'],
  xam: ['grey', 'gray', 'grau'],
  'xanh duong': ['blue', 'blau'],
  'xanh la': ['green', 'grun'],
  xanh: ['blue', 'green', 'blau'],
  vang: ['yellow', 'gelb', 'gold'],
  cam: ['orange'],
  nau: ['brown', 'braun', 'bronze'],
  be: ['beige'],
};

const SLOT_WORDS: Record<PhotoSlot, string[]> = {
  frontPhotoUrl: ['front', 'vorne', 'avant', 'frontal'],
  rearPhotoUrl: ['rear', 'heck', 'back', 'arriere', 'hinten'],
  leftSidePhotoUrl: ['side', 'profile', 'seite', 'left', 'lateral'],
  rightSidePhotoUrl: ['side', 'profile', 'seite', 'right', 'lateral'],
  interiorPhotoUrl: ['interior', 'innenraum', 'cockpit', 'interieur', 'cabin', 'seats'],
  odometerPhotoUrl: ['meter', 'instrument', 'cluster', 'gauge', 'speedometer', 'odometer', 'tacho', 'combimeter', 'display'],
};

const INSIDE_WORDS = ['interior', 'innenraum', 'cockpit', 'interieur', 'dashboard', 'meter', 'instrument', 'gauge', 'speedometer', 'odometer', 'tacho', 'seat', 'seats', 'cabin', 'steering', 'row', 'legroom', 'headliner'];
const DETAIL_WORDS = ['engine', 'motor', 'emblem', 'badge', 'logo', 'wheel', 'rim', 'trunk', 'boot', 'key', 'detail', 'lamp', 'light', 'grille', 'mirror'];

const hasAny = (title: string, words: string[]) => {
  const t = ` ${norm(title)} `;
  return words.some((w) => t.includes(` ${w} `) || t.includes(` ${w}`));
};

function scoreFor(slot: PhotoSlot, hit: FoundPhoto, spec: VehicleSpec, modelTokens: string[]): number {
  const title = norm(hit.title);
  const compact = title.replace(/ /g, '');
  // Ảnh phải đúng dòng xe
  const modelCompact = modelTokens.join('');
  if (modelCompact && !compact.includes(modelCompact)) return -Infinity;

  let score = 0;
  const inside = slot === 'interiorPhotoUrl' || slot === 'odometerPhotoUrl';
  if (hasAny(title, SLOT_WORDS[slot])) score += 6;
  if (inside) {
    if (!hasAny(title, INSIDE_WORDS)) return -Infinity;
    if (slot === 'odometerPhotoUrl' && hasAny(title, ['seat', 'seats', 'rear seat'])) score -= 4;
    if (slot === 'interiorPhotoUrl' && hasAny(title, SLOT_WORDS.odometerPhotoUrl)) score -= 2;
  } else {
    if (hasAny(title, INSIDE_WORDS)) return -Infinity;
    if (hasAny(title, DETAIL_WORDS)) score -= 6;
    // Ảnh taxi, xe cảnh sát, ảnh đặt hai xe cạnh nhau không giống xe cá nhân cho thuê
    if (hasAny(title, ['taxi', 'taxicab', 'police', 'polisi', 'grab'])) score -= 5;
    if (/ (and|vs|und) /.test(title) || hasAny(title, ['comparison'])) score -= 5;
    if (slot !== 'rearPhotoUrl' && hasAny(title, SLOT_WORDS.rearPhotoUrl)) score -= 5;
    if (slot === 'rearPhotoUrl' && hasAny(title, SLOT_WORDS.frontPhotoUrl)) score -= 5;
  }
  if (spec.year) {
    const years = (hit.title.match(/(19|20)\d{2}/g) ?? []).map(Number);
    if (years.includes(spec.year)) score += 4;
    else if (years.some((y) => Math.abs(y - spec.year!) <= 3)) score += 2;
    else if (years.some((y) => Math.abs(y - spec.year!) > 8)) score -= 3;
  }
  if (spec.color && !inside) {
    const key = norm(spec.color);
    const words = COLOR_WORDS[key] ?? Object.entries(COLOR_WORDS).find(([k]) => key.includes(k))?.[1] ?? [];
    if (words.length && hasAny(title, words)) score += 3;
  }
  return score;
}

export const SLOT_ORDER: PhotoSlot[] = [
  'frontPhotoUrl',
  'rearPhotoUrl',
  'leftSidePhotoUrl',
  'rightSidePhotoUrl',
  'interiorPhotoUrl',
  'odometerPhotoUrl',
];

export async function findVehiclePhotos(spec: VehicleSpec): Promise<Partial<Record<PhotoSlot, FoundPhoto>>> {
  const make = spec.make && spec.make !== 'Khác' ? spec.make.trim() : '';
  const model = (spec.model ?? '').trim();
  const base = `${make} ${model}`.trim();
  const modelTokens = norm(model).split(' ').filter(Boolean);

  const queries = [
    spec.year ? `${base} ${spec.year}` : '',
    base,
    `${base} front`,
    `${base} rear`,
    `${base} side view`,
    `${base} interior`,
    `${base} meter`,
    `${base} instrument cluster`,
  ].filter(Boolean);

  const results = await Promise.all(queries.map((q) => search(q).catch(() => [] as FoundPhoto[])));
  const pool = new Map<string, FoundPhoto>();
  results.flat().forEach((h) => pool.set(h.url, h));
  const hits = [...pool.values()];

  const used = new Set<string>();
  const out: Partial<Record<PhotoSlot, FoundPhoto>> = {};
  // Chọn ô khó trước (nội thất, ODO, đuôi) để ô dễ không lấy mất ảnh của chúng
  const order: PhotoSlot[] = ['interiorPhotoUrl', 'odometerPhotoUrl', 'rearPhotoUrl', 'frontPhotoUrl', 'leftSidePhotoUrl', 'rightSidePhotoUrl'];
  for (const slot of order) {
    let best: FoundPhoto | undefined;
    let bestScore = -Infinity;
    for (const h of hits) {
      if (used.has(h.url)) continue;
      const s = scoreFor(slot, h, spec, modelTokens);
      if (s > bestScore) {
        bestScore = s;
        best = h;
      }
    }
    if (best && bestScore > -Infinity) {
      out[slot] = best;
      used.add(best.url);
    }
  }
  return out;
}
