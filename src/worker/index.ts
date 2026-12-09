import crypto from 'node:crypto';
import {
  appendAuditLog,
  buildTourClientView,
  calculateBookingEstimate,
  getStore,
  getUserById,
  hashPassword,
  saveStore,
  sessionStore,
  setDb,
  toSafeUser,
  verifyPassword,
} from '../server/db.ts';
import type {
  BookingRecord,
  BookingStatus,
  CommunityCategory,
  CommunityCommentRecord,
  CommunityPostRecord,
  UserGrade,
  UserRecord,
} from '../server/types.ts';
import {
  getCourseWeather,
  VIENTIANE_COURSES,
  WeatherServiceError,
} from '../server/weather.ts';
import { createApp, type MiniRequest as Request, type MiniResponse as Response, type NextFunction } from './miniExpress.ts';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  [key: string]: unknown;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

interface AuthRequest extends Request {
  currentUser?: UserRecord;
  sessionToken?: string;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k && v.length > 0) {
      result[k] = decodeURIComponent(v.join('='));
    }
  }
  return result;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies['gd_session'] || null;
}

async function attachSession(req: AuthRequest, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (token) {
    const entry = await sessionStore.get(token);
    if (entry && entry.expiresAt > Date.now()) {
      const user = await getUserById(entry.userId);
      if (user && user.grade !== 'blocked') {
        req.currentUser = user;
        req.sessionToken = token;
      }
    } else if (entry) {
      await sessionStore.delete(token);
    }
  }
  next();
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    return res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
  }
  next();
}

function requireApprovedMember(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    return res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
  }
  if (req.currentUser.grade === 'pending') {
    return res.status(403).json({ error: '관리자 승인 대기 중인 계정입니다.', code: 'APPROVAL_PENDING' });
  }
  if (req.currentUser.grade === 'blocked') {
    return res.status(403).json({ error: '이용이 정지된 계정입니다.', code: 'ACCOUNT_BLOCKED' });
  }
  next();
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    return res.status(401).json({ error: '로그인이 필요합니다.', code: 'UNAUTHORIZED' });
  }
  if (req.currentUser.grade !== 'admin') {
    return res.status(403).json({ error: '관리자 권한이 필요합니다.', code: 'FORBIDDEN' });
  }
  next();
}

const app = createApp();

