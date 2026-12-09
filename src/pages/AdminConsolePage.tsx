import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  CalendarCheck,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  LayoutDashboard,
  Package,
  Plus,
  Sliders,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AuditLogRecord,
  BookingRecord,
  BookingStatus,
  InviteRecord,
  NoticeRecord,
  SafeUser,
  TourClientView,
  UserGrade,
} from '../server/types.ts';
import { QuotePdfModal } from '../components/QuotePdfModal.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  formatBookingStatusKo,
  formatDateKo,
  formatGradeKo,
  formatUsd,
} from '../lib/format.ts';

type AdminTab =
  | 'dashboard'
  | 'members'
  | 'invites'
  | 'tours'
  | 'options'
  | 'bookings'
  | 'notices';

interface DashboardData {
  stats: {
    pendingMembersCount: number;
    totalMembersCount: number;
    requestedBookings: number;
    confirmedBookings: number;
    paidBookings: number;
  };
  pendingMembers: SafeUser[];
  upcomingDepartures: BookingRecord[];
  recentLogs: AuditLogRecord[];
}

export const AdminConsolePage: React.FC<{
  onDataMutated: () => void;
}> = ({ onDataMutated }) => {
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [members, setMembers] = useState<SafeUser[]>([]);
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [tours, setTours] = useState<TourClientView[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [notices, setNotices] = useState<NoticeRecord[]>([]);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Forms
  const [inviteForm, setInviteForm] = useState({
    code: '',
    defaultGrade: 'member' as 'member' | 'partner',
    maxUses: 10,
    expiresAt: '2027-12-31',
    memo: '',
  });
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [editingBooking, setEditingBooking] = useState<BookingRecord | null>(null);
  const [bookingPatch, setBookingPatch] = useState<{
    status: BookingStatus;
    finalUsdDollars: string;
    exchangeRateKrw: string;
    adminMemo: string;
  }>({ status: 'confirmed', finalUsdDollars: '', exchangeRateKrw: '1412', adminMemo: '' });

  const [quoteBooking, setQuoteBooking] = useState<BookingRecord | null>(null);

  const [noticeForm, setNoticeForm] = useState({
    title: '',
    category: '운영공지' as NoticeRecord['category'],
    body: '',
    isPinned: false,
  });

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  };

  const loadAll = async () => {
    const [d, m, i, t, b, n, l] = await Promise.all([
      apiRequest<DashboardData>('/api/admin/dashboard'),
      apiRequest<{ members: SafeUser[] }>('/api/admin/members'),
      apiRequest<{ invites: InviteRecord[] }>('/api/admin/invites'),
      apiRequest<{ tours: TourClientView[] }>('/api/admin/tours'),
      apiRequest<{ bookings: BookingRecord[] }>('/api/admin/bookings'),
      apiRequest<{ notices: NoticeRecord[] }>('/api/notices'),
      apiRequest<{ logs: AuditLogRecord[] }>('/api/admin/audit-logs'),
    ]);
    setDashboard(d);
    setMembers(m.members);
    setInvites(i.invites);
    setTours(t.tours);
    setBookings(b.bookings);
    setNotices(n.notices);
    setLogs(l.logs);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const handleMemberGrade = async (id: string, grade: UserGrade, memo?: string) => {
    await apiRequest(`/api/admin/members/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ grade, memo }),
    });
    await loadAll();
    onDataMutated();
    notify('회원 등급이 변경되었습니다.');
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/admin/invites', {
      method: 'POST',
      body: JSON.stringify(inviteForm),
    });
    setInviteForm({
      code: '',
      defaultGrade: 'member',
      maxUses: 10,
      expiresAt: '2027-12-31',
      memo: '',
    });
    await loadAll();
    notify('새 초대코드가 발급되었습니다.');
  };

  const handleToggleInvite = async (inv: InviteRecord) => {
    await apiRequest(`/api/admin/invites/${inv.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !inv.isActive }),
    });
    await loadAll();
    notify('초대코드 상태가 업데이트되었습니다.');
  };

  const handleSaveTourPrice = async (
    tourId: string,
    payload: {
      isVisible?: boolean;
      memberPriceUsdCents?: number;
      partnerPriceUsdCents?: number;
      costPriceUsdCents?: number;
      options?: { id: string; priceUsdCents: number }[];
    }
  ) => {
    await apiRequest(`/api/admin/tours/${tourId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await loadAll();
    onDataMutated();
    notify('상품 가격/설정이 저장되었습니다.');
  };

  const openBookingEditor = (bk: BookingRecord) => {
    setEditingBooking(bk);
    setBookingPatch({
      status: bk.status,
      finalUsdDollars: String(((bk.finalUsdCents ?? bk.estimateUsdCents) / 100).toFixed(0)),
      exchangeRateKrw: String(bk.exchangeRateKrw || 1412),
      adminMemo: bk.adminMemo || '',
    });
  };

  const handleSaveBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBooking) return;
    const dollars = Number(bookingPatch.finalUsdDollars);
    await apiRequest(`/api/admin/bookings/${editingBooking.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: bookingPatch.status,
        finalUsdCents: Number.isFinite(dollars) && dollars > 0 ? Math.round(dollars * 100) : null,
        exchangeRateKrw: Number(bookingPatch.exchangeRateKrw) || 1412,
        adminMemo: bookingPatch.adminMemo,
      }),
    });
    setEditingBooking(null);
    await loadAll();
    onDataMutated();
    notify('예약 상태 및 확정 금액이 업데이트되었습니다.');
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/admin/notices', {
      method: 'POST',
      body: JSON.stringify(noticeForm),
    });
    setNoticeForm({ title: '', category: '운영공지', body: '', isPinned: false });
    await loadAll();
    onDataMutated();
    notify('공지사항이 등록되었습니다.');
  };

  const handleDeleteNotice = async (id: string) => {
    await apiRequest(`/api/admin/notices/${id}`, { method: 'DELETE' });
    await loadAll();
    onDataMutated();
    notify('공지사항이 삭제되었습니다.');
  };

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: '대시보드', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'members', label: '회원 관리', icon: <Users className="w-4 h-4" /> },
    { id: 'invites', label: '초대코드', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'tours', label: '상품 관리', icon: <Package className="w-4 h-4" /> },
    { id: 'options', label: '옵션·추가요금', icon: <Sliders className="w-4 h-4" /> },
    { id: 'bookings', label: '예약 관리', icon: <CalendarCheck className="w-4 h-4" /> },
    { id: 'notices', label: '공지 · 활동로그', icon: <Bell className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {feedback && (
        <div className="mb-4 rounded-xl border border-[#2F7A4F]/40 bg-[#2F7A4F]/10 px-4 py-3 text-xs font-semibold text-[#0F3D2E] flex items-center gap-2">
          <Check className="w-4 h-4 text-[#2F7A4F]" />
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Deep Green Admin Sidebar */}
        <aside className="lg:col-span-3 rounded-xl bg-[#0F3D2E] text-[#F7F5EF] p-3 lg:p-4">
          <div className="px-2 pb-3 mb-2 border-b border-white/15 hidden lg:block">
            <div className="font-serif-accent text-[11px] tracking-widest text-[#C9A55C] uppercase">
              Operations Console
            </div>
            <div className="text-sm font-bold mt-0.5">인트라 그룹 관리자</div>
          </div>
          <div className="flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[42px] px-3 rounded-lg flex items-center gap-2.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  tab === item.id
                    ? 'bg-[#C9A55C] text-[#0F3D2E]'
                    : 'text-[#F7F5EF]/80 hover:bg-white/10'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* White Admin Workspace */}
        <div className="lg:col-span-9 space-y-6">
          {/* 1. DASHBOARD */}
          {tab === 'dashboard' && dashboard && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-white border border-[#E4DFD3] p-4">
                  <div className="text-xs text-[#5C645E]">승인 대기 회원</div>
                  <div className="text-2xl font-bold font-mono text-[#8C6D2B] tabular-nums mt-1">
                    {dashboard.stats.pendingMembersCount}명
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#E4DFD3] p-4">
                  <div className="text-xs text-[#5C645E]">신규 예약 신청</div>
                  <div className="text-2xl font-bold font-mono text-[#0F3D2E] tabular-nums mt-1">
                    {dashboard.stats.requestedBookings}건
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#E4DFD3] p-4">
                  <div className="text-xs text-[#5C645E]">확정 · 입금 대기</div>
                  <div className="text-2xl font-bold font-mono text-[#2F7A4F] tabular-nums mt-1">
                    {dashboard.stats.confirmedBookings}건
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#E4DFD3] p-4">
                  <div className="text-xs text-[#5C645E]">입금 / 출발 완료</div>
                  <div className="text-2xl font-bold font-mono text-[#0F3D2E] tabular-nums mt-1">
                    {dashboard.stats.paidBookings}건
                  </div>
                </div>
              </div>

              {/* Pending approvals quick panel */}
              <div className="rounded-xl bg-white border border-[#E4DFD3] p-5 space-y-3">
                <h2 className="text-base font-bold text-[#0F3D2E]">
                  승인 대기 가입 신청 ({dashboard.pendingMembers.length}건)
                </h2>
                {dashboard.pendingMembers.length === 0 ? (
                  <p className="text-xs text-[#5C645E]">현재 승인 대기 중인 신청자가 없습니다.</p>
                ) : (
                  <div className="divide-y divide-[#E4DFD3]">
                    {dashboard.pendingMembers.map((pm) => (
                      <div
                        key={pm.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="text-xs space-y-0.5">
                          <div className="font-bold text-sm text-[#1F2421]">
                            {pm.name} <span className="font-normal text-[#5C645E]">({pm.company})</span>
                          </div>
                          <div className="text-[#5C645E] font-mono">
                            {pm.email} · {pm.phone}
                          </div>
                          <div className="text-[#8C6D2B]">{pm.memo}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMemberGrade(pm.id, 'member')}
                            className="min-h-[38px] px-3 rounded-lg bg-[#0F3D2E] text-white text-xs font-semibold hover:bg-[#0A2B20]"
                          >
                            일반회원 승인
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMemberGrade(pm.id, 'partner')}
                            className="min-h-[38px] px-3 rounded-lg border border-[#C9A55C] text-[#8C6D2B] text-xs font-semibold hover:bg-[#C9A55C]/15"
                          >
                            파트너 승인
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Upcoming Departures */}
              <div className="rounded-xl bg-white border border-[#E4DFD3] p-4 sm:p-5 space-y-3">
                <h2 className="text-base font-bold text-[#0F3D2E]">다가오는 출발 일정</h2>
                {/* Mobile cards */}
                <div className="md:hidden divide-y divide-[#E4DFD3]">
                  {dashboard.upcomingDepartures.map((bk) => (
                    <div key={bk.id} className="py-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#0F3D2E]">{bk.startDate}</span>
                        <span className="font-mono font-bold text-[#8C6D2B] tabular-nums">
                          {formatUsd(bk.finalUsdCents ?? bk.estimateUsdCents)}
                        </span>
                      </div>
                      <div className="font-semibold text-sm text-[#1F2421]">
                        {bk.clientName} ({bk.people}인)
                      </div>
                      <div className="text-[#5C645E]">
                        {bk.bookingNumber} · {formatBookingStatusKo(bk.status).label}
                      </div>
                    </div>
                  ))}
                </div>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E4DFD3] text-[#5C645E]">
                        <th className="py-2 pr-3">출발일</th>
                        <th className="py-2 pr-3">예약번호</th>
                        <th className="py-2 pr-3">고객명</th>
                        <th className="py-2 pr-3">인원</th>
                        <th className="py-2 pr-3">상태</th>
                        <th className="py-2 text-right">금액</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4DFD3]">
                      {dashboard.upcomingDepartures.map((bk) => (
                        <tr key={bk.id}>
                          <td className="py-2.5 pr-3 font-mono">{bk.startDate}</td>
                          <td className="py-2.5 pr-3 font-mono text-[#8C6D2B]">{bk.bookingNumber}</td>
                          <td className="py-2.5 pr-3 font-semibold">{bk.clientName}</td>
                          <td className="py-2.5 pr-3">{bk.people}인</td>
                          <td className="py-2.5 pr-3">{formatBookingStatusKo(bk.status).label}</td>
                          <td className="py-2.5 text-right font-mono font-bold tabular-nums">
                            {formatUsd(bk.finalUsdCents ?? bk.estimateUsdCents)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 2. MEMBERS */}
          {tab === 'members' && (
            <div className="rounded-xl bg-white border border-[#E4DFD3] p-4 sm:p-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F3D2E]">회원 등급 및 승인 관리</h2>
                <p className="text-xs text-[#5C645E] mt-0.5">
                  회원은 삭제하지 않고 정지(blocked) 등급으로 전환하여 예약 이력을 보존합니다.
                </p>
              </div>
              {/* Mobile cards */}
              <div className="md:hidden divide-y divide-[#E4DFD3]">
                {members.map((m) => (
                  <div key={m.id} className="py-3.5 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-bold text-sm text-[#1F2421]">{m.name}</div>
                        <div className="text-[#5C645E]">{m.company || '개인'}</div>
                      </div>
                      <span className="font-semibold text-[#0F3D2E] shrink-0">
                        {formatGradeKo(m.grade)}
                      </span>
                    </div>
                    <div className="font-mono text-[#5C645E]">
                      {m.email} · {m.phone}
                    </div>
                    <select
                      value={m.grade}
                      onChange={(e) =>
                        handleMemberGrade(m.id, e.target.value as UserGrade)
                      }
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#E4DFD3] bg-white text-xs font-semibold"
                    >
                      <option value="pending">등급: 승인 대기</option>
                      <option value="member">등급: 일반 회원</option>
                      <option value="partner">등급: 파트너</option>
                      <option value="admin">등급: 관리자</option>
                      <option value="blocked">등급: 이용 정지</option>
                    </select>
                  </div>
                ))}
              </div>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4DFD3] text-[#5C645E]">
                      <th className="py-2.5 pr-3">이름 / 소속</th>
                      <th className="py-2.5 pr-3">연락처 / 이메일</th>
                      <th className="py-2.5 pr-3">현재 등급</th>
                      <th className="py-2.5 text-right">등급 변경</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4DFD3]">
                    {members.map((m) => (
                      <tr key={m.id}>
                        <td className="py-3 pr-3">
                          <div className="font-bold text-sm text-[#1F2421]">{m.name}</div>
                          <div className="text-[#5C645E]">{m.company || '개인'}</div>
                        </td>
                        <td className="py-3 pr-3 font-mono text-[#5C645E]">
                          <div>{m.email}</div>
                          <div>{m.phone}</div>
                        </td>
                        <td className="py-3 pr-3 font-semibold text-[#0F3D2E]">
                          {formatGradeKo(m.grade)}
                        </td>
                        <td className="py-3 text-right">
                          <select
                            value={m.grade}
                            onChange={(e) =>
                              handleMemberGrade(m.id, e.target.value as UserGrade)
                            }
                            className="min-h-[38px] px-2.5 rounded-lg border border-[#E4DFD3] bg-white text-xs font-semibold"
                          >
                            <option value="pending">승인 대기</option>
                            <option value="member">일반 회원</option>
                            <option value="partner">파트너</option>
                            <option value="admin">관리자</option>
                            <option value="blocked">이용 정지</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. INVITES */}
          {tab === 'invites' && (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateInvite}
                className="rounded-xl bg-white border border-[#E4DFD3] p-5 sm:p-6 space-y-4"
              >
                <h2 className="text-lg font-bold text-[#0F3D2E]">새 초대코드 발급</h2>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    placeholder="코드 (미입력시 자동생성)"
                    value={inviteForm.code}
                    onChange={(e) =>
                      setInviteForm({ ...inviteForm, code: e.target.value.toUpperCase() })
                    }
                    className="min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] text-xs font-mono uppercase"
                  />
                  <select
                    value={inviteForm.defaultGrade}
                    onChange={(e) =>
                      setInviteForm({
                        ...inviteForm,
                        defaultGrade: e.target.value as 'member' | 'partner',
                      })
                    }
                    className="min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] text-xs bg-white"
                  >
                    <option value="member">기본 등급: 일반 회원</option>
                    <option value="partner">기본 등급: 파트너</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={inviteForm.maxUses}
                    onChange={(e) =>
                      setInviteForm({ ...inviteForm, maxUses: Number(e.target.value) || 1 })
                    }
                    placeholder="최대 사용 횟수"
                    className="min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] text-xs font-mono"
                  />
                  <input
                    type="date"
                    value={inviteForm.expiresAt}
                    onChange={(e) => setInviteForm({ ...inviteForm, expiresAt: e.target.value })}
                    className="min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] text-xs font-mono"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    placeholder="발급 메모 (예: 부산 골프 동호회 전용)"
                    value={inviteForm.memo}
                    onChange={(e) => setInviteForm({ ...inviteForm, memo: e.target.value })}
                    className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] text-xs"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-xl bg-[#0F3D2E] text-white text-xs font-semibold hover:bg-[#0A2B20] inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4 text-[#C9A55C]" />
                    초대코드 발급
                  </button>
                </div>
              </form>

              <div className="rounded-xl bg-white border border-[#E4DFD3] p-5 sm:p-6 space-y-3">
                <h3 className="text-base font-bold text-[#0F3D2E]">발급된 초대코드 목록</h3>
                <div className="divide-y divide-[#E4DFD3]">
                  {invites.map((inv) => (
                    <div
                      key={inv.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[#0F3D2E]">
                            {inv.code}
                          </span>
                          <span className="text-[#8C6D2B] font-semibold">
                            · {inv.defaultGrade === 'partner' ? '파트너' : '일반회원'}
                          </span>
                          <span className="text-[#5C645E] font-mono tabular-nums">
                            · {inv.usedCount}/{inv.maxUses}회 사용
                          </span>
                        </div>
                        <div className="text-[#5C645E]">
                          만료일: {inv.expiresAt} {inv.memo && `· ${inv.memo}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(inv.code).catch(() => {});
                            setCopiedCode(inv.code);
                            setTimeout(() => setCopiedCode(null), 1500);
                          }}
                          className="min-h-[36px] px-3 rounded-lg border border-[#E4DFD3] text-xs font-semibold inline-flex items-center gap-1"
                        >
                          {copiedCode === inv.code ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#2F7A4F]" /> 복사됨
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" /> 코드 복사
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleInvite(inv)}
                          className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold ${
                            inv.isActive
                              ? 'border-[#2F7A4F]/40 text-[#2F7A4F]'
                              : 'border-[#B4463C]/40 text-[#B4463C]'
                          }`}
                        >
                          {inv.isActive ? '활성 (중지하기)' : '비활성 (재개)'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. TOURS & GRADE PRICING */}
          {tab === 'tours' && (
            <div className="space-y-4">
              {tours.map((t) => (
                <TourPriceEditorCard
                  key={t.id}
                  tour={t}
                  onSave={(payload) => handleSaveTourPrice(t.id, payload)}
                />
              ))}
            </div>
          )}

          {/* 5. OPTIONS & SURCHARGES */}
          {tab === 'options' && (
            <div className="space-y-4">
              {tours.map((t) => (
                <TourOptionsEditorCard
                  key={t.id}
                  tour={t}
                  onSave={(options) => handleSaveTourPrice(t.id, { options })}
                />
              ))}
            </div>
          )}

          {/* 6. BOOKINGS MANAGEMENT */}
          {tab === 'bookings' && (
            <div className="rounded-xl bg-white border border-[#E4DFD3] p-5 sm:p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#0F3D2E]">예약 관리 및 확정 견적 발행</h2>
              <div className="space-y-3">
                {bookings.map((bk) => {
                  const st = formatBookingStatusKo(bk.status);
                  return (
                    <div
                      key={bk.id}
                      className="rounded-xl border border-[#E4DFD3] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#8C6D2B]">
                            {bk.bookingNumber}
                          </span>
                          <span className={`px-2 py-0.5 rounded border font-semibold ${st.colorClass}`}>
                            {st.label}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-[#0F3D2E]">
                          {bk.clientName} · {bk.tourTitle} ({bk.people}인)
                        </div>
                        <div className="text-[#5C645E]">
                          출발: <span className="font-mono">{bk.startDate}</span> · 신청자: {bk.userName} ({bk.userCompany}) ·{' '}
                          예상 {formatUsd(bk.estimateUsdCents)} / 확정{' '}
                          <strong className="text-[#0F3D2E] font-mono">
                            {bk.finalUsdCents ? formatUsd(bk.finalUsdCents) : '미입력'}
                          </strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openBookingEditor(bk)}
                          className="min-h-[40px] px-3.5 rounded-lg bg-[#0F3D2E] text-white font-semibold hover:bg-[#0A2B20]"
                        >
                          상태 · 금액 확정
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuoteBooking(bk)}
                          className="min-h-[40px] px-3.5 rounded-lg border border-[#E4DFD3] font-semibold text-[#1F2421] inline-flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#8C6D2B]" />
                          견적서 PDF
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 7. NOTICES & AUDIT LOGS */}
          {tab === 'notices' && (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateNotice}
                className="rounded-xl bg-white border border-[#E4DFD3] p-5 sm:p-6 space-y-4"
              >
                <h2 className="text-lg font-bold text-[#0F3D2E]">공지사항 작성</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={noticeForm.title}
                    onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                    placeholder="공지 제목"
                    className="sm:col-span-2 min-h-[44px] px-3.5 rounded-xl border border-[#E4DFD3] text-sm"
                  />
                  <select
                    value={noticeForm.category}
                    onChange={(e) =>
                      setNoticeForm({
                        ...noticeForm,
                        category: e.target.value as NoticeRecord['category'],
                      })
                    }
                    className="min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] bg-white text-xs font-semibold"
                  >
                    <option value="운영공지">운영공지</option>
                    <option value="환율안내">환율안내</option>
                    <option value="성수기">성수기</option>
                    <option value="골프장">골프장</option>
                  </select>
                </div>
                <textarea
                  rows={3}
                  required
                  value={noticeForm.body}
                  onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })}
                  placeholder="공지 본문 내용을 입력하세요"
                  className="w-full p-3.5 rounded-xl border border-[#E4DFD3] text-sm"
                />
                <div className="flex items-center justify-between gap-4">
                  <label className="flex items-center gap-2 text-xs font-medium text-[#5C645E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noticeForm.isPinned}
                      onChange={(e) =>
                        setNoticeForm({ ...noticeForm, isPinned: e.target.checked })
                      }
                      className="w-4 h-4 accent-[#0F3D2E]"
                    />
                    상단 고정 공지로 등록
                  </label>
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-xl bg-[#0F3D2E] text-white text-xs font-semibold hover:bg-[#0A2B20]"
                  >
                    공지 등록
                  </button>
                </div>
              </form>

              <div className="rounded-xl bg-white border border-[#E4DFD3] p-5 sm:p-6 space-y-3">
                <h3 className="text-base font-bold text-[#0F3D2E]">등록된 공지 목록</h3>
                <div className="divide-y divide-[#E4DFD3]">
                  {notices.map((n) => (
                    <div key={n.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-[#1F2421] truncate">{n.title}</div>
                        <div className="text-[#5C645E]">
                          {n.category} · {formatDateKo(n.createdAt)} {n.isPinned ? '· 고정됨' : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteNotice(n.id)}
                        className="min-h-[36px] px-3 rounded-lg border border-[#B4463C]/30 text-[#B4463C] hover:bg-[#B4463C]/10 inline-flex items-center gap-1 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> 삭제
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-white border border-[#E4DFD3] p-4 sm:p-6 space-y-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#2F7A4F]" />
                  <h3 className="text-base font-bold text-[#0F3D2E]">관리자 활동 로그</h3>
                </div>
                {/* Mobile stacked logs */}
                <div className="md:hidden divide-y divide-[#E4DFD3]">
                  {logs.slice(0, 15).map((log) => (
                    <div key={log.id} className="py-2.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F3D2E]">{log.action}</span>
                        <span className="font-mono text-[#5C645E]">{formatDateKo(log.createdAt)}</span>
                      </div>
                      <div className="text-[#1F2421]">
                        {log.target} · <span className="text-[#5C645E]">{log.adminName}</span>
                      </div>
                      <div className="text-[#5C645E]">
                        {log.before} → <span className="text-[#1F2421] font-medium">{log.after}</span>
                      </div>
                    </div>
                  ))}
                </div>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E4DFD3] text-[#5C645E]">
                        <th className="py-2 pr-3">일시</th>
                        <th className="py-2 pr-3">담당자</th>
                        <th className="py-2 pr-3">작업</th>
                        <th className="py-2 pr-3">대상</th>
                        <th className="py-2">변경 내용</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4DFD3]">
                      {logs.slice(0, 15).map((log) => (
                        <tr key={log.id}>
                          <td className="py-2 pr-3 font-mono text-[#5C645E] whitespace-nowrap">
                            {formatDateKo(log.createdAt)}
                          </td>
                          <td className="py-2 pr-3 font-semibold">{log.adminName}</td>
                          <td className="py-2 pr-3 text-[#0F3D2E] font-medium">{log.action}</td>
                          <td className="py-2 pr-3">{log.target}</td>
                          <td className="py-2 text-[#5C645E]">
                            {log.before} → <span className="text-[#1F2421] font-medium">{log.after}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Booking Edit Modal */}
      {editingBooking && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingBooking(null)}
        >
          <form
            onSubmit={handleSaveBooking}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl bg-white border border-[#E4DFD3] p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#0F3D2E]">
              예약 확정 및 상태 변경 ({editingBooking.bookingNumber})
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">예약 상태</label>
                <select
                  value={bookingPatch.status}
                  onChange={(e) =>
                    setBookingPatch({ ...bookingPatch, status: e.target.value as BookingStatus })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] bg-white text-sm"
                >
                  <option value="requested">예약 신청</option>
                  <option value="confirmed">예약 확정 · 입금 대기</option>
                  <option value="paid">입금 완료</option>
                  <option value="completed">출발 완료</option>
                  <option value="cancelled">취소됨</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">최종 확정 금액 (USD)</label>
                  <input
                    type="number"
                    value={bookingPatch.finalUsdDollars}
                    onChange={(e) =>
                      setBookingPatch({ ...bookingPatch, finalUsdDollars: e.target.value })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">적용 송금환율 (KRW)</label>
                  <input
                    type="number"
                    value={bookingPatch.exchangeRateKrw}
                    onChange={(e) =>
                      setBookingPatch({ ...bookingPatch, exchangeRateKrw: e.target.value })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] font-mono text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">회원 전달 메모 (견적서 표시)</label>
                <textarea
                  rows={3}
                  value={bookingPatch.adminMemo}
                  onChange={(e) =>
                    setBookingPatch({ ...bookingPatch, adminMemo: e.target.value })
                  }
                  className="w-full p-3 rounded-xl border border-[#E4DFD3] text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingBooking(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[#E4DFD3] text-xs font-semibold"
              >
                취소
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-[#0F3D2E] text-white text-xs font-semibold hover:bg-[#0A2B20]"
              >
                확정 저장
              </button>
            </div>
          </form>
        </div>
      )}

      <QuotePdfModal booking={quoteBooking} onClose={() => setQuoteBooking(null)} />
    </div>
  );
};

const TourPriceEditorCard: React.FC<{
  tour: TourClientView;
  onSave: (payload: {
    isVisible: boolean;
    memberPriceUsdCents: number;
    partnerPriceUsdCents: number;
    costPriceUsdCents: number;
  }) => void;
}> = ({ tour, onSave }) => {
  const [visible, setVisible] = useState(tour.isVisible);
  const [memberUsd, setMemberUsd] = useState(
    String(Math.round((tour.pricing.retailPriceUsdCents ?? tour.pricing.displayPriceUsdCents) / 100))
  );
  const [partnerUsd, setPartnerUsd] = useState(
    String(Math.round((tour.pricing.partnerPriceUsdCents ?? tour.pricing.displayPriceUsdCents) / 100))
  );
  const [costUsd, setCostUsd] = useState(
    String(Math.round((tour.pricing.costPriceUsdCents ?? tour.pricing.displayPriceUsdCents) / 100))
  );

  return (
    <div className="rounded-xl bg-white border border-[#E4DFD3] p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E4DFD3]">
        <div>
          <span className="font-mono text-xs text-[#8C6D2B] font-semibold">{tour.code}</span>
          <h3 className="text-base font-bold text-[#0F3D2E]">{tour.title}</h3>
        </div>
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 ${
            visible
              ? 'border-[#2F7A4F]/40 text-[#2F7A4F]'
              : 'border-[#B4463C]/40 text-[#B4463C]'
          }`}
        >
          {visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          {visible ? '회원 라운지 노출 중' : '숨김 상태'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <label className="block font-semibold text-[#1F2421] mb-1">일반회원 판매가 ($)</label>
          <input
            type="number"
            value={memberUsd}
            onChange={(e) => setMemberUsd(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] font-mono text-sm"
          />
        </div>
        <div>
          <label className="block font-semibold text-[#8C6D2B] mb-1">파트너 B2B가 ($)</label>
          <input
            type="number"
            value={partnerUsd}
            onChange={(e) => setPartnerUsd(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] font-mono text-sm"
          />
        </div>
        <div>
          <label className="block font-semibold text-[#5C645E] mb-1">내부 원가 ($ · 관리자만 열람)</label>
          <input
            type="number"
            value={costUsd}
            onChange={(e) => setCostUsd(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] font-mono text-sm"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() =>
            onSave({
              isVisible: visible,
              memberPriceUsdCents: Math.round((Number(memberUsd) || 0) * 100),
              partnerPriceUsdCents: Math.round((Number(partnerUsd) || 0) * 100),
              costPriceUsdCents: Math.round((Number(costUsd) || 0) * 100),
            })
          }
          className="min-h-[42px] px-5 rounded-xl bg-[#0F3D2E] text-white text-xs font-semibold hover:bg-[#0A2B20]"
        >
          상품 가격·노출 저장
        </button>
      </div>
    </div>
  );
};

const TourOptionsEditorCard: React.FC<{
  tour: TourClientView;
  onSave: (options: { id: string; priceUsdCents: number }[]) => void;
}> = ({ tour, onSave }) => {
  const [prices, setPrices] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const opt of tour.options) {
      map[opt.id] = String(Math.round(opt.priceUsdCents / 100));
    }
    return map;
  });

  return (
    <div className="rounded-xl bg-white border border-[#E4DFD3] p-5 sm:p-6 space-y-4">
      <h3 className="text-base font-bold text-[#0F3D2E]">
        {tour.code} · {tour.title} 추가 옵션 단가
      </h3>
      <div className="divide-y divide-[#E4DFD3]">
        {tour.options.map((opt) => (
          <div
            key={opt.id}
            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <div className="text-sm font-semibold text-[#1F2421]">{opt.name}</div>
              <div className="text-xs text-[#5C645E]">
                {opt.unitLabel} · {opt.description}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs text-[#5C645E]">USD $</span>
              <input
                type="number"
                value={prices[opt.id] ?? '0'}
                onChange={(e) => setPrices({ ...prices, [opt.id]: e.target.value })}
                className="w-24 min-h-[40px] px-3 rounded-lg border border-[#E4DFD3] font-mono text-sm text-right"
              />
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() =>
            onSave(
              tour.options.map((opt) => ({
                id: opt.id,
                priceUsdCents: Math.round((Number(prices[opt.id]) || 0) * 100),
              }))
            )
          }
          className="min-h-[42px] px-5 rounded-xl bg-[#0F3D2E] text-white text-xs font-semibold hover:bg-[#0A2B20]"
        >
          옵션 단가 일괄 저장
        </button>
      </div>
    </div>
  );
};
