import crypto from 'node:crypto';
import type {
  AuditLogRecord,
  BookingRecord,
  InviteRecord,
  NoticeRecord,
  SafeUser,
  StoreData,
  TourClientView,
  TourRecord,
  UserGrade,
  UserRecord,
} from './types.ts';

// ---------------------------------------------------------------------------
// Cloudflare D1 binding. The Worker entry calls setDb(env.DB) on every request.
// ---------------------------------------------------------------------------
let currentDb: D1Database | null = null;
let initPromise: Promise<void> | null = null;

export function setDb(db: D1Database): void {
  currentDb = db;
}

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    kakao_id TEXT,
    company TEXT,
    grade TEXT NOT NULL,
    invite_id TEXT,
    approved_at TEXT,
    failed_attempts INTEGER DEFAULT 0,
    locked_until TEXT,
    memo TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS invites (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    default_grade TEXT NOT NULL,
    max_uses INTEGER NOT NULL,
    used_count INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    memo TEXT,
    is_active INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tours (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT,
    location TEXT NOT NULL,
    nights INTEGER NOT NULL,
    days INTEGER NOT NULL,
    holes INTEGER NOT NULL,
    group_size INTEGER NOT NULL,
    summary TEXT,
    is_visible INTEGER NOT NULL,
    is_featured INTEGER NOT NULL,
    items_json TEXT NOT NULL,
    options_json TEXT NOT NULL,
    media_json TEXT NOT NULL,
    itinerary_json TEXT NOT NULL,
    courses_json TEXT NOT NULL,
    hotels_json TEXT NOT NULL,
    inclusions_json TEXT NOT NULL,
    exclusions_json TEXT NOT NULL,
    tips_json TEXT NOT NULL,
    special_notes_json TEXT NOT NULL,
    faqs_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tour_prices (
    tour_id TEXT NOT NULL,
    grade TEXT NOT NULL,
    price_usd_cents INTEGER NOT NULL,
    price_basis TEXT NOT NULL,
    PRIMARY KEY (tour_id, grade)
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    booking_number TEXT UNIQUE NOT NULL,
    user_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    user_phone TEXT NOT NULL,
    user_company TEXT,
    user_grade TEXT NOT NULL,
    client_name TEXT NOT NULL,
    tour_id TEXT NOT NULL,
    tour_code TEXT NOT NULL,
    tour_title TEXT NOT NULL,
    start_date TEXT NOT NULL,
    people INTEGER NOT NULL,
    hotel_grade TEXT NOT NULL,
    guide_type TEXT NOT NULL,
    single_room_count INTEGER NOT NULL,
    airport_pickup INTEGER NOT NULL,
    single_cart_rounds INTEGER NOT NULL,
    weekend_rounds INTEGER NOT NULL,
    third_round_course TEXT,
    request_note TEXT,
    base_price_usd_cents INTEGER NOT NULL,
    estimate_usd_cents INTEGER NOT NULL,
    final_usd_cents INTEGER,
    exchange_rate_krw INTEGER NOT NULL,
    status TEXT NOT NULL,
    admin_memo TEXT,
    breakdown_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notices (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    body TEXT NOT NULL,
    is_pinned INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    admin_id TEXT NOT NULL,
    admin_name TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL,
    before_val TEXT,
    after_val TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS community_posts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_company TEXT,
    author_grade TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    rating INTEGER,
    views_count INTEGER DEFAULT 0,
    likes_count INTEGER DEFAULT 0,
    comments_count INTEGER DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS community_comments (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_grade TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );
`;

/** Creates tables (idempotent) and seeds demo data on first use. */
async function getDb(): Promise<D1Database> {
  if (!currentDb) throw new Error('D1 database binding (DB) is not configured.');
  const db = currentDb;
  if (!initPromise) {
    initPromise = (async () => {
      const statements = SCHEMA_SQL.split(';')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => db.prepare(s));
      await db.batch(statements);
      await seedDatabaseIfEmpty(db);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return db;
}

// ---------------------------------------------------------------------------
// Password hashing: PBKDF2-SHA256 via WebCrypto (native, fast enough for Workers)
// ---------------------------------------------------------------------------
const PBKDF2_ITERATIONS = 100_000; // Workers' maximum

function toHex(buf: ArrayBuffer | Uint8Array): string {
  return Array.from(new Uint8Array(buf as ArrayBuffer), (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await globalThis.crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await globalThis.crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 512);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, iterStr, saltHex, keyHex] = stored.split('$');
  if (scheme !== 'pbkdf2' || !iterStr || !saltHex || !keyHex) return false;
  const expected = fromHex(keyHex);
  const actual = await derive(password, fromHex(saltHex), Number(iterStr));
  if (expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ actual[i];
  return diff === 0;
}

export function toSafeUser(user: UserRecord): SafeUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    kakaoId: user.kakaoId,
    company: user.company,
    grade: user.grade,
    approvedAt: user.approvedAt,
    memo: user.memo,
    createdAt: user.createdAt,
  };
}

function mapUser(r: any): UserRecord {
  return {
    id: r.id,
    email: r.email,
    passwordHash: r.password_hash,
    name: r.name,
    phone: r.phone,
    kakaoId: r.kakao_id,
    company: r.company,
    grade: r.grade as UserGrade,
    inviteId: r.invite_id,
    approvedAt: r.approved_at,
    failedAttempts: r.failed_attempts,
    lockedUntil: r.locked_until,
    memo: r.memo,
    createdAt: r.created_at,
  };
}

export async function getUserById(id: string): Promise<UserRecord | null> {
  const db = await getDb();
  const row = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  return row ? mapUser(row) : null;
}

// ---------------------------------------------------------------------------
// Sessions (D1-backed so they survive across Worker isolates)
// ---------------------------------------------------------------------------
export const sessionStore = {
  async get(token: string): Promise<{ userId: string; expiresAt: number } | null> {
    const db = await getDb();
    const row = await db.prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?').bind(token).first<{ user_id: string; expires_at: number }>();
    return row ? { userId: row.user_id, expiresAt: row.expires_at } : null;
  },
  async set(token: string, entry: { userId: string; expiresAt: number }): Promise<void> {
    const db = await getDb();
    await db.batch([
      db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),
      db.prepare('INSERT OR REPLACE INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').bind(token, entry.userId, entry.expiresAt),
    ]);
  },
  async delete(token: string): Promise<void> {
    const db = await getDb();
    await db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
  },
};

async function seedDatabaseIfEmpty(db: D1Database) {
  const row = await db.prepare('SELECT COUNT(*) as cnt FROM users').first<{ cnt: number }>();
  if (row && row.cnt > 0) return;

  const stmts: D1PreparedStatement[] = [];
  const run = (stmt: D1PreparedStatement, ...args: unknown[]) => {
    stmts.push(stmt.bind(...args.map((v) => (v === undefined ? null : v))));
  };
  const pwAdmin = await hashPassword('admin1234!');
  const pwGolf = await hashPassword('golf1234!');

  const now = new Date().toISOString();

  // Seed invites
  const insertInvite = db.prepare(`
    INSERT INTO invites (id, code, default_grade, max_uses, used_count, expires_at, memo, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  run(insertInvite, 'inv-1', 'GD-VIP-2026', 'member', 30, 2, '2027-12-31', '국내 VIP 동호회 및 개인 골퍼 전용 초대코드', 1, '2026-11-01T09:00:00.000Z');
  run(insertInvite, 'inv-2', 'PARTNER-KR01', 'partner', 15, 1, '2027-06-30', '협력 여행사·랜드사 에이전트 B2B 코드', 1, '2026-11-05T09:00:00.000Z');

  // Seed users
  const insertUser = db.prepare(`
    INSERT INTO users (id, email, password_hash, name, phone, kakao_id, company, grade, invite_id, approved_at, failed_attempts, locked_until, memo, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  run(insertUser, 'usr-admin', 'admin@greendiscovery.kr', pwAdmin, '이정훈', '010-2840-9100', 'intragroup_admin', '인트라 그룹 · 그린 디스커버리', 'admin', null, '2026-10-01T00:00:00.000Z', 0, null, '총괄 운영 관리자 (라오스 현지 직영)', '2026-10-01T00:00:00.000Z');
  run(insertUser, 'usr-member', 'member@greendiscovery.kr', pwGolf, '김민수', '010-4512-3388', 'minsoo_golf', '강남 이글스 동호회', 'member', 'inv-1', '2026-11-10T10:20:00.000Z', 0, null, '연 2회 라오스 라운딩 단골 회원', '2026-11-10T09:00:00.000Z');
  run(insertUser, 'usr-partner', 'partner@greendiscovery.kr', pwGolf, '박지연', '010-7789-4210', 'seoultour_jy', '서울투어 파트너스', 'partner', 'inv-2', '2026-11-12T14:00:00.000Z', 0, null, 'B2B VIP 골프 전담 에이전시', '2026-11-12T11:30:00.000Z');
  run(insertUser, 'usr-pending', 'pending@greendiscovery.kr', pwGolf, '최준호', '010-9123-5540', 'junho_choi', '분당 싱글즈', 'pending', 'inv-1', null, 0, null, '신규 가입 신청 — 관리자 승인 대기 중', '2026-12-07T08:15:00.000Z');

  // Seed tours
  const insertTour = db.prepare(`
    INSERT INTO tours (id, code, title, subtitle, location, nights, days, holes, group_size, summary, is_visible, is_featured, items_json, options_json, media_json, itinerary_json, courses_json, hotels_json, inclusions_json, exclusions_json, tips_json, special_notes_json, faqs_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const toursData: TourRecord[] = [
    {
      id: 'tour-ttl-3n01v',
      code: 'TTL-3N01V',
      title: '비엔티안 54홀 자유형',
      subtitle: 'Lake View · Long Vien 18H × 3라운드 · 노옵션 · 노쇼핑',
      location: '라오스 비엔티안',
      nights: 3,
      days: 4,
      holes: 54,
      groupSize: 4,
      summary:
        '인트라 그룹과 그린 디스커버리가 직접 운영하는 비엔티안 핵심 54홀 패키지입니다. 시내 접근성이 뛰어난 4성·4.5성 호텔과 레이크뷰·롱비엔 3라운드, 전 일정 전용 미니밴과 현지 가이드, 라오스 전통안마 1.5시간을 포함했습니다.',
      isVisible: true,
      isFeatured: true,
      items: [
        { id: 'item-1', sort: 1, category: 'hotel', name: '4성급 또는 4.5성급 트윈 (선택)', days: '3박', units: '2실', note: '2인 1실 · 조식 포함' },
        { id: 'item-2', sort: 2, category: 'golf', name: 'Lake View Golf Club 18H (1라운드)', days: '1일', units: '4명', note: '그린피 · 캐디피 · 2인 1카트 포함' },
        { id: 'item-3', sort: 3, category: 'golf', name: 'Long Vien Golf Club 18H (2라운드)', days: '1일', units: '4명', note: '그린피 · 캐디피 · 2인 1카트 포함' },
        { id: 'item-4', sort: 4, category: 'golf', name: 'Long Vien 또는 Lake View 18H (3라운드)', days: '1일', units: '4명', note: '사전 선택 가능 (동일 조건)' },
        { id: 'item-5', sort: 5, category: 'guide', name: '라오 현지 전담 가이드', days: '4일', units: '1명', note: '한국인·한국어 가능 가이드 옵션 선택 가능' },
        { id: 'item-6', sort: 6, category: 'car', name: '전용 미니밴 (기사·유류 포함)', days: '3일', units: '1대', note: '호텔 ↔ 골프장 ↔ 시내 식당 이동' },
        { id: 'item-7', sort: 7, category: 'massage', name: '라오스 전통안마 (1.5시간)', days: '1회', units: '4명', note: '라운딩 후 피로 회복 프로그램' },
      ],
      options: [
        { id: 'opt-hotel-45', code: 'HOTEL_45_UPGRADE', name: '4.5성 호텔 업그레이드', description: '3박 2실(4인 1조) 기준 프리미엄 부티크·리조트 객실 배정', priceUsdCents: 12000, unit: 'per_group', unitLabel: '3박 2실 총액', isAuto: true },
        { id: 'opt-single-room', code: 'SINGLE_ROOM', name: '1인 1실 싱글룸', description: '1박당 $20 (3박 총 $60 / 1인 기준)', priceUsdCents: 2000, unit: 'per_night_per_person', unitLabel: '1박 / 1인', isAuto: true },
        { id: 'opt-weekend', code: 'WEEKEND_TEEOFF', name: '주말·공휴일 티오프 할증', description: '토·일·현지 공휴일 티오프 시 라운드당 $15 적용 (골프장별 $10~$15)', priceUsdCents: 1500, unit: 'per_round', unitLabel: '1인 / 라운드', isAuto: true },
        { id: 'opt-korean-guide', code: 'KOREAN_GUIDE', name: '한국인·한국어 능통 가이드 업그레이드', description: '현지 라오 가이드 대신 한국어 전담 케어 배정 (4일 전체)', priceUsdCents: 16000, unit: 'per_group', unitLabel: '4일 / 1팀', isAuto: true },
        { id: 'opt-airport', code: 'AIRPORT_PICKUP', name: '공항 왕복 송영', description: '1인 $25 (도착 후 현지 스태프 직접 지불 가능, 예상 견적 반영)', priceUsdCents: 2500, unit: 'per_person', unitLabel: '1인 왕복', isAuto: true },
        { id: 'opt-single-cart', code: 'SINGLE_CART', name: '싱글카트 (1인 1카트)', description: '레이크뷰 $25 / 롱비엔 $15 (메콩·부영 등 $10~$15)', priceUsdCents: 2000, unit: 'per_round', unitLabel: '1대 / 라운드', isAuto: false },
      ],
      media: [
        { id: 'med-1', type: 'hero', url: '/src/assets/images/hero_vientiane_golf_1796726140695.jpg', caption: '비엔티안 챔피언십 코스의 이른 아침 페어웨이 전경', sort: 1 },
        { id: 'med-2', type: 'golf', url: '/src/assets/images/course_lake_view_1796726139232.jpg', caption: 'Lake View Golf Club — 호수와 어우러진 시그니처 파4 홀', sort: 2 },
        { id: 'med-3', type: 'golf', url: '/src/assets/images/course_long_vien_1796726138757.jpg', caption: 'Long Vien Golf Club — 넓은 페어웨이와 정교한 벙커 배치', sort: 3 },
        { id: 'med-4', type: 'hotel', url: '/src/assets/images/resort_pool_terrace_1796760516065.jpg', caption: '4.5성 메콩강변 리조트 풀사이드 테라스 · 조용한 휴식 공간', sort: 4 },
        { id: 'med-5', type: 'hotel', url: '/src/assets/images/hotel_luxury_twin_1796726141345.jpg', caption: '4.5성급 트윈 객실 — 여유로운 공간과 티크우드 인테리어', sort: 5 },
        { id: 'med-6', type: 'hotel', url: '/src/assets/images/hotel_4star_boutique_1796760516412.jpg', caption: '시내 4성급 부티크 트윈 객실 — 야시장·맛집 차량 10분 접근성', sort: 6 },
        { id: 'med-7', type: 'car', url: '/src/assets/images/club_vip_minivan_1796760513320.jpg', caption: '전 일정 전용 VIP 미니밴 — 공항·호텔·골프장 프라이빗 이동', sort: 7 },
        { id: 'med-8', type: 'dining', url: '/src/assets/images/clubhouse_dining_terrace_1796760516522.jpg', caption: '18번 홀이 내려다보이는 클럽하우스 테라스 라운지', sort: 8 },
        { id: 'med-9', type: 'spa', url: '/src/assets/images/spa_lao_massage_1796726142226.jpg', caption: '라운딩 후 즐기는 라오스 전통안마 1.5시간 프라이빗 룸', sort: 9 },
      ],
      itinerary: [
        { day: 1, title: '인천 출발 · 비엔티안 도착 및 호텔 체크인', schedule: ['비엔티안 왓타이 국제공항 도착 후 현지 전담 스태프 미팅', '호텔 체크인 및 휴식 (메콩강 야시장·로컬 맛집 안내 가능)'], meals: '불포함 (자유석식)', stay: '비엔티안 4성 또는 4.5성 호텔' },
        { day: 2, title: '1라운드 — Lake View Golf Club 18H · 전통안마', schedule: ['호텔 조식 후 전용 미니밴으로 Lake View C.C 이동', 'Lake View 18홀 라운딩 (그린피 · 캐디 · 2인 1카트 포함)', '라운딩 종료 후 라오스 전통안마 1.5시간으로 피로 회복'], meals: '조식 (호텔식)', stay: '비엔티안 4성 또는 4.5성 호텔' },
        { day: 3, title: '2라운드 — Long Vien Golf Club 18H · 자유 시내 투어', schedule: ['호텔 조식 후 Long Vien C.C 이동 및 18홀 라운딩', '오후 시내 자유 일정 및 추천 현지 맛집·루프탑 라운지 안내'], meals: '조식 (호텔식)', stay: '비엔티안 4성 또는 4.5성 호텔' },
        { day: 4, title: '3라운드 — Lake View 또는 Long Vien 18H · 귀국', schedule: ['호텔 조식 및 체크아웃 후 선택 골프장 18홀 3라운드 진행', '클럽하우스 샤워 및 환복 후 공항 이동, 비엔티안 출발'], meals: '조식 (호텔식)', stay: '기내 (또는 당일 귀국)' },
      ],
      courses: [
        { name: 'Lake View Golf Club', koreanName: '레이크뷰 골프 클럽', holes: 18, par: 72, singleCartUsd: '$25 / 라운드', description: '비엔티안 공항에서 약 20분 거리에 위치한 도심형 명문 코스입니다.', highlights: ['전동 카트 페어웨이 진입 가능', '깔끔한 클럽하우스 한식·현지식 메뉴', '전략적인 레이크 사이드 9번·18번 홀'], imageUrl: '/src/assets/images/course_lake_view_1796726139232.jpg' },
        { name: 'Long Vien Golf Club', koreanName: '롱비엔 골프 클럽', holes: 18, par: 72, singleCartUsd: '$13~$15 / 라운드', description: '탁 트인 평야 위에 조성된 리조트형 챔피언십 코스입니다.', highlights: ['한국인 방문객이 선호하는 쾌적한 락커룸', '합리적인 싱글카트 요금', '일몰이 아름다운 야자수 조경'], imageUrl: '/src/assets/images/course_long_vien_1796726138757.jpg' },
      ],
      hotels: [
        { grade: '4star', label: '4성급 트윈 (기본 포함)', exampleNames: '비엔티안 시내 4성 비즈니스·부티크 호텔', roomType: '스탠다드 / 디럭스 트윈 (2인 1실 · 2실)', upgradeUsdCentsPerGroup: 0, features: ['시내 주요 식당·야시장 도보 및 차량 10분', '매일 아침 호텔 조식 뷔페 포함', '안정적인 온수·와이파이 및 세탁 서비스 안내'], imageUrl: '/src/assets/images/hotel_4star_boutique_1796760516412.jpg' },
        { grade: '4.5star', label: '4.5성급 트윈 (선택 업그레이드)', exampleNames: '메콩강변 리조트형 4.5성 호텔 / 상위 부티크', roomType: '프리미엄 디럭스 트윈 (2인 1실 · 2실)', upgradeUsdCentsPerGroup: 12000, features: ['여유로운 객실 면적 및 발코니/라운지 이용', '수영장·피트니스 등 부대시설 강화', '조용한 휴양형 리조트 컨디션'], imageUrl: '/src/assets/images/hotel_luxury_twin_1796726141345.jpg' },
      ],
      inclusions: [
        '전 일정 4성(또는 선택 4.5성) 트윈 객실 3박 (2인 1실 · 조식 포함)',
        '그린피 + 캐디피 + 카트비 (18홀 × 3라운드 · 총 54홀)',
        '전용 미니밴 차량 및 유류대, 전담 기사 (3일)',
        '라오 현지 전담 가이드 케어 (4일)',
        '라오스 전통안마 1.5시간 (1회 · 4인 전원)',
      ],
      exclusions: [
        '왕복 항공권 및 여행자 보험',
        '호텔 조식 외 중·석식 일체',
        '공항 왕복 송영비 ($25 / 1인)',
        '기사·로컬 가이드·캐디 팁 및 개인 매너팁',
        '1인 1실 싱글룸, 싱글카트, 주말·공휴일 티오프 추가금',
      ],
      tips: [
        { target: '전용 기사 · 로컬 가이드', amount: '1일 $10', note: '일정 중 현지에서 직접 전달' },
        { target: '전담 캐디 (18홀 기준)', amount: '300,000 ~ 350,000 Kip ($14~$15)', note: '라운드 종료 후 1인 1캐디 직접 지불' },
      ],
      specialNotes: [
        'No Option · No Shopping 원칙: 강제 쇼핑센터 방문이나 불필요한 옵션 투어가 전혀 없습니다.',
        '환율 기준: 원화 계좌 송금 시 송금일 기준 네이버 송금환율(전신환 매도율)을 적용합니다.',
      ],
      faqs: [
        { q: '견적서 금액 $1,950은 1인 기준인가요, 4인 1팀 총액인가요?', a: '기본 상품 기준(TTL-3N01V)은 4인 1조 팀 총액 $1,950을 기준으로 구성되어 있습니다.' },
        { q: '결제는 언제, 어떤 방식으로 진행되나요?', a: '본 폐쇄몰에서는 온라인 카드 결제를 받지 않으며, 확정 견적서 발행 후 안내된 계좌로 송금일 환율 기준 입금해 주시면 됩니다.' },
      ],
    },
    {
      id: 'tour-ttl-4n02v',
      code: 'TTL-4N02V',
      title: '비엔티안 · 메콩 72홀 프리미엄',
      subtitle: 'Lake View · Long Vien · 메콩 C.C 4박 5일 · 4.5성 고정',
      location: '라오스 비엔티안',
      nights: 4,
      days: 5,
      holes: 72,
      groupSize: 4,
      summary: '4박 5일간 비엔티안 대표 3개 구장을 모두 경험하는 72홀 집중 라운딩 패키지입니다.',
      isVisible: true,
      isFeatured: false,
      items: [
        { id: 'i2-1', sort: 1, category: 'hotel', name: '4.5성급 프리미엄 트윈', days: '4박', units: '2실', note: '2인 1실 · 조식 포함' },
        { id: 'i2-2', sort: 2, category: 'golf', name: 'Lake View · Long Vien · 메콩 C.C 18H × 4R', days: '4일', units: '4명', note: '총 72홀' },
        { id: 'i2-3', sort: 3, category: 'guide', name: '한국어 전담 가이드', days: '5일', units: '1명', note: '공항 미팅부터 출국까지 케어' },
        { id: 'i2-4', sort: 4, category: 'car', name: '전용 VIP 미니밴', days: '4일', units: '1대', note: '기사·유류 포함' },
        { id: 'i2-5', sort: 5, category: 'massage', name: '라오스 전통안마 (1.5시간 × 2회)', days: '2회', units: '4명', note: '2·3일차 라운딩 후 진행' },
      ],
      options: [
        { id: 'opt2-single-room', code: 'SINGLE_ROOM', name: '1인 1실 싱글룸', description: '1박당 $25 (4박 $100 / 1인)', priceUsdCents: 2500, unit: 'per_night_per_person', unitLabel: '1박 / 1인', isAuto: true },
        { id: 'opt2-weekend', code: 'WEEKEND_TEEOFF', name: '주말·공휴일 티오프 할증', description: '토·일 라운드당 $15 적용', priceUsdCents: 1500, unit: 'per_round', unitLabel: '1인 / 라운드', isAuto: true },
        { id: 'opt2-airport', code: 'AIRPORT_PICKUP', name: '공항 왕복 송영', description: '1인 $25', priceUsdCents: 2500, unit: 'per_person', unitLabel: '1인 왕복', isAuto: true },
      ],
      media: [
        { id: 'med2-1', type: 'hero', url: '/src/assets/images/resort_pool_terrace_1796760516065.jpg', caption: '4.5성 메콩 리조트 고정 & 72홀 프리미엄 일정', sort: 1 },
        { id: 'med2-2', type: 'golf', url: '/src/assets/images/course_long_vien_1796726138757.jpg', caption: 'Long Vien Golf Club', sort: 2 },
        { id: 'med2-3', type: 'golf', url: '/src/assets/images/course_lake_view_1796726139232.jpg', caption: 'Lake View Golf Club', sort: 3 },
      ],
      itinerary: [
        { day: 1, title: '비엔티안 도착 및 리조트 체크인', schedule: ['공항 미팅 후 리조트 체크인'], meals: '불포함', stay: '4.5성 리조트 호텔' },
        { day: 2, title: '1라운드 — Lake View 18H · 전통안마 1회', schedule: ['오전 티오프 후 휴식 및 전통안마'], meals: '조식', stay: '4.5성 리조트 호텔' },
        { day: 3, title: '2라운드 — Long Vien 18H', schedule: ['롱비엔 18홀 라운딩'], meals: '조식', stay: '4.5성 리조트 호텔' },
        { day: 4, title: '3라운드 — 메콩 C.C 18H · 전통안마 2회', schedule: ['메콩 코스 18홀 라운딩'], meals: '조식', stay: '4.5성 리조트 호텔' },
        { day: 5, title: '4라운드 — 선택 18H · 출국', schedule: ['마지막 18홀 라운딩 후 공항 샌딩'], meals: '조식', stay: '귀국' },
      ],
      courses: [
        { name: 'Lake View Golf Club', koreanName: '레이크뷰 골프 클럽', holes: 18, par: 72, singleCartUsd: '$25 / 라운드', description: '도심과 가까운 대표 코스', highlights: ['카트 진입'], imageUrl: '/src/assets/images/course_lake_view_1796726139232.jpg' },
        { name: 'Long Vien Golf Club', koreanName: '롱비엔 골프 클럽', holes: 18, par: 72, singleCartUsd: '$15 / 라운드', description: '장타 공략 리조트 코스', highlights: ['쾌적한 락커'], imageUrl: '/src/assets/images/course_long_vien_1796726138757.jpg' },
      ],
      hotels: [
        { grade: '4.5star', label: '4.5성 리조트 트윈 (기본 포함)', exampleNames: '메콩강변 리조트형 4.5성 호텔', roomType: '디럭스 트윈', upgradeUsdCentsPerGroup: 0, features: ['수영장 및 정원'], imageUrl: '/src/assets/images/hotel_luxury_twin_1796726141345.jpg' },
      ],
      inclusions: ['4.5성 호텔 4박', '72홀 그린·캐디·카트', '전용 미니밴 4일', '한국어 가이드 5일', '전통안마 2회'],
      exclusions: ['항공권 및 보험', '중·석식', '공항 송영 $25/인'],
      tips: [{ target: '기사 · 가이드', amount: '1일 $10', note: '현지 직접 지불' }],
      specialNotes: ['No Option · No Shopping 원칙 준수'],
      faqs: [{ q: '휴식일 조정이 가능한가요?', a: '네, 맞춤 견적이 가능합니다.' }],
    },
  ];

  for (const t of toursData) {
    run(insertTour, 
      t.id, t.code, t.title, t.subtitle, t.location, t.nights, t.days, t.holes, t.groupSize, t.summary,
      t.isVisible ? 1 : 0, t.isFeatured ? 1 : 0,
      JSON.stringify(t.items), JSON.stringify(t.options), JSON.stringify(t.media), JSON.stringify(t.itinerary),
      JSON.stringify(t.courses), JSON.stringify(t.hotels), JSON.stringify(t.inclusions), JSON.stringify(t.exclusions),
      JSON.stringify(t.tips), JSON.stringify(t.specialNotes), JSON.stringify(t.faqs)
    );
  }

  // Seed tour prices
  const insertPrice = db.prepare(`
    INSERT INTO tour_prices (tour_id, grade, price_usd_cents, price_basis)
    VALUES (?, ?, ?, ?)
  `);
  run(insertPrice, 'tour-ttl-3n01v', 'member', 195000, 'per_group');
  run(insertPrice, 'tour-ttl-3n01v', 'partner', 178000, 'per_group');
  run(insertPrice, 'tour-ttl-3n01v', 'admin', 152000, 'per_group');
  run(insertPrice, 'tour-ttl-4n02v', 'member', 264000, 'per_group');
  run(insertPrice, 'tour-ttl-4n02v', 'partner', 240000, 'per_group');
  run(insertPrice, 'tour-ttl-4n02v', 'admin', 208000, 'per_group');

  // Seed bookings
  const insertBooking = db.prepare(`
    INSERT INTO bookings (id, booking_number, user_id, user_name, user_phone, user_company, user_grade, client_name, tour_id, tour_code, tour_title, start_date, people, hotel_grade, guide_type, single_room_count, airport_pickup, single_cart_rounds, weekend_rounds, third_round_course, request_note, base_price_usd_cents, estimate_usd_cents, final_usd_cents, exchange_rate_krw, status, admin_memo, breakdown_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  run(insertBooking, 
    'bk-1001', 'GD-202612-001', 'usr-member', '김민수', '010-4512-3388', '강남 이글스 동호회', 'member', '김민수 외 3인',
    'tour-ttl-3n01v', 'TTL-3N01V', '비엔티안 54홀 자유형', '2027-01-14', 4, '4.5star', 'local_lao', 0, 1, 0, 2, 'Long Vien 18H',
    '2일차 Lake View 오전 07:30 이전 티오프 선호합니다.', 195000, 229000, 228000, 1412, 'confirmed',
    'Lake View 07:24 / Long Vien 07:40 티타임 홀딩 완료.',
    JSON.stringify([
      { label: '기본 패키지 (4인 1조 · 54홀)', amountUsdCents: 195000 },
      { label: '4.5성 호텔 업그레이드 (3박 2실)', amountUsdCents: 12000 },
      { label: '주말 티오프 할증 (2라운드 × 4인 × $15)', amountUsdCents: 12000 },
      { label: '공항 왕복 송영 (4인 × $25)', amountUsdCents: 10000 },
    ]),
    '2026-12-03T06:30:00.000Z', '2026-12-04T02:15:00.000Z'
  );

  run(insertBooking, 
    'bk-1002', 'GD-202612-002', 'usr-partner', '박지연', '010-7789-4210', '서울투어 파트너스', 'partner', '정성호 대표님 팀 (4인)',
    'tour-ttl-3n01v', 'TTL-3N01V', '비엔티안 54홀 자유형', '2027-01-21', 4, '4star', 'korean_speaking', 1, 1, 3, 1, 'Lake View 18H',
    '파트너 대리 예약입니다.', 178000, 222000, 220000, 1412, 'paid',
    '입금 확인 완료. 한국어 가이드 김실장 배정.',
    JSON.stringify([
      { label: '파트너 전용 기본가 (4인 1조 · 54홀)', amountUsdCents: 178000 },
      { label: '한국어 가이드 업그레이드 (4일)', amountUsdCents: 16000 },
      { label: '1인 1실 추가 (1인 × 3박 × $20)', amountUsdCents: 6000 },
      { label: '주말 티오프 할증 (1라운드 × 4인 × $15)', amountUsdCents: 6000 },
      { label: '싱글카트 예상 (3라운드 × $20)', amountUsdCents: 6000 },
      { label: '공항 왕복 송영 (4인 × $25)', amountUsdCents: 10000 },
    ]),
    '2026-12-01T04:10:00.000Z', '2026-12-05T09:00:00.000Z'
  );

  // Seed notices
  const insertNotice = db.prepare(`
    INSERT INTO notices (id, title, category, body, is_pinned, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  run(insertNotice, 'ntc-1', '[필독] 송금일 기준 네이버 송금환율 적용 및 입금 안내', '환율안내', '본 회원 전용 몰의 모든 패키지 금액은 USD 기준이며, 원화 계좌 이체 시 입금 당일 오전 10시 고시 "네이버 송금환율(전신환 매도율)"을 적용합니다.', 1, '2026-12-01T01:00:00.000Z');
  run(insertNotice, 'ntc-2', '2026-2027 동계 성수기(12월~2월) Lake View & Long Vien 티타임 안내', '성수기', '12월부터 2월은 비엔티안 건기 최성수기로, 오전 07:00~08:30 골든 티타임이 출발 3주 전 조기 마감되는 경우가 많습니다.', 1, '2026-12-04T03:00:00.000Z');
  run(insertNotice, 'ntc-3', 'Long Vien 골프장 카트 및 캐디 매너팁 안내', '골프장', '롱비엔 C.C는 2인 1카트 기준이 기본 포함되어 있으며, 싱글카트 희망 시 $13~$15가 추가됩니다.', 0, '2026-12-06T05:00:00.000Z');

  // Seed audit logs
  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (id, admin_id, admin_name, action, target, before_val, after_val, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  run(insertAudit, 'aud-1', 'usr-admin', '이정훈', '예약 입금 확인', 'GD-202612-002 (박지연 · 서울투어 파트너스)', '확정 (입금 대기)', '입금 완료 ($2,200)', '2026-12-05T09:00:00.000Z');
  run(insertAudit, 'aud-2', 'usr-admin', '이정훈', '예약 금액 확정', 'GD-202612-001 (김민수)', '신청 ($2,290 예상)', '확정 ($2,280)', '2026-12-04T02:15:00.000Z');
  run(insertAudit, 'aud-3', 'usr-admin', '이정훈', '초대코드 발급', 'PARTNER-KR01', '-', '파트너 등급 / 최대 15회', now);

  // Seed community posts
  const insertPost = db.prepare(`
    INSERT INTO community_posts (id, user_id, author_name, author_company, author_grade, category, title, body, rating, views_count, likes_count, comments_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  run(insertPost, 'pst-1', 'usr-member', '김민수', '강남 이글스 동호회', 'member', '후기', '비엔티안 54홀 자유형 다녀왔습니다 — 레이크뷰 정말 환상적이네요', '강남 이글스 동호회 회원들끼리 4인 1조로 다녀왔습니다. 공항에서 20분 거리에 있는 레이크뷰 C.C는 워터 해저드가 아름답고 페어웨이가 깔끔해서 두 번이나 돌고 싶을 정도였습니다. 메콩 리조트 숙박과 전통안마 1.5시간도 완벽했습니다. 노옵션 노쇼핑이라 피곤하지 않게 골프에만 집중할 수 있었네요.', 5, 142, 18, 2, '2026-12-04T10:00:00.000Z');
  run(insertPost, 'pst-2', 'usr-partner', '박지연', '서울투어 파트너스', 'partner', '동행모집', '1월 중순 비엔티안 72홀 프리미엄 조인 2분 모십니다', '안녕하세요! 1월 14일 출발 비엔티안 72홀 일정으로 예약 확정된 팀입니다. 현재 동반 부부 또는 남성 골퍼 2분 비어있어 조인 원하시는 분 찾습니다. 전용 미니밴과 4.5성 리조트 고정이며, 카톡으로 편하게 연락 주세요!', null, 98, 9, 1, '2026-12-06T14:30:00.000Z');
  run(insertPost, 'pst-3', 'usr-member', '김민수', '강남 이글스 동호회', 'member', '질문팁', '롱비엔 C.C 캐디 팁 및 싱글카트 비용 문의드립니다', '다음 주에 첫 방문 예정인데 롱비엔 C.C 캐디 팁은 현지 화폐로 얼마 정도 드리는 게 적당한가요? 그리고 싱글카트 이용 후기가 궁금합니다.', null, 115, 6, 2, '2026-12-07T09:15:00.000Z');

  // Seed community comments
  const insertComment = db.prepare(`
    INSERT INTO community_comments (id, post_id, user_id, author_name, author_grade, body, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  run(insertComment, 'cmt-1', 'pst-1', 'usr-admin', '이정훈', 'admin', '만족하셨다니 다행입니다! 다음 동계 시즌에도 최상의 티타임으로 모시겠습니다.', '2026-12-04T11:20:00.000Z');
  run(insertComment, 'cmt-2', 'pst-1', 'usr-partner', '박지연', 'partner', '레이크뷰 그린 스피드 정말 좋죠. 후기 사진 멋지네요!', '2026-12-04T14:10:00.000Z');
  run(insertComment, 'cmt-3', 'pst-2', 'usr-member', '김민수', 'member', '혹시 3박 4일 일정인가요 아니면 4박 5일인가요? 쪽지 드렸습니다.', '2026-12-06T16:00:00.000Z');
  run(insertComment, 'cmt-4', 'pst-3', 'usr-admin', '이정훈', 'admin', '캐디 팁은 18홀 기준 30만~35만 킵($14~15 상당) 정도 직접 전달해 주시면 됩니다. 싱글카트는 $15 추가로 매우 쾌적합니다.', '2026-12-07T10:00:00.000Z');

  // D1 batch = single atomic transaction. Chunk to stay well under per-request limits.
  for (let i = 0; i < stmts.length; i += 50) {
    await db.batch(stmts.slice(i, i + 50));
  }
}

export async function getStore(): Promise<StoreData> {
  const db = await getDb();
  const batch = await db.batch([
    db.prepare('SELECT * FROM users ORDER BY created_at DESC'),
    db.prepare('SELECT * FROM invites ORDER BY created_at DESC'),
    db.prepare('SELECT * FROM tours'),
    db.prepare('SELECT * FROM tour_prices'),
    db.prepare('SELECT * FROM bookings ORDER BY created_at DESC'),
    db.prepare('SELECT * FROM notices ORDER BY created_at DESC'),
    db.prepare('SELECT * FROM community_posts ORDER BY created_at DESC'),
    db.prepare('SELECT * FROM community_comments ORDER BY created_at ASC'),
    db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200'),
  ]);
  const usersRows = batch[0].results as any[];
  const users: UserRecord[] = usersRows.map(mapUser);

  const invitesRows = batch[1].results as any[];
  const invites: InviteRecord[] = invitesRows.map((r) => ({
    id: r.id,
    code: r.code,
    defaultGrade: r.default_grade,
    maxUses: r.max_uses,
    usedCount: r.used_count,
    expiresAt: r.expires_at,
    memo: r.memo,
    isActive: Boolean(r.is_active),
    createdAt: r.created_at,
  }));

  const toursRows = batch[2].results as any[];
  const tours: TourRecord[] = toursRows.map((r) => ({
    id: r.id,
    code: r.code,
    title: r.title,
    subtitle: r.subtitle,
    location: r.location,
    nights: r.nights,
    days: r.days,
    holes: r.holes,
    groupSize: r.group_size,
    summary: r.summary,
    isVisible: Boolean(r.is_visible),
    isFeatured: Boolean(r.is_featured),
    items: JSON.parse(r.items_json),
    options: JSON.parse(r.options_json),
    media: JSON.parse(r.media_json),
    itinerary: JSON.parse(r.itinerary_json),
    courses: JSON.parse(r.courses_json),
    hotels: JSON.parse(r.hotels_json),
    inclusions: JSON.parse(r.inclusions_json),
    exclusions: JSON.parse(r.exclusions_json),
    tips: JSON.parse(r.tips_json),
    specialNotes: JSON.parse(r.special_notes_json),
    faqs: JSON.parse(r.faqs_json),
  }));

  const pricesRows = batch[3].results as any[];
  const tourPrices = pricesRows.map((r) => ({
    tourId: r.tour_id,
    grade: r.grade as 'member' | 'partner' | 'admin',
    priceUsdCents: r.price_usd_cents,
    priceBasis: r.price_basis,
  }));

  const bookingsRows = batch[4].results as any[];
  const bookings: BookingRecord[] = bookingsRows.map((r) => ({
    id: r.id,
    bookingNumber: r.booking_number,
    userId: r.user_id,
    userName: r.user_name,
    userPhone: r.user_phone,
    userCompany: r.user_company,
    userGrade: r.user_grade as UserGrade,
    clientName: r.client_name,
    tourId: r.tour_id,
    tourCode: r.tour_code,
    tourTitle: r.tour_title,
    startDate: r.start_date,
    people: r.people,
    hotelGrade: r.hotel_grade,
    guideType: r.guide_type,
    singleRoomCount: r.single_room_count,
    airportPickup: Boolean(r.airport_pickup),
    singleCartRounds: r.single_cart_rounds,
    weekendRounds: r.weekend_rounds,
    thirdRoundCourse: r.third_round_course,
    requestNote: r.request_note,
    basePriceUsdCents: r.base_price_usd_cents,
    estimateUsdCents: r.estimate_usd_cents,
    finalUsdCents: r.final_usd_cents,
    exchangeRateKrw: r.exchange_rate_krw,
    status: r.status,
    adminMemo: r.admin_memo,
    breakdown: JSON.parse(r.breakdown_json),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const noticesRows = batch[5].results as any[];
  const notices: NoticeRecord[] = noticesRows.map((r) => ({
    id: r.id,
    title: r.title,
    category: r.category,
    body: r.body,
    isPinned: Boolean(r.is_pinned),
    createdAt: r.created_at,
  }));

  const postsRows = batch[6].results as any[];
  const communityPosts: any[] = postsRows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    authorName: r.author_name,
    authorCompany: r.author_company,
    authorGrade: r.author_grade,
    category: r.category,
    title: r.title,
    body: r.body,
    rating: r.rating ?? undefined,
    viewsCount: r.views_count,
    likesCount: r.likes_count,
    commentsCount: r.comments_count,
    createdAt: r.created_at,
  }));

  const commentsRows = batch[7].results as any[];
  const communityComments: any[] = commentsRows.map((r) => ({
    id: r.id,
    postId: r.post_id,
    userId: r.user_id,
    authorName: r.author_name,
    authorGrade: r.author_grade,
    body: r.body,
    createdAt: r.created_at,
  }));

  const auditsRows = batch[8].results as any[];
  const auditLogs: AuditLogRecord[] = auditsRows.map((r) => ({
    id: r.id,
    adminId: r.admin_id,
    adminName: r.admin_name,
    action: r.action,
    target: r.target,
    before: r.before_val,
    after: r.after_val,
    createdAt: r.created_at,
  }));

  const store: StoreData = {
    users,
    invites,
    tours,
    tourPrices,
    bookings,
    notices,
    communityPosts,
    communityComments,
    auditLogs,
  };
  rememberSnapshot(store);
  return store;
}


// ---------------------------------------------------------------------------
// saveStore: diff-based persistence.
// getStore() remembers a per-row fingerprint; saveStore() only writes rows that
// were added/changed and deletes rows that disappeared (D1 limits queries/request).
// ---------------------------------------------------------------------------
interface TableDef {
  table: string;
  keys: string[];
  columns: string[];
  rows: (s: StoreData) => unknown[];
  toValues: (r: any) => unknown[];
}

const j = JSON.stringify;
const TABLE_DEFS: TableDef[] = [
  {
    table: 'users', keys: ['id'],
    columns: ['id','email','password_hash','name','phone','kakao_id','company','grade','invite_id','approved_at','failed_attempts','locked_until','memo','created_at'],
    rows: (s) => s.users,
    toValues: (u) => [u.id,u.email,u.passwordHash,u.name,u.phone,u.kakaoId,u.company,u.grade,u.inviteId,u.approvedAt,u.failedAttempts,u.lockedUntil,u.memo,u.createdAt],
  },
  {
    table: 'invites', keys: ['id'],
    columns: ['id','code','default_grade','max_uses','used_count','expires_at','memo','is_active','created_at'],
    rows: (s) => s.invites,
    toValues: (i) => [i.id,i.code,i.defaultGrade,i.maxUses,i.usedCount,i.expiresAt,i.memo,i.isActive ? 1 : 0,i.createdAt],
  },
  {
    table: 'tours', keys: ['id'],
    columns: ['id','code','title','subtitle','location','nights','days','holes','group_size','summary','is_visible','is_featured','items_json','options_json','media_json','itinerary_json','courses_json','hotels_json','inclusions_json','exclusions_json','tips_json','special_notes_json','faqs_json'],
    rows: (s) => s.tours,
    toValues: (t) => [t.id,t.code,t.title,t.subtitle,t.location,t.nights,t.days,t.holes,t.groupSize,t.summary,t.isVisible ? 1 : 0,t.isFeatured ? 1 : 0,j(t.items),j(t.options),j(t.media),j(t.itinerary),j(t.courses),j(t.hotels),j(t.inclusions),j(t.exclusions),j(t.tips),j(t.specialNotes),j(t.faqs)],
  },
  {
    table: 'tour_prices', keys: ['tour_id','grade'],
    columns: ['tour_id','grade','price_usd_cents','price_basis'],
    rows: (s) => s.tourPrices,
    toValues: (p) => [p.tourId,p.grade,p.priceUsdCents,p.priceBasis],
  },
  {
    table: 'bookings', keys: ['id'],
    columns: ['id','booking_number','user_id','user_name','user_phone','user_company','user_grade','client_name','tour_id','tour_code','tour_title','start_date','people','hotel_grade','guide_type','single_room_count','airport_pickup','single_cart_rounds','weekend_rounds','third_round_course','request_note','base_price_usd_cents','estimate_usd_cents','final_usd_cents','exchange_rate_krw','status','admin_memo','breakdown_json','created_at','updated_at'],
    rows: (s) => s.bookings,
    toValues: (b) => [b.id,b.bookingNumber,b.userId,b.userName,b.userPhone,b.userCompany,b.userGrade,b.clientName,b.tourId,b.tourCode,b.tourTitle,b.startDate,b.people,b.hotelGrade,b.guideType,b.singleRoomCount,b.airportPickup ? 1 : 0,b.singleCartRounds,b.weekendRounds,b.thirdRoundCourse,b.requestNote,b.basePriceUsdCents,b.estimateUsdCents,b.finalUsdCents,b.exchangeRateKrw,b.status,b.adminMemo,j(b.breakdown),b.createdAt,b.updatedAt],
  },
  {
    table: 'notices', keys: ['id'],
    columns: ['id','title','category','body','is_pinned','created_at'],
    rows: (s) => s.notices,
    toValues: (n) => [n.id,n.title,n.category,n.body,n.isPinned ? 1 : 0,n.createdAt],
  },
  {
    table: 'community_posts', keys: ['id'],
    columns: ['id','user_id','author_name','author_company','author_grade','category','title','body','rating','views_count','likes_count','comments_count','created_at'],
    rows: (s) => s.communityPosts,
    toValues: (p) => [p.id,p.userId,p.authorName,p.authorCompany,p.authorGrade,p.category,p.title,p.body,p.rating ?? null,p.viewsCount,p.likesCount,p.commentsCount,p.createdAt],
  },
  {
    table: 'community_comments', keys: ['id'],
    columns: ['id','post_id','user_id','author_name','author_grade','body','created_at'],
    rows: (s) => s.communityComments,
    toValues: (c) => [c.id,c.postId,c.userId,c.authorName,c.authorGrade,c.body,c.createdAt],
  },
  {
    table: 'audit_logs', keys: ['id'],
    columns: ['id','admin_id','admin_name','action','target','before_val','after_val','created_at'],
    rows: (s) => s.auditLogs,
    toValues: (a) => [a.id,a.adminId,a.adminName,a.action,a.target,a.before,a.after,a.createdAt],
  },
];

// table -> (primary key string -> fingerprint of row values)
type Snapshot = Map<string, Map<string, string>>;
const snapshots = new WeakMap<StoreData, Snapshot>();

function normalize(values: unknown[]): unknown[] {
  return values.map((v) => (v === undefined ? null : v));
}

function takeSnapshot(store: StoreData): { snapshot: Snapshot; valuesByKey: Map<string, Map<string, unknown[]>> } {
  const snapshot: Snapshot = new Map();
  const valuesByKey = new Map<string, Map<string, unknown[]>>();
  for (const def of TABLE_DEFS) {
    const fp = new Map<string, string>();
    const vals = new Map<string, unknown[]>();
    const keyIdx = def.keys.map((k) => def.columns.indexOf(k));
    for (const rec of def.rows(store)) {
      const values = normalize(def.toValues(rec));
      const key = keyIdx.map((i) => String(values[i])).join('\u0000');
      fp.set(key, JSON.stringify(values));
      vals.set(key, values);
    }
    snapshot.set(def.table, fp);
    valuesByKey.set(def.table, vals);
  }
  return { snapshot, valuesByKey };
}

function rememberSnapshot(store: StoreData): void {
  snapshots.set(store, takeSnapshot(store).snapshot);
}

export async function saveStore(data: StoreData): Promise<void> {
  const db = await getDb();
  const previous = snapshots.get(data);
  const { snapshot, valuesByKey } = takeSnapshot(data);
  const stmts: D1PreparedStatement[] = [];

  for (const def of TABLE_DEFS) {
    const before = previous?.get(def.table) ?? new Map<string, string>();
    const after = snapshot.get(def.table)!;
    const vals = valuesByKey.get(def.table)!;
    const placeholders = def.columns.map(() => '?').join(', ');
    const upsert = `INSERT OR REPLACE INTO ${def.table} (${def.columns.join(', ')}) VALUES (${placeholders})`;
    const del = `DELETE FROM ${def.table} WHERE ${def.keys.map((k) => `${k} = ?`).join(' AND ')}`;

    for (const [key, fingerprint] of after) {
      if (before.get(key) !== fingerprint) {
        stmts.push(db.prepare(upsert).bind(...vals.get(key)!));
      }
    }
    for (const key of before.keys()) {
      if (!after.has(key)) {
        stmts.push(db.prepare(del).bind(...key.split('\u0000')));
      }
    }
  }

  // db.batch() runs as one atomic transaction; chunk only when very large.
  if (stmts.length > 0) {
    for (let i = 0; i < stmts.length; i += 90) {
      await db.batch(stmts.slice(i, i + 90));
    }
  }
  snapshots.set(data, snapshot);
}

export async function appendAuditLog(
  store: StoreData,
  admin: UserRecord,
  action: string,
  target: string,
  before: string,
  after: string
): Promise<void> {
  store.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    adminId: admin.id,
    adminName: admin.name,
    action,
    target,
    before,
    after,
    createdAt: new Date().toISOString(),
  });
  if (store.auditLogs.length > 200) {
    store.auditLogs = store.auditLogs.slice(0, 200);
  }
  await saveStore(store);
}

/**
 * Server-side price filtering:
 * NEVER returns partner or cost prices to standard `member` users!
 * NEVER returns anything to `pending` or `blocked` users.
 */
export function buildTourClientView(
  tour: TourRecord,
  store: StoreData,
  grade: UserGrade
): TourClientView | null {
  if (grade === 'pending' || grade === 'blocked') return null;
  if (!tour.isVisible && grade !== 'admin') return null;

  const prices = store.tourPrices.filter((p) => p.tourId === tour.id);
  const memberPrice = prices.find((p) => p.grade === 'member') ?? {
    tourId: tour.id,
    grade: 'member' as const,
    priceUsdCents: 195000,
    priceBasis: 'per_group' as const,
  };
  const partnerPrice = prices.find((p) => p.grade === 'partner') ?? memberPrice;
  const adminCost = prices.find((p) => p.grade === 'admin') ?? partnerPrice;

  if (grade === 'member') {
    return {
      ...tour,
      pricing: {
        displayPriceUsdCents: memberPrice.priceUsdCents,
        priceBasis: memberPrice.priceBasis,
        gradeApplied: 'member',
      },
    };
  }

  if (grade === 'partner') {
    return {
      ...tour,
      pricing: {
        displayPriceUsdCents: partnerPrice.priceUsdCents,
        priceBasis: partnerPrice.priceBasis,
        gradeApplied: 'partner',
        retailPriceUsdCents: memberPrice.priceUsdCents,
      },
    };
  }

  // admin sees all price tiers
  return {
    ...tour,
    pricing: {
      displayPriceUsdCents: memberPrice.priceUsdCents,
      priceBasis: memberPrice.priceBasis,
      gradeApplied: 'admin',
      retailPriceUsdCents: memberPrice.priceUsdCents,
      partnerPriceUsdCents: partnerPrice.priceUsdCents,
      costPriceUsdCents: adminCost.priceUsdCents,
    },
  };
}

/**
 * Counts how many golf rounds fall on Saturday (6) or Sunday (0).
 * Day 1 = arrival, golf rounds happen on Day 2 .. Day (days).
 */
export function countWeekendGolfRounds(startDateStr: string, totalRounds: number): number {
  if (!startDateStr) return 0;
  const base = new Date(`${startDateStr}T00:00:00`);
  if (Number.isNaN(base.getTime())) return 0;
  let weekendCount = 0;
  for (let i = 1; i <= totalRounds; i += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const dow = d.getDay();
    if (dow === 0 || dow === 6) {
      weekendCount += 1;
    }
  }
  return weekendCount;
}

export function calculateBookingEstimate(
  tour: TourRecord,
  store: StoreData,
  grade: UserGrade,
  input: {
    startDate: string;
    people: number;
    hotelGrade: '4star' | '4.5star';
    guideType: 'local_lao' | 'korean_speaking';
    singleRoomCount: number;
    airportPickup: boolean;
    singleCartRounds: number;
    weekendRounds?: number;
  }
): {
  basePriceUsdCents: number;
  estimateUsdCents: number;
  weekendRounds: number;
  breakdown: { label: string; amountUsdCents: number }[];
} {
  const prices = store.tourPrices.filter((p) => p.tourId === tour.id);
  const memberPrice = prices.find((p) => p.grade === 'member')?.priceUsdCents ?? 195000;
  const partnerPrice = prices.find((p) => p.grade === 'partner')?.priceUsdCents ?? memberPrice;

  const baseGroupCents = grade === 'partner' ? partnerPrice : memberPrice;
  const totalRounds = Math.max(1, Math.round(tour.holes / 18));
  const weekendRounds =
    typeof input.weekendRounds === 'number'
      ? Math.max(0, Math.min(totalRounds, input.weekendRounds))
      : countWeekendGolfRounds(input.startDate, totalRounds);

  const breakdown: { label: string; amountUsdCents: number }[] = [];

  // Base package adjustment for non-4-person groups (e.g. 3, 5, 6 players)
  let baseAdjusted = baseGroupCents;
  if (input.people !== tour.groupSize) {
    const perPersonEquiv = Math.round(baseGroupCents / tour.groupSize);
    baseAdjusted = perPersonEquiv * input.people;
  }

  breakdown.push({
    label: `${grade === 'partner' ? '파트너 전용' : '회원'} 기본 패키지 (${input.people}인 · ${tour.holes}홀)`,
    amountUsdCents: baseAdjusted,
  });

  // 4.5 star hotel upgrade
  const hotelOpt = tour.options.find((o) => o.code === 'HOTEL_45_UPGRADE');
  if (input.hotelGrade === '4.5star' && hotelOpt && hotelOpt.priceUsdCents > 0) {
    const rooms = Math.ceil(input.people / 2);
    const upgradeAmount = Math.round((hotelOpt.priceUsdCents / 2) * rooms);
    breakdown.push({
      label: `4.5성 호텔 업그레이드 (${tour.nights}박 · ${rooms}실)`,
      amountUsdCents: upgradeAmount,
    });
  }

  // Korean guide upgrade
  const guideOpt = tour.options.find((o) => o.code === 'KOREAN_GUIDE');
  if (input.guideType === 'korean_speaking' && guideOpt && guideOpt.priceUsdCents > 0) {
    breakdown.push({
      label: `한국어 전담 가이드 (${tour.days}일)`,
      amountUsdCents: guideOpt.priceUsdCents,
    });
  }

  // Single rooms
  const singleRoomOpt = tour.options.find((o) => o.code === 'SINGLE_ROOM');
  if (input.singleRoomCount > 0 && singleRoomOpt) {
    const amount = singleRoomOpt.priceUsdCents * tour.nights * input.singleRoomCount;
    breakdown.push({
      label: `1인 1실 싱글룸 (${input.singleRoomCount}인 × ${tour.nights}박)`,
      amountUsdCents: amount,
    });
  }

  // Weekend tee-off surcharge
  const weekendOpt = tour.options.find((o) => o.code === 'WEEKEND_TEEOFF');
  if (weekendRounds > 0 && weekendOpt) {
    const amount = weekendOpt.priceUsdCents * input.people * weekendRounds;
    breakdown.push({
      label: `주말·공휴일 티오프 할증 (${weekendRounds}라운드 × ${input.people}인)`,
      amountUsdCents: amount,
    });
  }

  // Single cart rounds
  const singleCartOpt = tour.options.find((o) => o.code === 'SINGLE_CART');
  if (input.singleCartRounds > 0 && singleCartOpt) {
    const amount = singleCartOpt.priceUsdCents * input.singleCartRounds;
    breakdown.push({
      label: `싱글카트 예상 추가 (${input.singleCartRounds}대·라운드)`,
      amountUsdCents: amount,
    });
  }

  // Airport pickup
  const airportOpt = tour.options.find((o) => o.code === 'AIRPORT_PICKUP');
  if (input.airportPickup && airportOpt) {
    const amount = airportOpt.priceUsdCents * input.people;
    breakdown.push({
      label: `공항 왕복 송영 (${input.people}인 × $${(airportOpt.priceUsdCents / 100).toFixed(0)}, 현지 지불 가능)`,
      amountUsdCents: amount,
    });
  }

  // Odd-number group cart surcharge (e.g. 3 or 5 players)
  if (input.people % 2 === 1) {
    const oddCartCents = 2000 * totalRounds;
    breakdown.push({
      label: `홀수 인원(${input.people}인) 추가 카트비 (${totalRounds}라운드)`,
      amountUsdCents: oddCartCents,
    });
  }

  const estimateUsdCents = breakdown.reduce((sum, item) => sum + item.amountUsdCents, 0);

  return {
    basePriceUsdCents: baseAdjusted,
    estimateUsdCents,
    weekendRounds,
    breakdown,
  };
}
