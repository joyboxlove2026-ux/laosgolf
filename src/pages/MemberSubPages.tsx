import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  FileText,
  Landmark,
  Pin,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { BookingRecord, BookingStatus, NoticeRecord, SafeUser } from '../server/types.ts';
import { QuotePdfModal } from '../components/QuotePdfModal.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  formatBookingStatusKo,
  formatDateKo,
  formatGradeKo,
  formatKrwApprox,
  formatUsd,
} from '../lib/format.ts';

/* ---------------- MY BOOKINGS PAGE ---------------- */
export const MyBookingsPage: React.FC<{
  bookings: BookingRecord[];
  onRefresh: () => void;
}> = ({ bookings, onRefresh }) => {
  const [filter, setFilter] = useState<'all' | BookingStatus>('all');
  const [quoteTarget, setQuoteTarget] = useState<BookingRecord | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const filtered =
    filter === 'all' ? bookings : bookings.filter((b) => b.status === filter);

  const handleCancel = async (id: string) => {
    setCancellingId(id);
    try {
      await apiRequest(`/api/bookings/${id}/cancel`, { method: 'PATCH' });
      onRefresh();
    } catch {
      // handled silently
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="font-serif-accent text-xs tracking-widest text-[#8C6D2B] uppercase">
            My Reservations
          </div>
          <h1 className="text-2xl font-bold text-[#0F3D2E] mt-0.5">내 예약 및 견적서</h1>
        </div>

        {/* Interactive filter controls */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-[#E4DFD3] overflow-x-auto">
          {[
            { id: 'all' as const, label: '전체' },
            { id: 'requested' as const, label: '예약 신청' },
            { id: 'confirmed' as const, label: '확정·입금대기' },
            { id: 'paid' as const, label: '입금 완료' },
            { id: 'cancelled' as const, label: '취소' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-[#0F3D2E] text-white'
                  : 'text-[#5C645E] hover:text-[#0F3D2E]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl bg-white border border-[#E4DFD3] p-10 text-center space-y-2">
          <div className="text-base font-semibold text-[#0F3D2E]">
            해당 조건의 예약 내역이 없습니다
          </div>
          <p className="text-xs text-[#5C645E]">
            패키지 라운지에서 원하는 일정을 선택해 예약을 신청해 보세요.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((bk) => {
            const st = formatBookingStatusKo(bk.status);
            const activeUsd = bk.finalUsdCents ?? bk.estimateUsdCents;
            return (
              <div
                key={bk.id}
                className="rounded-xl bg-white border border-[#E4DFD3] p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E4DFD3]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C645E]">
                      <span className="font-mono font-semibold text-[#8C6D2B]">
                        {bk.bookingNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{bk.tourCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>접수일 {formatDateKo(bk.createdAt)}</span>
                    </div>
                    <h2 className="text-lg font-bold text-[#0F3D2E]">{bk.tourTitle}</h2>
                    <div className="text-xs text-[#5C645E]">
                      고객명: <strong className="text-[#1F2421]">{bk.clientName}</strong> · 출발일:{' '}
                      <strong className="text-[#1F2421] font-mono">{formatDateKo(bk.startDate)}</strong> ·{' '}
                      {bk.people}인 · {bk.hotelGrade === '4.5star' ? '4.5성' : '4성'}
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end gap-1">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold ${st.colorClass}`}
                    >
                      {st.label}
                    </span>
                    <div className="text-xl font-bold font-mono text-[#0F3D2E] tabular-nums mt-1">
                      {formatUsd(activeUsd)}
                    </div>
                    <div className="text-[11px] text-[#5C645E] tabular-nums">
                      {bk.finalUsdCents ? '최종 확정가' : '예상 금액'} · 약{' '}
                      {formatKrwApprox(activeUsd, bk.exchangeRateKrw)}
                    </div>
                  </div>
                </div>

                {/* Wire Transfer Info for Confirmed Bookings */}
                {bk.status === 'confirmed' && (
                  <div className="rounded-xl border border-[#2F7A4F]/30 bg-[#2F7A4F]/6 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <Landmark className="w-4 h-4 text-[#2F7A4F] shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="font-bold text-[#0F3D2E]">
                          예약이 확정되었습니다 · 계좌 송금 안내
                        </div>
                        <div className="text-[#5C645E]">
                          신한은행 140-012-984512 (주)인트라그룹 · 송금일 네이버 송금환율({bk.exchangeRateKrw.toLocaleString()}원) 기준 입금
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {bk.adminMemo && (
                  <div className="text-xs text-[#1F2421] bg-[#F7F5EF] rounded-lg px-3.5 py-2.5">
                    <span className="font-semibold text-[#0F3D2E]">담당자 안내: </span>
                    {bk.adminMemo}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-xs text-[#5C645E]">
                    3라운드 코스: {bk.thirdRoundCourse}
                  </div>
                  <div className="flex items-center gap-2">
                    {bk.status === 'requested' && (
                      <button
                        type="button"
                        disabled={cancellingId === bk.id}
                        onClick={() => handleCancel(bk.id)}
                        className="min-h-[40px] px-3.5 rounded-lg border border-[#B4463C]/40 text-xs font-semibold text-[#B4463C] hover:bg-[#B4463C]/10 inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        신청 취소
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setQuoteTarget(bk)}
                      className="min-h-[40px] px-4 rounded-lg bg-[#0F3D2E] text-white text-xs font-semibold hover:bg-[#0A2B20] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#C9A55C]" />
                      {bk.finalUsdCents ? '확정 견적서 PDF' : '예상 견적서 PDF'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <QuotePdfModal booking={quoteTarget} onClose={() => setQuoteTarget(null)} />
    </div>
  );
};

/* ---------------- PROFILE PAGE ---------------- */
export const ProfilePage: React.FC<{
  user: SafeUser;
  onUserUpdated: (user: SafeUser) => void;
}> = ({ user, onUserUpdated }) => {
  const [phone, setPhone] = useState(user.phone);
  const [kakaoId, setKakaoId] = useState(user.kakaoId);
  const [company, setCompany] = useState(user.company);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    setSaving(true);
    try {
      const res = await apiRequest<{ user: SafeUser }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          phone,
          kakaoId,
          company,
          currentPassword: newPassword ? currentPassword : undefined,
          newPassword: newPassword || undefined,
        }),
      });
      onUserUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setMsg('회원 정보가 안전하게 저장되었습니다.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : '저장 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <div>
        <div className="font-serif-accent text-xs tracking-widest text-[#8C6D2B] uppercase">
          Member Profile
        </div>
        <h1 className="text-2xl font-bold text-[#0F3D2E] mt-0.5">내 정보 및 비밀번호</h1>
      </div>

      <div className="rounded-xl bg-white border border-[#E4DFD3] p-6 space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-[#E4DFD3]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-[#0F3D2E] text-[#C9A55C] flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold text-[#0F3D2E]">{user.name}</div>
              <div className="text-xs font-mono text-[#5C645E]">{user.email}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-[#5C645E]">회원 등급</div>
            <div className="text-sm font-bold text-[#8C6D2B]">{formatGradeKo(user.grade)}</div>
          </div>
        </div>

        {msg && (
          <div className="rounded-xl border border-[#2F7A4F]/35 bg-[#2F7A4F]/10 p-3 text-xs text-[#0F3D2E] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#2F7A4F]" />
            {msg}
          </div>
        )}
        {err && (
          <div className="rounded-xl border border-[#B4463C]/35 bg-[#B4463C]/10 p-3 text-xs text-[#B4463C]">
            {err}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">휴대폰 번호</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E4DFD3] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">카카오톡 ID</label>
              <input
                type="text"
                value={kakaoId}
                onChange={(e) => setKakaoId(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E4DFD3] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">소속 (동호회 / 여행사)</label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E4DFD3] text-sm"
            />
          </div>

          <div className="pt-4 border-t border-[#E4DFD3] space-y-3">
            <div className="text-xs font-bold text-[#0F3D2E]">비밀번호 변경 (선택)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="현재 비밀번호"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E4DFD3] text-sm"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="새 비밀번호 (6자 이상)"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E4DFD3] text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] disabled:opacity-60 transition-colors"
          >
            {saving ? '저장 중...' : '변경사항 저장'}
          </button>
        </form>
      </div>
    </div>
  );
};

/* ---------------- NOTICE PAGE ---------------- */
export const NoticePage: React.FC<{ notices: NoticeRecord[] }> = ({ notices }) => {
  const [cat, setCat] = useState<'전체' | NoticeRecord['category']>('전체');
  const filtered = cat === '전체' ? notices : notices.filter((n) => n.category === cat);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="font-serif-accent text-xs tracking-widest text-[#8C6D2B] uppercase">
            Lounge Bulletins
          </div>
          <h1 className="text-2xl font-bold text-[#0F3D2E] mt-0.5">공지사항 및 현지 안내</h1>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-[#E4DFD3] overflow-x-auto">
          {(['전체', '환율안내', '성수기', '골프장', '운영공지'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
                cat === c
                  ? 'bg-[#0F3D2E] text-white'
                  : 'text-[#5C645E] hover:text-[#0F3D2E]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {filtered.map((n) => (
          <article
            key={n.id}
            className="rounded-xl bg-white border border-[#E4DFD3] p-5 sm:p-6 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#5C645E]">
                <span className="font-semibold text-[#8C6D2B]">{n.category}</span>
                <span aria-hidden="true">·</span>
                <span>{formatDateKo(n.createdAt)}</span>
              </div>
              {n.isPinned && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F3D2E]">
                  <Pin className="w-3.5 h-3.5 text-[#C9A55C]" />
                  상단 고정
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[#0F3D2E] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#2F7A4F] shrink-0" />
              {n.title}
            </h2>
            <p className="text-sm text-[#1F2421] leading-relaxed whitespace-pre-line">
              {n.body}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
};