{

  // Prevent search engine indexing via HTTP response headers as well
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    next();
  });

  app.use('/api', attachSession);

  // ---------------- AUTH ROUTES ----------------
  app.get('/api/auth/me', async (req: AuthRequest, res) => {
    if (!req.currentUser) {
      return res.json({ user: null });
    }
    return res.json({ user: toSafeUser(req.currentUser) });
  });

  app.post('/api/auth/login', async (req: AuthRequest, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: '이메일과 비밀번호를 입력해 주세요.' });
    }

    const store = await getStore();
    const user = store.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) {
      return res.status(401).json({ error: '이메일 또는 비밀번호가 올바르지 않습니다.' });
    }

    if (user.grade === 'blocked') {
      return res.status(403).json({ error: '이용이 정지된 계정입니다. 운영팀으로 문의해 주세요.' });
    }

    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      const remainMin = Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 60000);
      return res.status(429).json({
        error: `비밀번호 5회 오류로 계정이 잠겼습니다. ${remainMin}분 후 다시 시도해 주세요.`,
      });
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      user.failedAttempts += 1;
      if (user.failedAttempts >= 5) {
        user.lockedUntil = new Date(Date.now() + 10 * 60 * 1000).toISOString();
        user.failedAttempts = 0;
        await saveStore(store);
        return res.status(429).json({
          error: '로그인 5회 실패로 보안을 위해 10분간 로그인이 잠겼습니다.',
        });
      }
      await saveStore(store);
      return res.status(401).json({
        error: `이메일 또는 비밀번호가 올바르지 않습니다. (${user.failedAttempts}/5회 실패)`,
      });
    }

    user.failedAttempts = 0;
    user.lockedUntil = null;
    await saveStore(store);

    const token = crypto.randomBytes(32).toString('hex');
    await sessionStore.set(token, {
      userId: user.id,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });

    res.setHeader(
      'Set-Cookie',
      `gd_session=${token}; HttpOnly; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}; SameSite=Lax`
    );

    return res.json({
      token,
      user: toSafeUser(user),
    });
  });

  app.post('/api/auth/logout', async (req: AuthRequest, res) => {
    if (req.sessionToken) {
      await sessionStore.delete(req.sessionToken);
    }
    res.setHeader('Set-Cookie', 'gd_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax');
    return res.json({ ok: true });
  });

  app.post('/api/auth/validate-invite', async (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    if (!code) {
      return res.status(400).json({ valid: false, error: '초대코드를 입력해 주세요.' });
    }
    const store = await getStore();
    const invite = store.invites.find((i) => i.code.toUpperCase() === code);
    if (!invite || !invite.isActive) {
      return res.status(404).json({ valid: false, error: '유효하지 않은 초대코드입니다.' });
    }
    if (new Date(invite.expiresAt).getTime() < Date.now()) {
      return res.status(400).json({ valid: false, error: '만료된 초대코드입니다.' });
    }
    if (invite.usedCount >= invite.maxUses) {
      return res.status(400).json({ valid: false, error: '사용 횟수가 모두 소진된 초대코드입니다.' });
    }
    return res.json({
      valid: true,
      defaultGrade: invite.defaultGrade,
      label: invite.defaultGrade === 'partner' ? '협력 파트너 에이전트 초대코드 확인됨' : '일반 회원 초대코드 확인됨',
    });
  });

  app.post('/api/auth/register', async (req, res) => {
    const { name, phone, email, kakaoId, company, inviteCode, password } = req.body ?? {};
    if (!name?.trim() || !phone?.trim() || !email?.trim() || !inviteCode?.trim() || !password) {
      return res.status(400).json({ error: '필수 항목을 모두 입력해 주세요.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: '비밀번호는 6자 이상으로 설정해 주세요.' });
    }

    const store = await getStore();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPhone = String(phone).trim().replace(/\s+/g, '');
    const cleanCode = String(inviteCode).trim().toUpperCase();

    const invite = store.invites.find((i) => i.code.toUpperCase() === cleanCode);
    if (!invite || !invite.isActive) {
      return res.status(400).json({ error: '유효하지 않은 초대코드입니다.' });
    }
    if (new Date(invite.expiresAt).getTime() < Date.now()) {
      return res.status(400).json({ error: '만료된 초대코드입니다.' });
    }
    if (invite.usedCount >= invite.maxUses) {
      return res.status(400).json({ error: '사용 가능 횟수를 초과한 초대코드입니다.' });
    }

    const dupEmail = store.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (dupEmail) {
      return res.status(409).json({ error: '이미 가입 신청 또는 등록된 이메일입니다.' });
    }
    const dupPhone = store.users.find((u) => u.phone.replace(/-/g, '') === cleanPhone.replace(/-/g, ''));
    if (dupPhone) {
      return res.status(409).json({ error: '이미 등록된 휴대폰 번호입니다.' });
    }

    const newUser: UserRecord = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email: cleanEmail,
      passwordHash: await hashPassword(String(password)),
      name: String(name).trim(),
      phone: cleanPhone,
      kakaoId: String(kakaoId || '').trim(),
      company: String(company || '개인').trim(),
      grade: 'pending',
      inviteId: invite.id,
      approvedAt: null,
      failedAttempts: 0,
      lockedUntil: null,
      memo: `초대코드(${invite.code})로 신청 · 희망등급: ${invite.defaultGrade === 'partner' ? '파트너' : '일반회원'}`,
      createdAt: new Date().toISOString(),
    };

    invite.usedCount += 1;
    store.users.unshift(newUser);
    await saveStore(store);

    const token = crypto.randomBytes(32).toString('hex');
    await sessionStore.set(token, {
      userId: newUser.id,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });

    res.setHeader(
      'Set-Cookie',
      `gd_session=${token}; HttpOnly; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}; SameSite=Lax`
    );

    return res.status(201).json({
      token,
      user: toSafeUser(newUser),
    });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) {
      return res.status(400).json({ error: '이메일 주소를 입력해 주세요.' });
    }
    return res.json({
      ok: true,
      message: `${email} 주소로 비밀번호 재설정 안내를 발송했습니다. (데모 환경에서는 운영팀 카카오톡으로 즉시 재발급을 도와드립니다.)`,
    });
  });

  // ---------------- PROFILE ----------------
  app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    const store = await getStore();
    const user = store.users.find((u) => u.id === req.currentUser!.id);
    if (!user) return res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });

    const { phone, kakaoId, company, currentPassword, newPassword } = req.body ?? {};
    if (typeof phone === 'string' && phone.trim()) user.phone = phone.trim();
    if (typeof kakaoId === 'string') user.kakaoId = kakaoId.trim();
    if (typeof company === 'string' && company.trim()) user.company = company.trim();

    if (newPassword) {
      if (!currentPassword || !await verifyPassword(String(currentPassword), user.passwordHash)) {
        return res.status(400).json({ error: '현재 비밀번호가 일치하지 않습니다.' });
      }
      if (String(newPassword).length < 6) {
        return res.status(400).json({ error: '새 비밀번호는 6자 이상이어야 합니다.' });
      }
      user.passwordHash = await hashPassword(String(newPassword));
    }

    await saveStore(store);
    return res.json({ user: toSafeUser(user) });
  });

  // ---------------- MEMBER TOURS (STRICT SERVER PRICE FILTERING) ----------------
  app.get('/api/tours', requireApprovedMember, async (req: AuthRequest, res) => {
    const store = await getStore();
    const grade = req.currentUser!.grade;
    const tours = store.tours
      .map((t) => buildTourClientView(t, store, grade))
      .filter((t): t is NonNullable<typeof t> => t !== null);
    return res.json({ tours });
  });

  app.get('/api/tours/:id', requireApprovedMember, async (req: AuthRequest, res) => {
    const store = await getStore();
    const tour = store.tours.find((t) => t.id === req.params.id || t.code === req.params.id);
    if (!tour) {
      return res.status(404).json({ error: '상품을 찾을 수 없습니다.' });
    }
    const view = buildTourClientView(tour, store, req.currentUser!.grade);
    if (!view) {
      return res.status(404).json({ error: '현재 열람할 수 없는 상품입니다.' });
    }
    return res.json({ tour: view });
  });

  // ---------------- BOOKINGS ----------------
  app.get('/api/bookings', requireApprovedMember, async (req: AuthRequest, res) => {
    const store = await getStore();
    const user = req.currentUser!;
    const bookings =
      user.grade === 'admin'
        ? store.bookings
        : store.bookings.filter((b) => b.userId === user.id);
    return res.json({ bookings });
  });

  app.post('/api/bookings', requireApprovedMember, async (req: AuthRequest, res) => {
    const user = req.currentUser!;
    const {
      tourId,
      startDate,
      people,
      hotelGrade,
      guideType,
      singleRoomCount,
      airportPickup,
      singleCartRounds,
      weekendRounds,
      thirdRoundCourse,
      clientName,
      requestNote,
    } = req.body ?? {};

    const store = await getStore();
    const tour = store.tours.find((t) => t.id === tourId || t.code === tourId);
    if (!tour || !tour.isVisible) {
      return res.status(404).json({ error: '예약 가능한 상품을 찾을 수 없습니다.' });
    }

    if (!startDate || typeof startDate !== 'string') {
      return res.status(400).json({ error: '출발일을 선택해 주세요.' });
    }

    const numPeople = Math.max(2, Math.min(12, Number(people) || 4));
    const resolvedHotelGrade = hotelGrade === '4.5star' ? '4.5star' : '4star';
    const resolvedGuideType = guideType === 'korean_speaking' ? 'korean_speaking' : 'local_lao';
    const resolvedSingleRooms = Math.max(0, Math.min(numPeople, Number(singleRoomCount) || 0));
    const resolvedSingleCart = Math.max(0, Math.min(12, Number(singleCartRounds) || 0));

    const calc = calculateBookingEstimate(tour, store, user.grade, {
      startDate,
      people: numPeople,
      hotelGrade: resolvedHotelGrade,
      guideType: resolvedGuideType,
      singleRoomCount: resolvedSingleRooms,
      airportPickup: Boolean(airportPickup),
      singleCartRounds: resolvedSingleCart,
      weekendRounds: typeof weekendRounds === 'number' ? weekendRounds : undefined,
    });

    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const seq = String(store.bookings.length + 1).padStart(3, '0');

    const newBooking: BookingRecord = {
      id: `bk-${crypto.randomUUID().slice(0, 8)}`,
      bookingNumber: `GD-${ym}-${seq}`,
      userId: user.id,
      userName: user.name,
      userPhone: user.phone,
      userCompany: user.company,
      userGrade: user.grade,
      clientName:
        user.grade === 'partner' && typeof clientName === 'string' && clientName.trim()
          ? clientName.trim()
          : `${user.name} 외 ${Math.max(0, numPeople - 1)}인`,
      tourId: tour.id,
      tourCode: tour.code,
      tourTitle: tour.title,
      startDate,
      people: numPeople,
      hotelGrade: resolvedHotelGrade,
      guideType: resolvedGuideType,
      singleRoomCount: resolvedSingleRooms,
      airportPickup: Boolean(airportPickup),
      singleCartRounds: resolvedSingleCart,
      weekendRounds: calc.weekendRounds,
      thirdRoundCourse: typeof thirdRoundCourse === 'string' && thirdRoundCourse ? thirdRoundCourse : 'Long Vien 18H',
      requestNote: typeof requestNote === 'string' ? requestNote.trim() : '',
      basePriceUsdCents: calc.basePriceUsdCents,
      estimateUsdCents: calc.estimateUsdCents,
      finalUsdCents: null,
      exchangeRateKrw: 1412,
      status: 'requested',
      adminMemo: '',
      breakdown: calc.breakdown,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    store.bookings.unshift(newBooking);
    await saveStore(store);

    return res.status(201).json({ booking: newBooking });
  });

  app.patch('/api/bookings/:id/cancel', requireApprovedMember, async (req: AuthRequest, res) => {
    const store = await getStore();
    const booking = store.bookings.find((b) => b.id === req.params.id);
    if (!booking) {
      return res.status(404).json({ error: '예약 내역을 찾을 수 없습니다.' });
    }
    if (booking.userId !== req.currentUser!.id && req.currentUser!.grade !== 'admin') {
      return res.status(403).json({ error: '권한이 없습니다.' });
    }
    if (booking.status === 'paid' || booking.status === 'completed') {
      return res.status(400).json({ error: '입금 완료 이후 취소는 운영팀으로 문의해 주세요.' });
    }
    booking.status = 'cancelled';
    booking.updatedAt = new Date().toISOString();
    await saveStore(store);
    return res.json({ booking });
  });

  // ---------------- NOTICES ----------------
  app.get('/api/notices', requireApprovedMember, async (_req, res) => {
    const store = await getStore();
    const sorted = [...store.notices].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
    return res.json({ notices: sorted });
  });

  // ---------------- WEATHER (GOOGLE MAPS PLATFORM PROXY) ----------------
  app.get('/api/weather/vientiane', requireApprovedMember, async (req, res) => {
    const courseKey =
      typeof req.query.course === 'string' ? req.query.course : 'lakeview';
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';

    try {
      const weather = await getCourseWeather(courseKey, refresh);
      return res.json({
        courses: VIENTIANE_COURSES.map((c) => ({ key: c.key, nameKo: c.nameKo })),
        weather,
      });
    } catch (err) {
      if (err instanceof WeatherServiceError) {
        return res.status(err.status).json({
          error: err.message,
          code: err.code,
        });
      }
      return res.status(502).json({
        error: '현지 날씨 정보를 불러오는 중 일시적인 오류가 발생했습니다.',
        code: 'GMP_WEATHER_ERROR',
      });
    }
  });

  // ---------------- COMMUNITY BOARD ----------------
  app.get('/api/community/posts', requireApprovedMember, async (req: AuthRequest, res) => {
    const store = await getStore();
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    let posts = store.communityPosts;
    if (category && category !== '전체') {
      posts = posts.filter((p) => p.category === category);
    }
    return res.json({ posts });
  });

  app.get('/api/community/posts/:id', requireApprovedMember, async (req: AuthRequest, res) => {
    const store = await getStore();
    const post = store.communityPosts.find((p) => p.id === req.params.id);
    if (!post) {
      return res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
    }
    post.viewsCount += 1;
    await saveStore(store);

    const comments = store.communityComments.filter((c) => c.postId === post.id);
    return res.json({ post, comments });
  });

  app.post('/api/community/posts', requireApprovedMember, async (req: AuthRequest, res) => {
    const user = req.currentUser!;
    const { category, title, body, rating } = req.body ?? {};
    const validCategories = ['후기', '동행모집', '질문팁', '자유'];

    if (!category || !validCategories.includes(category)) {
      return res.status(400).json({ error: '올바른 카테고리를 선택해 주세요.' });
    }
    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: '제목을 입력해 주세요.' });
    }
    if (!body || typeof body !== 'string' || !body.trim()) {
      return res.status(400).json({ error: '내용을 입력해 주세요.' });
    }

    const store = await getStore();
    const newPost: CommunityPostRecord = {
      id: `pst-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      authorName: user.name,
      authorCompany: user.company || '동문 회원',
      authorGrade: user.grade,
      category: category as CommunityCategory,
      title: title.trim(),
      body: body.trim(),
      rating: category === '후기' && typeof rating === 'number' ? Math.max(1, Math.min(5, rating)) : undefined,
      viewsCount: 1,
      likesCount: 0,
      commentsCount: 0,
      createdAt: new Date().toISOString(),
    };

    store.communityPosts.unshift(newPost);
    await saveStore(store);
    return res.status(201).json({ post: newPost });
  });

  app.post('/api/community/posts/:id/like', requireApprovedMember, async (req: AuthRequest, res) => {
    const store = await getStore();
    const post = store.communityPosts.find((p) => p.id === req.params.id);
    if (!post) {
      return res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
    }
    post.likesCount += 1;
    await saveStore(store);
    return res.json({ post });
  });

  app.post('/api/community/posts/:id/comments', requireApprovedMember, async (req: AuthRequest, res) => {
    const user = req.currentUser!;
    const { body } = req.body ?? {};
    if (!body || typeof body !== 'string' || !body.trim()) {
      return res.status(400).json({ error: '댓글 내용을 입력해 주세요.' });
    }

    const store = await getStore();
    const post = store.communityPosts.find((p) => p.id === req.params.id);
    if (!post) {
      return res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
    }

    const newComment: CommunityCommentRecord = {
      id: `cmt-${crypto.randomUUID().slice(0, 8)}`,
      postId: post.id,
      userId: user.id,
      authorName: user.name,
      authorGrade: user.grade,
      body: body.trim(),
      createdAt: new Date().toISOString(),
    };

    store.communityComments.push(newComment);
    post.commentsCount += 1;
    await saveStore(store);
    return res.status(201).json({ comment: newComment, post });
  });

  app.delete('/api/community/posts/:id', requireApprovedMember, async (req: AuthRequest, res) => {
    const user = req.currentUser!;
    const store = await getStore();
    const idx = store.communityPosts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
    }
    const post = store.communityPosts[idx];
    if (post.userId !== user.id && user.grade !== 'admin') {
      return res.status(403).json({ error: '삭제 권한이 없습니다.' });
    }

    store.communityPosts.splice(idx, 1);
    store.communityComments = store.communityComments.filter((c) => c.postId !== post.id);
    await saveStore(store);
    return res.json({ ok: true });
  });

  // ---------------- ADMIN ROUTES ----------------
  app.get('/api/admin/dashboard', requireAdmin, async (_req, res) => {
    const store = await getStore();
    const pendingMembers = store.users.filter((u) => u.grade === 'pending');
    const requestedBookings = store.bookings.filter((b) => b.status === 'requested').length;
    const confirmedBookings = store.bookings.filter((b) => b.status === 'confirmed').length;
    const paidBookings = store.bookings.filter((b) => b.status === 'paid' || b.status === 'completed').length;

    const upcomingDepartures = [...store.bookings]
      .filter((b) => b.status !== 'cancelled')
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 6);

    return res.json({
      stats: {
        pendingMembersCount: pendingMembers.length,
        totalMembersCount: store.users.filter((u) => u.grade === 'member' || u.grade === 'partner').length,
        requestedBookings,
        confirmedBookings,
        paidBookings,
      },
      pendingMembers: pendingMembers.map(toSafeUser),
      upcomingDepartures,
      recentLogs: store.auditLogs.slice(0, 8),
    });
  });

  app.get('/api/admin/members', requireAdmin, async (_req, res) => {
    const store = await getStore();
    return res.json({ members: store.users.map(toSafeUser) });
  });

  app.patch('/api/admin/members/:id', requireAdmin, async (req: AuthRequest, res) => {
    const store = await getStore();
    const target = store.users.find((u) => u.id === req.params.id);
    if (!target) return res.status(404).json({ error: '회원을 찾을 수 없습니다.' });

    const { grade, memo } = req.body ?? {};
    const validGrades: UserGrade[] = ['pending', 'member', 'partner', 'admin', 'blocked'];
    const beforeSummary = `등급:${target.grade}`;

    if (grade && validGrades.includes(grade)) {
      if (target.id === req.currentUser!.id && grade !== 'admin') {
        return res.status(400).json({ error: '현재 로그인한 관리자 본인의 등급은 낮출 수 없습니다.' });
      }
      target.grade = grade;
      if ((grade === 'member' || grade === 'partner') && !target.approvedAt) {
        target.approvedAt = new Date().toISOString();
      }
    }
    if (typeof memo === 'string') {
      target.memo = memo;
    }

    await appendAuditLog(
      store,
      req.currentUser!,
      '회원 등급/정보 변경',
      `${target.name} (${target.email})`,
      beforeSummary,
      `등급:${target.grade}`
    );
    await saveStore(store);

    return res.json({ member: toSafeUser(target) });
  });

  app.get('/api/admin/invites', requireAdmin, async (_req, res) => {
    const store = await getStore();
    return res.json({ invites: store.invites });
  });

  app.post('/api/admin/invites', requireAdmin, async (req: AuthRequest, res) => {
    const { code, defaultGrade, maxUses, expiresAt, memo } = req.body ?? {};
    const store = await getStore();
    const cleanCode =
      typeof code === 'string' && code.trim()
        ? code.trim().toUpperCase()
        : `GD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    if (store.invites.some((i) => i.code.toUpperCase() === cleanCode)) {
      return res.status(409).json({ error: '이미 존재하는 초대코드입니다.' });
    }

    const newInvite = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      code: cleanCode,
      defaultGrade: defaultGrade === 'partner' ? ('partner' as const) : ('member' as const),
      maxUses: Math.max(1, Number(maxUses) || 10),
      usedCount: 0,
      expiresAt: typeof expiresAt === 'string' && expiresAt ? expiresAt : '2027-12-31',
      memo: typeof memo === 'string' ? memo.trim() : '',
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    store.invites.unshift(newInvite);
    await appendAuditLog(
      store,
      req.currentUser!,
      '초대코드 발급',
      cleanCode,
      '-',
      `${newInvite.defaultGrade} / 최대 ${newInvite.maxUses}회`
    );
    await saveStore(store);
    return res.status(201).json({ invite: newInvite });
  });

  app.patch('/api/admin/invites/:id', requireAdmin, async (req: AuthRequest, res) => {
    const store = await getStore();
    const invite = store.invites.find((i) => i.id === req.params.id);
    if (!invite) return res.status(404).json({ error: '초대코드를 찾을 수 없습니다.' });

    const before = invite.isActive ? '활성' : '비활성';
    if (typeof req.body?.isActive === 'boolean') {
      invite.isActive = req.body.isActive;
    }
    await appendAuditLog(
      store,
      req.currentUser!,
      '초대코드 상태 변경',
      invite.code,
      before,
      invite.isActive ? '활성' : '비활성'
    );
    await saveStore(store);
    return res.json({ invite });
  });

  app.get('/api/admin/tours', requireAdmin, async (_req, res) => {
    const store = await getStore();
    const tours = store.tours.map((t) => buildTourClientView(t, store, 'admin')).filter(Boolean);
    return res.json({ tours });
  });

  app.patch('/api/admin/tours/:id', requireAdmin, async (req: AuthRequest, res) => {
    const store = await getStore();
    const tour = store.tours.find((t) => t.id === req.params.id);
    if (!tour) return res.status(404).json({ error: '상품을 찾을 수 없습니다.' });

    const {
      title,
      subtitle,
      summary,
      isVisible,
      memberPriceUsdCents,
      partnerPriceUsdCents,
      costPriceUsdCents,
      options,
    } = req.body ?? {};

    const prevMember = store.tourPrices.find((p) => p.tourId === tour.id && p.grade === 'member')?.priceUsdCents;
    const prevPartner = store.tourPrices.find((p) => p.tourId === tour.id && p.grade === 'partner')?.priceUsdCents;

    if (typeof title === 'string' && title.trim()) tour.title = title.trim();
    if (typeof subtitle === 'string') tour.subtitle = subtitle.trim();
    if (typeof summary === 'string') tour.summary = summary.trim();
    if (typeof isVisible === 'boolean') tour.isVisible = isVisible;

    const updatePrice = (grade: 'member' | 'partner' | 'admin', cents: unknown) => {
      if (typeof cents !== 'number' || Number.isNaN(cents) || cents < 0) return;
      const existing = store.tourPrices.find((p) => p.tourId === tour.id && p.grade === grade);
      if (existing) {
        existing.priceUsdCents = Math.round(cents);
      } else {
        store.tourPrices.push({
          tourId: tour.id,
          grade,
          priceUsdCents: Math.round(cents),
          priceBasis: 'per_group',
        });
      }
    };

    updatePrice('member', memberPriceUsdCents);
    updatePrice('partner', partnerPriceUsdCents);
    updatePrice('admin', costPriceUsdCents);

    if (Array.isArray(options)) {
      for (const patchOpt of options) {
        const targetOpt = tour.options.find((o) => o.id === patchOpt.id);
        if (targetOpt && typeof patchOpt.priceUsdCents === 'number' && patchOpt.priceUsdCents >= 0) {
          targetOpt.priceUsdCents = Math.round(patchOpt.priceUsdCents);
        }
        if (targetOpt && typeof patchOpt.description === 'string') {
          targetOpt.description = patchOpt.description;
        }
      }
    }

    const nextMember = store.tourPrices.find((p) => p.tourId === tour.id && p.grade === 'member')?.priceUsdCents;
    const nextPartner = store.tourPrices.find((p) => p.tourId === tour.id && p.grade === 'partner')?.priceUsdCents;

    await appendAuditLog(
      store,
      req.currentUser!,
      '상품 및 단가 수정',
      `${tour.code} (${tour.title})`,
      `일반:$${((prevMember || 0) / 100).toFixed(0)} / 파트너:$${((prevPartner || 0) / 100).toFixed(0)}`,
      `일반:$${((nextMember || 0) / 100).toFixed(0)} / 파트너:$${((nextPartner || 0) / 100).toFixed(0)}`
    );
    await saveStore(store);

    return res.json({ tour: buildTourClientView(tour, store, 'admin') });
  });

  app.get('/api/admin/bookings', requireAdmin, async (_req, res) => {
    const store = await getStore();
    return res.json({ bookings: store.bookings });
  });

  app.patch('/api/admin/bookings/:id', requireAdmin, async (req: AuthRequest, res) => {
    const store = await getStore();
    const booking = store.bookings.find((b) => b.id === req.params.id);
    if (!booking) return res.status(404).json({ error: '예약을 찾을 수 없습니다.' });

    const { status, finalUsdCents, exchangeRateKrw, adminMemo } = req.body ?? {};
    const validStatuses: BookingStatus[] = ['requested', 'confirmed', 'paid', 'completed', 'cancelled'];
    const before = `${booking.status} / 확정:$${booking.finalUsdCents ? (booking.finalUsdCents / 100).toFixed(0) : '미정'}`;

    if (status && validStatuses.includes(status)) {
      booking.status = status;
    }
    if (finalUsdCents === null || (typeof finalUsdCents === 'number' && finalUsdCents >= 0)) {
      booking.finalUsdCents = finalUsdCents === null ? null : Math.round(finalUsdCents);
    }
    if (typeof exchangeRateKrw === 'number' && exchangeRateKrw > 500) {
      booking.exchangeRateKrw = Math.round(exchangeRateKrw);
    }
    if (typeof adminMemo === 'string') {
      booking.adminMemo = adminMemo;
    }
    booking.updatedAt = new Date().toISOString();

    const after = `${booking.status} / 확정:$${booking.finalUsdCents ? (booking.finalUsdCents / 100).toFixed(0) : '미정'}`;
    await appendAuditLog(
      store,
      req.currentUser!,
      '예약 상태/확정금 변경',
      `${booking.bookingNumber} (${booking.clientName})`,
      before,
      after
    );
    await saveStore(store);

    return res.json({ booking });
  });

  app.post('/api/admin/notices', requireAdmin, async (req: AuthRequest, res) => {
    const { title, category, body, isPinned } = req.body ?? {};
    if (!title?.trim() || !body?.trim()) {
      return res.status(400).json({ error: '제목과 내용을 입력해 주세요.' });
    }
    const store = await getStore();
    const notice = {
      id: `ntc-${crypto.randomUUID().slice(0, 8)}`,
      title: String(title).trim(),
      category: category || '운영공지',
      body: String(body).trim(),
      isPinned: Boolean(isPinned),
      createdAt: new Date().toISOString(),
    };
    store.notices.unshift(notice);
    await appendAuditLog(store, req.currentUser!, '공지 등록', notice.title, '-', notice.category);
    await saveStore(store);
    return res.status(201).json({ notice });
  });

  app.patch('/api/admin/notices/:id', requireAdmin, async (req: AuthRequest, res) => {
    const store = await getStore();
    const notice = store.notices.find((n) => n.id === req.params.id);
    if (!notice) return res.status(404).json({ error: '공지를 찾을 수 없습니다.' });

    if (typeof req.body?.isPinned === 'boolean') notice.isPinned = req.body.isPinned;
    if (typeof req.body?.title === 'string' && req.body.title.trim()) notice.title = req.body.title.trim();
    if (typeof req.body?.body === 'string' && req.body.body.trim()) notice.body = req.body.body.trim();
    await saveStore(store);
    return res.json({ notice });
  });

  app.delete('/api/admin/notices/:id', requireAdmin, async (req: AuthRequest, res) => {
    const store = await getStore();
    const idx = store.notices.findIndex((n) => n.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: '공지를 찾을 수 없습니다.' });
    const [removed] = store.notices.splice(idx, 1);
    await appendAuditLog(store, req.currentUser!, '공지 삭제', removed.title, removed.category, '삭제됨');
    await saveStore(store);
    return res.json({ ok: true });
  });

  app.get('/api/admin/audit-logs', requireAdmin, async (_req, res) => {
    const store = await getStore();
    return res.json({ logs: store.auditLogs });
  });

}

export default {
  async fetch(request: Request & globalThis.Request, env: Env): Promise<globalThis.Response> {
    const url = new URL(request.url);
    // Static assets / SPA fallback are served by the ASSETS binding.
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request as unknown as globalThis.Request);
    }
    setDb(env.DB);
    // Expose secrets/vars (e.g. GOOGLE_MAPS_API_KEY) to code that reads process.env.
    const proc = (globalThis as any).process;
    if (proc?.env) {
      for (const [k, v] of Object.entries(env)) {
        if (typeof v === 'string') proc.env[k] = v;
      }
    }
    return app.handle(request as unknown as globalThis.Request);
  },
};
