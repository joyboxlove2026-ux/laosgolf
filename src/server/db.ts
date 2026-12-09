import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const keyBuffer = Buffer.from(key, 'hex');
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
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

function createInitialStore(): StoreData {
  const now = new Date().toISOString();

  const invites: InviteRecord[] = [
    {
      id: 'inv-1',
      code: 'GD-VIP-2026',
      defaultGrade: 'member',
      maxUses: 30,
      usedCount: 2,
      expiresAt: '2027-12-31',
      memo: '국내 VIP 동호회 및 개인 골퍼 전용 초대코드',
      isActive: true,
      createdAt: '2026-11-01T09:00:00.000Z',
    },
    {
      id: 'inv-2',
      code: 'PARTNER-KR01',
      defaultGrade: 'partner',
      maxUses: 15,
      usedCount: 1,
      expiresAt: '2027-06-30',
      memo: '협력 여행사·랜드사 에이전트 B2B 코드',
      isActive: true,
      createdAt: '2026-11-05T09:00:00.000Z',
    },
  ];

  const users: UserRecord[] = [
    {
      id: 'usr-admin',
      email: 'admin@greendiscovery.kr',
      passwordHash: hashPassword('admin1234!'),
      name: '이정훈',
      phone: '010-2840-9100',
      kakaoId: 'intragroup_admin',
      company: '인트라 그룹 · 그린 디스커버리',
      grade: 'admin',
      inviteId: null,
      approvedAt: '2026-10-01T00:00:00.000Z',
      failedAttempts: 0,
      lockedUntil: null,
      memo: '총괄 운영 관리자 (라오스 현지 직영)',
      createdAt: '2026-10-01T00:00:00.000Z',
    },
    {
      id: 'usr-member',
      email: 'member@greendiscovery.kr',
      passwordHash: hashPassword('golf1234!'),
      name: '김민수',
      phone: '010-4512-3388',
      kakaoId: 'minsoo_golf',
      company: '강남 이글스 동호회',
      grade: 'member',
      inviteId: 'inv-1',
      approvedAt: '2026-11-10T10:20:00.000Z',
      failedAttempts: 0,
      lockedUntil: null,
      memo: '연 2회 라오스 라운딩 단골 회원',
      createdAt: '2026-11-10T09:00:00.000Z',
    },
    {
      id: 'usr-partner',
      email: 'partner@greendiscovery.kr',
      passwordHash: hashPassword('golf1234!'),
      name: '박지연',
      phone: '010-7789-4210',
      kakaoId: 'seoultour_jy',
      company: '서울투어 파트너스',
      grade: 'partner',
      inviteId: 'inv-2',
      approvedAt: '2026-11-12T14:00:00.000Z',
      failedAttempts: 0,
      lockedUntil: null,
      memo: 'B2B VIP 골프 전담 에이전시',
      createdAt: '2026-11-12T11:30:00.000Z',
    },
    {
      id: 'usr-pending',
      email: 'pending@greendiscovery.kr',
      passwordHash: hashPassword('golf1234!'),
      name: '최준호',
      phone: '010-9123-5540',
      kakaoId: 'junho_choi',
      company: '분당 싱글즈',
      grade: 'pending',
      inviteId: 'inv-1',
      approvedAt: null,
      failedAttempts: 0,
      lockedUntil: null,
      memo: '신규 가입 신청 — 관리자 승인 대기 중',
      createdAt: '2026-12-07T08:15:00.000Z',
    },
  ];

  const tours: TourRecord[] = [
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
        {
          id: 'item-1',
          sort: 1,
          category: 'hotel',
          name: '4성급 또는 4.5성급 트윈 (선택)',
          days: '3박',
          units: '2실',
          note: '2인 1실 기준 · 조식 포함',
        },
        {
          id: 'item-2',
          sort: 2,
          category: 'golf',
          name: 'Lake View Golf Club 18H (1라운드)',
          days: '1일',
          units: '4명',
          note: '그린피 · 캐디피 · 2인 1카트 포함',
        },
        {
          id: 'item-3',
          sort: 3,
          category: 'golf',
          name: 'Long Vien Golf Club 18H (2라운드)',
          days: '1일',
          units: '4명',
          note: '그린피 · 캐디피 · 2인 1카트 포함',
        },
        {
          id: 'item-4',
          sort: 4,
          category: 'golf',
          name: 'Long Vien 또는 Lake View 18H (3라운드)',
          days: '1일',
          units: '4명',
          note: '사전 선택 가능 (동일 조건)',
        },
        {
          id: 'item-5',
          sort: 5,
          category: 'guide',
          name: '라오 현지 전담 가이드',
          days: '4일',
          units: '1명',
          note: '한국인·한국어 가능 가이드 옵션 선택 가능',
        },
        {
          id: 'item-6',
          sort: 6,
          category: 'car',
          name: '전용 미니밴 (기사·유류 포함)',
          days: '3일',
          units: '1대',
          note: '호텔 ↔ 골프장 ↔ 시내 식당 이동',
        },
        {
          id: 'item-7',
          sort: 7,
          category: 'massage',
          name: '라오스 전통안마 (1.5시간)',
          days: '1회',
          units: '4명',
          note: '라운딩 후 피로 회복 프로그램',
        },
      ],
      options: [
        {
          id: 'opt-hotel-45',
          code: 'HOTEL_45_UPGRADE',
          name: '4.5성 호텔 업그레이드',
          description: '3박 2실(4인 1조) 기준 프리미엄 부티크·리조트 객실 배정',
          priceUsdCents: 12000,
          unit: 'per_group',
          unitLabel: '3박 2실 총액',
          isAuto: true,
        },
        {
          id: 'opt-single-room',
          code: 'SINGLE_ROOM',
          name: '1인 1실 싱글룸',
          description: '1박당 $20 (3박 총 $60 / 1인 기준)',
          priceUsdCents: 2000,
          unit: 'per_night_per_person',
          unitLabel: '1박 / 1인',
          isAuto: true,
        },
        {
          id: 'opt-weekend',
          code: 'WEEKEND_TEEOFF',
          name: '주말·공휴일 티오프 할증',
          description: '토·일·현지 공휴일 티오프 시 라운드당 $15 적용 (골프장별 $10~$15)',
          priceUsdCents: 1500,
          unit: 'per_round',
          unitLabel: '1인 / 라운드',
          isAuto: true,
        },
        {
          id: 'opt-korean-guide',
          code: 'KOREAN_GUIDE',
          name: '한국인·한국어 능통 가이드 업그레이드',
          description: '현지 라오 가이드 대신 한국어 전담 케어 배정 (4일 전체)',
          priceUsdCents: 16000,
          unit: 'per_group',
          unitLabel: '4일 / 1팀',
          isAuto: true,
        },
        {
          id: 'opt-airport',
          code: 'AIRPORT_PICKUP',
          name: '공항 왕복 송영',
          description: '1인 $25 (도착 후 현지 스태프 직접 지불 가능, 예상 견적 반영)',
          priceUsdCents: 2500,
          unit: 'per_person',
          unitLabel: '1인 왕복',
          isAuto: true,
        },
        {
          id: 'opt-single-cart',
          code: 'SINGLE_CART',
          name: '싱글카트 (1인 1카트)',
          description: '레이크뷰 $25 / 롱비엔 $15 (메콩·부영 등 $10~$15)',
          priceUsdCents: 2000,
          unit: 'per_round',
          unitLabel: '1대 / 라운드',
          isAuto: false,
        },
      ],
      media: [
        {
          id: 'med-1',
          type: 'hero',
          url: '/src/assets/images/hero_vientiane_golf_1796726140695.jpg',
          caption: '비엔티안 챔피언십 코스의 이른 아침 페어웨이 전경',
          sort: 1,
        },
        {
          id: 'med-2',
          type: 'golf',
          url: '/src/assets/images/course_lake_view_1796726139232.jpg',
          caption: 'Lake View Golf Club — 호수와 어우러진 시그니처 파4 홀',
          sort: 2,
        },
        {
          id: 'med-3',
          type: 'golf',
          url: '/src/assets/images/course_long_vien_1796726138757.jpg',
          caption: 'Long Vien Golf Club — 넓은 페어웨이와 정교한 벙커 배치',
          sort: 3,
        },
        {
          id: 'med-4',
          type: 'hotel',
          url: '/src/assets/images/resort_pool_terrace_1796760516065.jpg',
          caption: '4.5성 메콩강변 리조트 풀사이드 테라스 · 조용한 휴식 공간',
          sort: 4,
        },
        {
          id: 'med-5',
          type: 'hotel',
          url: '/src/assets/images/hotel_luxury_twin_1796726141345.jpg',
          caption: '4.5성급 트윈 객실 — 여유로운 공간과 티크우드 인테리어',
          sort: 5,
        },
        {
          id: 'med-6',
          type: 'hotel',
          url: '/src/assets/images/hotel_4star_boutique_1796760516412.jpg',
          caption: '시내 4성급 부티크 트윈 객실 — 야시장·맛집 차량 10분 접근성',
          sort: 6,
        },
        {
          id: 'med-7',
          type: 'car',
          url: '/src/assets/images/club_vip_minivan_1796760513320.jpg',
          caption: '전 일정 전용 VIP 미니밴 — 공항·호텔·골프장 프라이빗 이동',
          sort: 7,
        },
        {
          id: 'med-8',
          type: 'dining',
          url: '/src/assets/images/clubhouse_dining_terrace_1796760516522.jpg',
          caption: '18번 홀이 내려다보이는 클럽하우스 테라스 라운지',
          sort: 8,
        },
        {
          id: 'med-9',
          type: 'spa',
          url: '/src/assets/images/spa_lao_massage_1796726142226.jpg',
          caption: '라운딩 후 즐기는 라오스 전통안마 1.5시간 프라이빗 룸',
          sort: 9,
        },
      ],
      itinerary: [
        {
          day: 1,
          title: '인천 출발 · 비엔티안 도착 및 호텔 체크인',
          schedule: [
            '비엔티안 왓타이 국제공항 도착 후 현지 전담 스태프 미팅 (공항 송영 신청 시)',
            '호텔 체크인 및 휴식 (메콩강 야시장·로컬 맛집 안내 가능)',
          ],
          meals: '불포함 (자유석식)',
          stay: '비엔티안 4성 또는 4.5성 호텔',
        },
        {
          day: 2,
          title: '1라운드 — Lake View Golf Club 18H · 전통안마',
          schedule: [
            '호텔 조식 후 전용 미니밴으로 Lake View C.C 이동',
            'Lake View 18홀 라운딩 (그린피 · 캐디 · 2인 1카트 포함)',
            '라운딩 종료 후 라오스 전통안마 1.5시간으로 피로 회복',
          ],
          meals: '조식 (호텔식)',
          stay: '비엔티안 4성 또는 4.5성 호텔',
        },
        {
          day: 3,
          title: '2라운드 — Long Vien Golf Club 18H · 자유 시내 투어',
          schedule: [
            '호텔 조식 후 Long Vien C.C 이동 및 18홀 라운딩',
            '오후 시내 자유 일정 및 추천 현지 맛집·루프탑 라운지 안내',
          ],
          meals: '조식 (호텔식)',
          stay: '비엔티안 4성 또는 4.5성 호텔',
        },
        {
          day: 4,
          title: '3라운드 — Lake View 또는 Long Vien 18H · 귀국',
          schedule: [
            '호텔 조식 및 체크아웃 후 선택 골프장 18홀 3라운드 진행',
            '클럽하우스 샤워 및 환복 후 공항 이동, 비엔티안 출발',
          ],
          meals: '조식 (호텔식)',
          stay: '기내 (또는 당일 귀국)',
        },
      ],
      courses: [
        {
          name: 'Lake View Golf Club',
          koreanName: '레이크뷰 골프 클럽',
          holes: 18,
          par: 72,
          singleCartUsd: '$25 / 라운드',
          description:
            '비엔티안 공항에서 약 20분 거리에 위치한 도심형 명문 코스입니다. 거대한 호수를 따라 설계된 워터 해저드와 안정적인 페어웨이 관리 상태로 한국 골퍼들의 선호도가 가장 높습니다.',
          highlights: ['전동 카트 페어웨이 진입 가능(우천 제외)', '깔끔한 클럽하우스 한식·현지식 메뉴', '전략적인 레이크 사이드 9번·18번 홀'],
          imageUrl: '/src/assets/images/course_lake_view_1796726139232.jpg',
        },
        {
          name: 'Long Vien Golf Club',
          koreanName: '롱비엔 골프 클럽',
          holes: 18,
          par: 72,
          singleCartUsd: '$13~$15 / 라운드',
          description:
            '탁 트인 평야 위에 조성된 리조트형 챔피언십 코스로, 시원한 드라이버 샷을 구사하기 좋은 넓은 페어웨이와 정교한 그린 스피드가 특징입니다.',
          highlights: ['한국인 방문객이 선호하는 쾌적한 락커룸', '합리적인 싱글카트 요금 ($13~$15)', '일몰이 아름다운 야자수 조경'],
          imageUrl: '/src/assets/images/course_long_vien_1796726138757.jpg',
        },
      ],
      hotels: [
        {
          grade: '4star',
          label: '4성급 트윈 (기본 포함)',
          exampleNames: '비엔티안 시내 4성 비즈니스·부티크 호텔',
          roomType: '스탠다드 / 디럭스 트윈 (2인 1실 · 2실)',
          upgradeUsdCentsPerGroup: 0,
          features: ['시내 주요 식당·야시장 도보 및 차량 10분', '매일 아침 호텔 조식 뷔페 포함', '안정적인 온수·와이파이 및 세탁 서비스 안내'],
          imageUrl: '/src/assets/images/hotel_4star_boutique_1796760516412.jpg',
        },
        {
          grade: '4.5star',
          label: '4.5성급 트윈 (선택 업그레이드)',
          exampleNames: '메콩강변 리조트형 4.5성 호텔 / 상위 부티크',
          roomType: '프리미엄 디럭스 트윈 (2인 1실 · 2실)',
          upgradeUsdCentsPerGroup: 12000,
          features: ['여유로운 객실 면적 및 발코니/라운지 이용', '수영장·피트니스 등 부대시설 강화', '조용한 휴양형 리조트 컨디션'],
          imageUrl: '/src/assets/images/hotel_luxury_twin_1796726141345.jpg',
        },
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
        '호텔 조식 외 중·석식 일체 (현지 검증된 맛집·한식당 무료 안내)',
        '공항 왕복 송영비 ($25 / 1인 · 도착 후 현지 스태프 직접 지불)',
        '기사·로컬 가이드·캐디 팁 및 개인 매너팁',
        '1인 1실 싱글룸, 싱글카트, 주말·공휴일 티오프 추가금',
      ],
      tips: [
        {
          target: '전용 기사 · 로컬 가이드',
          amount: '1일 $10 (팀당 또는 인당 안내 기준 확정 시 표기)',
          note: '일정 중 현지에서 직접 전달',
        },
        {
          target: '전담 캐디 (18홀 기준)',
          amount: '300,000 ~ 350,000 Kip ($14~$15 상당)',
          note: '라운드 종료 후 1인 1캐디 직접 지불',
        },
      ],
      specialNotes: [
        'No Option · No Shopping 원칙: 강제 쇼핑센터 방문이나 불필요한 옵션 투어가 전혀 없는 순수 골프 라운딩 상품입니다.',
        '환율 기준: 원화 계좌 송금 시 송금일 기준 네이버 송금환율(전신환 매도율)을 적용합니다.',
        '3인·5인·6인 1조 구성도 가능하며, 인원 변경 시 추가 카트비 및 차량 기준을 반영해 확정 금액을 안내합니다.',
      ],
      faqs: [
        {
          q: '견적서 금액 $1,950은 1인 기준인가요, 4인 1팀 총액인가요?',
          a: '기본 상품 기준(TTL-3N01V)은 4인 1조 팀 총액 $1,950(1인당 약 $487.50 상당)을 기준으로 구성되어 있습니다. 3인 또는 5~6인 조 편성 시 예상 금액 계산기에서 인원별 차액을 자동 반영해 드리며, 최종 확정 금액은 담당자가 티오프 확정 후 견적서로 안내합니다.',
        },
        {
          q: '3라운드 골프장은 언제 선택할 수 있나요?',
          a: '예약 신청 단계에서 Lake View 또는 Long Vien 중 선호 코스를 지정하실 수 있으며, 현지 티타임 마감 상황에 따라 대안 코스를 함께 제안해 드립니다.',
        },
        {
          q: '결제는 언제, 어떤 방식으로 진행되나요?',
          a: '본 폐쇄몰에서는 온라인 카드 결제를 받지 않습니다. 예약 신청 후 관리자가 골프장 티타임과 호텔 객실을 확정하면 확정 견적서(PDF)를 발급해 드리며, 안내된 계좌로 송금일 네이버 송금환율 기준 원화 또는 USD로 입금해 주시면 됩니다.',
        },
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
      summary:
        '4박 5일간 비엔티안 대표 3개 구장을 모두 경험하는 72홀 집중 라운딩 패키지입니다. 4.5성급 리조트 호텔과 전 일정 미니밴, 전통안마 2회가 포함되어 있어 장기 라운딩 동호회에 적합합니다.',
      isVisible: true,
      isFeatured: false,
      items: [
        { id: 'i2-1', sort: 1, category: 'hotel', name: '4.5성급 프리미엄 트윈', days: '4박', units: '2실', note: '2인 1실 · 조식 포함' },
        { id: 'i2-2', sort: 2, category: 'golf', name: 'Lake View · Long Vien · 메콩 C.C 18H × 4R', days: '4일', units: '4명', note: '총 72홀 (그린·캐디·카트 포함)' },
        { id: 'i2-3', sort: 3, category: 'guide', name: '한국어 전담 가이드', days: '5일', units: '1명', note: '공항 미팅부터 출국까지 케어' },
        { id: 'i2-4', sort: 4, category: 'car', name: '전용 VIP 미니밴', days: '4일', units: '1대', note: '기사·유류 포함' },
        { id: 'i2-5', sort: 5, category: 'massage', name: '라오스 전통안마 (1.5시간 × 2회)', days: '2회', units: '4명', note: '2·3일차 라운딩 후 진행' },
      ],
      options: [
        {
          id: 'opt2-single-room',
          code: 'SINGLE_ROOM',
          name: '1인 1실 싱글룸',
          description: '1박당 $25 (4박 $100 / 1인)',
          priceUsdCents: 2500,
          unit: 'per_night_per_person',
          unitLabel: '1박 / 1인',
          isAuto: true,
        },
        {
          id: 'opt2-weekend',
          code: 'WEEKEND_TEEOFF',
          name: '주말·공휴일 티오프 할증',
          description: '토·일 라운드당 $15 적용',
          priceUsdCents: 1500,
          unit: 'per_round',
          unitLabel: '1인 / 라운드',
          isAuto: true,
        },
        {
          id: 'opt2-airport',
          code: 'AIRPORT_PICKUP',
          name: '공항 왕복 송영',
          description: '1인 $25 (현지 스태프 직접 지불)',
          priceUsdCents: 2500,
          unit: 'per_person',
          unitLabel: '1인 왕복',
          isAuto: true,
        },
      ],
      media: [
        {
          id: 'med2-1',
          type: 'hero',
          url: '/src/assets/images/resort_pool_terrace_1796760516065.jpg',
          caption: '4.5성 메콩 리조트 고정 & 72홀 프리미엄 일정',
          sort: 1,
        },
        {
          id: 'med2-2',
          type: 'golf',
          url: '/src/assets/images/course_long_vien_1796726138757.jpg',
          caption: 'Long Vien Golf Club — 장타 공략이 매력적인 리조트 코스',
          sort: 2,
        },
        {
          id: 'med2-3',
          type: 'golf',
          url: '/src/assets/images/course_lake_view_1796726139232.jpg',
          caption: 'Lake View Golf Club 워터 해저드 시그니처 홀',
          sort: 3,
        },
        {
          id: 'med2-4',
          type: 'hotel',
          url: '/src/assets/images/hotel_luxury_twin_1796726141345.jpg',
          caption: '4.5성 리조트 스위트 트윈 객실',
          sort: 4,
        },
        {
          id: 'med2-5',
          type: 'car',
          url: '/src/assets/images/club_vip_minivan_1796760513320.jpg',
          caption: '전 일정 전용 VIP 미니밴 & 한국어 전담 가이드',
          sort: 5,
        },
        {
          id: 'med2-6',
          type: 'dining',
          url: '/src/assets/images/clubhouse_dining_terrace_1796760516522.jpg',
          caption: '라운딩 후 즐기는 클럽하우스 테라스 라운지',
          sort: 6,
        },
        {
          id: 'med2-7',
          type: 'spa',
          url: '/src/assets/images/spa_lao_massage_1796726142226.jpg',
          caption: '라오스 전통안마 1.5시간 × 2회 포함',
          sort: 7,
        },
      ],
      itinerary: [
        { day: 1, title: '비엔티안 도착 및 리조트 체크인', schedule: ['공항 미팅 후 리조트 체크인, 환영 석식 맛집 안내'], meals: '불포함', stay: '4.5성 리조트 호텔' },
        { day: 2, title: '1라운드 — Lake View 18H · 전통안마 1회', schedule: ['오전 티오프 후 휴식 및 전통안마 1.5시간'], meals: '조식', stay: '4.5성 리조트 호텔' },
        { day: 3, title: '2라운드 — Long Vien 18H · 시내 라운지', schedule: ['롱비엔 18홀 라운딩 및 메콩강변 석식'], meals: '조식', stay: '4.5성 리조트 호텔' },
        { day: 4, title: '3라운드 — 메콩 C.C 18H · 전통안마 2회', schedule: ['메콩 코스 18홀 라운딩 및 전통안마 1.5시간'], meals: '조식', stay: '4.5성 리조트 호텔' },
        { day: 5, title: '4라운드 — 선택 18H · 출국', schedule: ['마지막 18홀 라운딩 후 공항 샌딩'], meals: '조식', stay: '귀국' },
      ],
      courses: [
        {
          name: 'Lake View Golf Club',
          koreanName: '레이크뷰 골프 클럽',
          holes: 18,
          par: 72,
          singleCartUsd: '$25 / 라운드',
          description: '도심과 가까워 이동 피로도가 적고 호수 풍광이 빼어난 비엔티안 대표 코스.',
          highlights: ['페어웨이 카트 진입', '안정적 그린 상태'],
          imageUrl: '/src/assets/images/course_lake_view_1796726139232.jpg',
        },
        {
          name: 'Long Vien Golf Club',
          koreanName: '롱비엔 골프 클럽',
          holes: 18,
          par: 72,
          singleCartUsd: '$15 / 라운드',
          description: '시원한 장타 공략이 매력적인 리조트형 18홀 코스.',
          highlights: ['쾌적한 클럽하우스', '합리적 싱글카트'],
          imageUrl: '/src/assets/images/course_long_vien_1796726138757.jpg',
        },
      ],
      hotels: [
        {
          grade: '4.5star',
          label: '4.5성 리조트 트윈 (기본 포함)',
          exampleNames: '메콩강변 리조트형 4.5성 호텔',
          roomType: '디럭스 트윈 (2인 1실 · 2실)',
          upgradeUsdCentsPerGroup: 0,
          features: ['수영장 및 리조트 정원', '조식 뷔페 포함'],
          imageUrl: '/src/assets/images/hotel_luxury_twin_1796726141345.jpg',
        },
      ],
      inclusions: ['4.5성 호텔 4박(조식 포함)', '72홀 그린·캐디·2인 카트', '전용 VIP 미니밴 4일', '한국어 가이드 5일', '전통안마 1.5H × 2회'],
      exclusions: ['항공권 및 보험', '중·석식', '공항 송영 $25/인', '기사·가이드·캐디 팁'],
      tips: [
        { target: '기사 · 가이드', amount: '1일 $10', note: '현지 직접 지불' },
        { target: '캐디', amount: '300,000~350,000 Kip ($14~$15)', note: '라운드별 1인 1캐디' },
      ],
      specialNotes: ['No Option · No Shopping 원칙 준수', '송금일 네이버 송금환율 기준'],
      faqs: [
        { q: '4박 5일 일정 중 휴식일 조정이 가능한가요?', a: '네, 4일 중 하루를 관광·휴식일로 전환하는 맞춤 견적도 가능합니다.' },
      ],
    },
  ];

  const tourPrices = [
    // TTL-3N01V: 4인 1조 총액 기준 $1,950 (일반회원) / $1,780 (파트너) / $1,520 (원가)
    { tourId: 'tour-ttl-3n01v', grade: 'member' as const, priceUsdCents: 195000, priceBasis: 'per_group' as const },
    { tourId: 'tour-ttl-3n01v', grade: 'partner' as const, priceUsdCents: 178000, priceBasis: 'per_group' as const },
    { tourId: 'tour-ttl-3n01v', grade: 'admin' as const, priceUsdCents: 152000, priceBasis: 'per_group' as const },
    // TTL-4N02V: 4인 1조 총액 기준 $2,640 (일반회원) / $2,400 (파트너) / $2,080 (원가)
    { tourId: 'tour-ttl-4n02v', grade: 'member' as const, priceUsdCents: 264000, priceBasis: 'per_group' as const },
    { tourId: 'tour-ttl-4n02v', grade: 'partner' as const, priceUsdCents: 240000, priceBasis: 'per_group' as const },
    { tourId: 'tour-ttl-4n02v', grade: 'admin' as const, priceUsdCents: 208000, priceBasis: 'per_group' as const },
  ];

  const bookings: BookingRecord[] = [
    {
      id: 'bk-1001',
      bookingNumber: 'GD-202612-001',
      userId: 'usr-member',
      userName: '김민수',
      userPhone: '010-4512-3388',
      userCompany: '강남 이글스 동호회',
      userGrade: 'member',
      clientName: '김민수 외 3인',
      tourId: 'tour-ttl-3n01v',
      tourCode: 'TTL-3N01V',
      tourTitle: '비엔티안 54홀 자유형',
      startDate: '2027-01-14',
      people: 4,
      hotelGrade: '4.5star',
      guideType: 'local_lao',
      singleRoomCount: 0,
      airportPickup: true,
      singleCartRounds: 0,
      weekendRounds: 2,
      thirdRoundCourse: 'Long Vien 18H',
      requestNote: '2일차 Lake View 오전 07:30 이전 티오프 선호합니다.',
      basePriceUsdCents: 195000,
      estimateUsdCents: 229000,
      finalUsdCents: 228000,
      exchangeRateKrw: 1412,
      status: 'confirmed',
      adminMemo: 'Lake View 07:24 / Long Vien 07:40 티타임 홀딩 완료. 4.5성 메콩 리조트 2실 배정.',
      breakdown: [
        { label: '기본 패키지 (4인 1조 · 54홀)', amountUsdCents: 195000 },
        { label: '4.5성 호텔 업그레이드 (3박 2실)', amountUsdCents: 12000 },
        { label: '주말 티오프 할증 (2라운드 × 4인 × $15)', amountUsdCents: 12000 },
        { label: '공항 왕복 송영 (4인 × $25)', amountUsdCents: 10000 },
      ],
      createdAt: '2026-12-03T06:30:00.000Z',
      updatedAt: '2026-12-04T02:15:00.000Z',
    },
    {
      id: 'bk-1002',
      bookingNumber: 'GD-202612-002',
      userId: 'usr-partner',
      userName: '박지연',
      userPhone: '010-7789-4210',
      userCompany: '서울투어 파트너스',
      userGrade: 'partner',
      clientName: '정성호 대표님 팀 (4인)',
      tourId: 'tour-ttl-3n01v',
      tourCode: 'TTL-3N01V',
      tourTitle: '비엔티안 54홀 자유형',
      startDate: '2027-01-21',
      people: 4,
      hotelGrade: '4star',
      guideType: 'korean_speaking',
      singleRoomCount: 1,
      airportPickup: true,
      singleCartRounds: 3,
      weekendRounds: 1,
      thirdRoundCourse: 'Lake View 18H',
      requestNote: '파트너 대리 예약입니다. 고객명 정성호 대표님으로 견적서 발행 부탁드립니다.',
      basePriceUsdCents: 178000,
      estimateUsdCents: 222000,
      finalUsdCents: 220000,
      exchangeRateKrw: 1412,
      status: 'paid',
      adminMemo: '입금 확인 완료 (원화 송금환율 1,412원 기준). 한국어 가이드 김실장 배정.',
      breakdown: [
        { label: '파트너 전용 기본가 (4인 1조 · 54홀)', amountUsdCents: 178000 },
        { label: '한국어 가이드 업그레이드 (4일)', amountUsdCents: 16000 },
        { label: '1인 1실 추가 (1인 × 3박 × $20)', amountUsdCents: 6000 },
        { label: '주말 티오프 할증 (1라운드 × 4인 × $15)', amountUsdCents: 6000 },
        { label: '싱글카트 예상 (3라운드 × $20)', amountUsdCents: 6000 },
        { label: '공항 왕복 송영 (4인 × $25)', amountUsdCents: 10000 },
      ],
      createdAt: '2026-12-01T04:10:00.000Z',
      updatedAt: '2026-12-05T09:00:00.000Z',
    },
  ];

  const notices: NoticeRecord[] = [
    {
      id: 'ntc-1',
      title: '[필독] 송금일 기준 네이버 송금환율 적용 및 입금 안내',
      category: '환율안내',
      body: '본 회원 전용 몰의 모든 패키지 금액은 USD 기준이며, 원화 계좌 이체 시 입금 당일 오전 10시 고시 "네이버 송금환율(전신환 매도율)"을 적용합니다.\n\n예약 신청 단계에서는 예상 금액만 안내되며, 관리자가 골프장 티오프와 호텔 객실 가능 여부를 확인한 후 확정 견적서(PDF)와 입금 계좌를 안내해 드립니다.',
      isPinned: true,
      createdAt: '2026-12-01T01:00:00.000Z',
    },
    {
      id: 'ntc-2',
      title: '2026-2027 동계 성수기(12월~2월) Lake View & Long Vien 티타임 안내',
      category: '성수기',
      body: '12월부터 2월은 비엔티안 건기 최성수기로, 오전 07:00~08:30 골든 티타임이 출발 3주 전 조기 마감되는 경우가 많습니다.\n\n주말(토·일) 및 라오스 공휴일 티오프는 구장별로 $10~$15의 추가 요금이 발생하며, 예약 계산기에서 출발일 선택 시 자동으로 주말 라운드 수가 계산됩니다.',
      isPinned: true,
      createdAt: '2026-12-04T03:00:00.000Z',
    },
    {
      id: 'ntc-3',
      title: 'Long Vien 골프장 카트 및 캐디 매너팁 안내',
      category: '골프장',
      body: '롱비엔 C.C는 2인 1카트 기준이 기본 포함되어 있으며, 싱글카트 희망 시 $13~$15(레이크뷰는 $25)가 추가됩니다.\n\n캐디 팁은 18홀 종료 후 300,000~350,000 Kip($14~15 상당)을 1인 1캐디에게 직접 전달해 주시기 바랍니다.',
      isPinned: false,
      createdAt: '2026-12-06T05:00:00.000Z',
    },
  ];

  const auditLogs: AuditLogRecord[] = [
    {
      id: 'aud-1',
      adminId: 'usr-admin',
      adminName: '이정훈',
      action: '예약 입금 확인',
      target: 'GD-202612-002 (박지연 · 서울투어 파트너스)',
      before: '확정 (입금 대기)',
      after: '입금 완료 ($2,200)',
      createdAt: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 'aud-2',
      adminId: 'usr-admin',
      adminName: '이정훈',
      action: '예약 금액 확정',
      target: 'GD-202612-001 (김민수)',
      before: '신청 ($2,290 예상)',
      after: '확정 ($2,280)',
      createdAt: '2026-12-04T02:15:00.000Z',
    },
    {
      id: 'aud-3',
      adminId: 'usr-admin',
      adminName: '이정훈',
      action: '초대코드 발급',
      target: 'PARTNER-KR01',
      before: '-',
      after: '파트너 등급 / 최대 15회',
      createdAt: now,
    },
  ];

  return {
    users,
    invites,
    tours,
    tourPrices,
    bookings,
    notices,
    auditLogs,
  };
}

