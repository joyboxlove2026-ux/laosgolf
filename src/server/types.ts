export type UserGrade = 'pending' | 'member' | 'partner' | 'admin' | 'blocked';

export type BookingStatus = 'requested' | 'confirmed' | 'paid' | 'completed' | 'cancelled';

export type PriceBasis = 'per_group' | 'per_person';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  phone: string;
  kakaoId: string;
  company: string;
  grade: UserGrade;
  inviteId: string | null;
  approvedAt: string | null;
  failedAttempts: number;
  lockedUntil: string | null;
  memo: string;
  createdAt: string;
}

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  phone: string;
  kakaoId: string;
  company: string;
  grade: UserGrade;
  approvedAt: string | null;
  memo: string;
  createdAt: string;
}

export interface InviteRecord {
  id: string;
  code: string;
  defaultGrade: 'member' | 'partner';
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  memo: string;
  isActive: boolean;
  createdAt: string;
}

export interface TourItem {
  id: string;
  sort: number;
  category: 'hotel' | 'golf' | 'guide' | 'car' | 'massage';
  name: string;
  days: string;
  units: string;
  note: string;
}

export interface TourOption {
  id: string;
  code: string;
  name: string;
  description: string;
  priceUsdCents: number;
  unit: 'per_person' | 'per_night_per_person' | 'per_round' | 'per_group' | 'info';
  unitLabel: string;
  isAuto: boolean;
}

export interface TourMedia {
  id: string;
  type: 'hero' | 'golf' | 'hotel' | 'car' | 'dining' | 'spa';
  url: string;
  caption: string;
  sort: number;
}

export interface TourItineraryDay {
  day: number;
  title: string;
  schedule: string[];
  meals: string;
  stay: string;
}

export interface GolfCourseInfo {
  name: string;
  koreanName: string;
  holes: number;
  par: number;
  singleCartUsd: string;
  description: string;
  highlights: string[];
  imageUrl: string;
}

export interface HotelComparison {
  grade: '4star' | '4.5star';
  label: string;
  exampleNames: string;
  roomType: string;
  upgradeUsdCentsPerGroup: number;
  features: string[];
  imageUrl: string;
}

export interface TourFaq {
  q: string;
  a: string;
}

export interface TourPrice {
  tourId: string;
  grade: 'member' | 'partner' | 'admin';
  priceUsdCents: number;
  priceBasis: PriceBasis;
}

export interface TourRecord {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  location: string;
  nights: number;
  days: number;
  holes: number;
  groupSize: number;
  summary: string;
  isVisible: boolean;
  isFeatured: boolean;
  items: TourItem[];
  options: TourOption[];
  media: TourMedia[];
  itinerary: TourItineraryDay[];
  courses: GolfCourseInfo[];
  hotels: HotelComparison[];
  inclusions: string[];
  exclusions: string[];
  tips: { target: string; amount: string; note: string }[];
  specialNotes: string[];
  faqs: TourFaq[];
}

export interface TourClientView extends TourRecord {
  pricing: {
    displayPriceUsdCents: number;
    priceBasis: PriceBasis;
    gradeApplied: UserGrade;
    retailPriceUsdCents?: number; // only provided to partner or admin
    partnerPriceUsdCents?: number; // only provided to admin
    costPriceUsdCents?: number; // only provided to admin
  };
}

export interface BookingRecord {
  id: string;
  bookingNumber: string;
  userId: string;
  userName: string;
  userPhone: string;
  userCompany: string;
  userGrade: UserGrade;
  clientName: string;
  tourId: string;
  tourCode: string;
  tourTitle: string;
  startDate: string;
  people: number;
  hotelGrade: '4star' | '4.5star';
  guideType: 'local_lao' | 'korean_speaking';
  singleRoomCount: number;
  airportPickup: boolean;
  singleCartRounds: number;
  weekendRounds: number;
  thirdRoundCourse: string;
  requestNote: string;
  basePriceUsdCents: number;
  estimateUsdCents: number;
  finalUsdCents: number | null;
  exchangeRateKrw: number;
  status: BookingStatus;
  adminMemo: string;
  breakdown: { label: string; amountUsdCents: number }[];
  createdAt: string;
  updatedAt: string;
}

export interface NoticeRecord {
  id: string;
  title: string;
  category: '환율안내' | '골프장' | '성수기' | '운영공지';
  body: string;
  isPinned: boolean;
  createdAt: string;
}

export type CommunityCategory = '후기' | '동행모집' | '질문팁' | '자유';

export interface CommunityCommentRecord {
  id: string;
  postId: string;
  userId: string;
  authorName: string;
  authorGrade: UserGrade;
  body: string;
  createdAt: string;
}

export interface CommunityPostRecord {
  id: string;
  userId: string;
  authorName: string;
  authorCompany: string;
  authorGrade: UserGrade;
  category: CommunityCategory;
  title: string;
  body: string;
  rating?: number;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  adminId: string;
  adminName: string;
  action: string;
  target: string;
  before: string;
  after: string;
  createdAt: string;
}

export interface StoreData {
  users: UserRecord[];
  invites: InviteRecord[];
  tours: TourRecord[];
  tourPrices: TourPrice[];
  bookings: BookingRecord[];
  notices: NoticeRecord[];
  communityPosts: CommunityPostRecord[];
  communityComments: CommunityCommentRecord[];
  auditLogs: AuditLogRecord[];
}

export interface CourseWeatherForecastDay {
  dateLabel: string;
  weekdayKo: string;
  conditionType: string;
  conditionKo: string;
  iconUri: string | null;
  maxTempC: number | null;
  minTempC: number | null;
  rainProbability: number;
  humidity: number | null;
  windKmh: number | null;
}

export interface CourseWeatherResponse {
  courseKey: string;
  courseNameKo: string;
  placeName: string;
  formattedAddress: string;
  googleMapsUri: string | null;
  timeZoneId: string;
  fetchedAt: string;
  cached: boolean;
  current: {
    observedAt: string;
    isDaytime: boolean;
    tempC: number;
    feelsLikeC: number;
    todayMaxC: number | null;
    todayMinC: number | null;
    humidity: number;
    uvIndex: number;
    windKmh: number;
    windGustKmh: number | null;
    windDirectionKo: string;
    rainProbability: number;
    cloudCover: number;
    conditionType: string;
    conditionKo: string;
    iconUri: string | null;
    advisory: string;
  };
  forecastDays: CourseWeatherForecastDay[];
}