let cachedStore: StoreData | null = null;

export function getStore(): StoreData {
  if (cachedStore) return cachedStore;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    cachedStore = createInitialStore();
    saveStore(cachedStore);
    return cachedStore;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as StoreData;
    const seed = createInitialStore();
    let migrated = false;

    for (const seedTour of seed.tours) {
      const existing = parsed.tours.find((t) => t.id === seedTour.id);
      if (!existing) continue;
      const existingUrls = new Set(existing.media.map((m) => m.url));
      const needsMediaSync =
        seedTour.media.some((m) => !existingUrls.has(m.url)) ||
        (seedTour.id === 'tour-ttl-4n02v' &&
          existing.media[0]?.url !== seedTour.media[0]?.url);
      if (needsMediaSync) {
        existing.media = seedTour.media;
        migrated = true;
      }
      const existing4Star = existing.hotels.find((h) => h.grade === '4star');
      const seed4Star = seedTour.hotels.find((h) => h.grade === '4star');
      if (
        existing4Star &&
        seed4Star &&
        existing4Star.imageUrl !== seed4Star.imageUrl
      ) {
        existing4Star.imageUrl = seed4Star.imageUrl;
        migrated = true;
      }
    }

    cachedStore = parsed;
    if (migrated) {
      saveStore(cachedStore);
    }
    return cachedStore;
  } catch {
    cachedStore = createInitialStore();
    saveStore(cachedStore);
    return cachedStore;
  }
}

export function saveStore(data: StoreData): void {
  cachedStore = data;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function appendAuditLog(
  store: StoreData,
  admin: UserRecord,
  action: string,
  target: string,
  before: string,
  after: string
): void {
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
