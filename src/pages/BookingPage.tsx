import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronUp,
  Info,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { BookingRecord, SafeUser, TourClientView } from '../server/types.ts';
import type { AppRoute } from '../components/ShellLayout.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDateKo, formatKrwApprox, formatUsd } from '../lib/format.ts';

interface BookingPageProps {
  user: SafeUser;
  tour: TourClientView;
  onNavigate: (route: AppRoute) => void;
  onBooked: (booking: BookingRecord) => void;
}

function getDefaultStartDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 21);
  return d.toISOString().slice(0, 10);
}

function countWeekendsFromDate(startDateStr: string, totalRounds: number): number {
  if (!startDateStr) return 0;
  const base = new Date(`${startDateStr}T00:00:00`);
  if (Number.isNaN(base.getTime())) return 0;
  let count = 0;
  for (let i = 1; i <= totalRounds; i += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const dow = d.getDay();
    if (dow === 0 || dow === 6) count += 1;
  }
  return count;
}

export const BookingPage: React.FC<BookingPageProps> = ({
  user,
  tour,
  onNavigate,
  onBooked,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [startDate, setStartDate] = useState(getDefaultStartDate);
  const [people, setPeople] = useState(tour.groupSize || 4);
  const [hotelGrade, setHotelGrade] = useState<'4star' | '4.5star'>('4star');
  const [guideType, setGuideType] = useState<'local_lao' | 'korean_speaking'>('local_lao');
  const [singleRoomCount, setSingleRoomCount] = useState(0);
  const [airportPickup, setAirportPickup] = useState(true);
  const [singleCartRounds, setSingleCartRounds] = useState(0);
  const [thirdRoundCourse, setThirdRoundCourse] = useState('Long Vien 18H');
  const [clientName, setClientName] = useState('');
  const [requestNote, setRequestNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const totalRounds = Math.max(1, Math.round(tour.holes / 18));
  const autoWeekendRounds = useMemo(
    () => countWeekendsFromDate(startDate, totalRounds),
    [startDate, totalRounds]
  );

  // Real-time client preview matching server calculation formula
  const estimate = useMemo(() => {
    const baseGroupCents = tour.pricing.displayPriceUsdCents;
    let baseAdjusted = baseGroupCents;
    if (people !== tour.groupSize) {
      baseAdjusted = Math.round(baseGroupCents / tour.groupSize) * people;
    }

    const lines: { label: string; amountUsdCents: number }[] = [
      {
        label: `${user.grade === 'partner' ? '파트너 전용' : '회원'} 기본 패키지 (${people}인 · ${tour.holes}홀)`,
        amountUsdCents: baseAdjusted,
      },
    ];

    const hotelOpt = tour.options.find((o) => o.code === 'HOTEL_45_UPGRADE');
    if (hotelGrade === '4.5star' && hotelOpt && hotelOpt.priceUsdCents > 0) {
      const rooms = Math.ceil(people / 2);
      lines.push({
        label: `4.5성 호텔 업그레이드 (${tour.nights}박 · ${rooms}실)`,
        amountUsdCents: Math.round((hotelOpt.priceUsdCents / 2) * rooms),
      });
    }

    const guideOpt = tour.options.find((o) => o.code === 'KOREAN_GUIDE');
    if (guideType === 'korean_speaking' && guideOpt && guideOpt.priceUsdCents > 0) {
      lines.push({
        label: `한국어 전담 가이드 (${tour.days}일)`,
        amountUsdCents: guideOpt.priceUsdCents,
      });
    }

    const singleRoomOpt = tour.options.find((o) => o.code === 'SINGLE_ROOM');
    if (singleRoomCount > 0 && singleRoomOpt) {
      lines.push({
        label: `1인 1실 싱글룸 (${singleRoomCount}인 × ${tour.nights}박)`,
        amountUsdCents: singleRoomOpt.priceUsdCents * tour.nights * singleRoomCount,
      });
    }

    const weekendOpt = tour.options.find((o) => o.code === 'WEEKEND_TEEOFF');
    if (autoWeekendRounds > 0 && weekendOpt) {
      lines.push({
        label: `주말·공휴일 티오프 할증 (${autoWeekendRounds}라운드 × ${people}인)`,
        amountUsdCents: weekendOpt.priceUsdCents * people * autoWeekendRounds,
      });
    }

    const singleCartOpt = tour.options.find((o) => o.code === 'SINGLE_CART');
    if (singleCartRounds > 0 && singleCartOpt) {
      lines.push({
        label: `싱글카트 예상 추가 (${singleCartRounds}대·라운드)`,
        amountUsdCents: singleCartOpt.priceUsdCents * singleCartRounds,
      });
    }

    const airportOpt = tour.options.find((o) => o.code === 'AIRPORT_PICKUP');
    if (airportPickup && airportOpt) {
      lines.push({
        label: `공항 왕복 송영 (${people}인 · 현지 지불 가능)`,
        amountUsdCents: airportOpt.priceUsdCents * people,
      });
    }

    if (people % 2 === 1) {
      lines.push({
        label: `홀수 인원(${people}인) 추가 카트비 (${totalRounds}라운드)`,
        amountUsdCents: 2000 * totalRounds,
      });
    }

    const totalCents = lines.reduce((acc, item) => acc + item.amountUsdCents, 0);
    return { lines, totalCents };
  }, [
    tour,
    user.grade,
    people,
    hotelGrade,
    guideType,
    singleRoomCount,
    autoWeekendRounds,
    singleCartRounds,
    airportPickup,
    totalRounds,
  ]);

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ booking: BookingRecord }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          tourId: tour.id,
          startDate,
          people,
          hotelGrade,
          guideType,
          singleRoomCount,
          airportPickup,
          singleCartRounds,
          weekendRounds: autoWeekendRounds,
          thirdRoundCourse,
          clientName,
          requestNote,
        }),
      });
      onBooked(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : '예약 신청 중 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8 pb-24 lg:pb-8">
      <div className="mb-4 sm:mb-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'tour', tourId: tour.id })}
          className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-semibold text-[#5C645E] hover:text-[#0F3D2E]"
        >
          <ArrowLeft className="w-4 h-4" />
          상품 상세로
        </button>
        <span className="font-mono text-xs text-[#8C6D2B]">{tour.code} 예약 신청</span>
      </div>

      {/* 3-Step Indicator */}
      <div className="mb-6 sm:mb-8 grid grid-cols-3 gap-2 sm:gap-4 max-w-2xl">
        {[
          { num: 1 as const, short: '1. 일정', full: '01. 일정 · 인원' },
          { num: 2 as const, short: '2. 옵션', full: '02. 호텔 · 옵션' },
          { num: 3 as const, short: '3. 확인', full: '03. 요청 · 확인' },
        ].map((item) => (
          <button
            key={item.num}
            type="button"
            onClick={() => setStep(item.num)}
            className={`min-h-[44px] px-2 sm:px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              step === item.num
                ? 'bg-[#0F3D2E] text-white border-[#0F3D2E]'
                : step > item.num
                ? 'bg-white text-[#2F7A4F] border-[#2F7A4F]/40'
                : 'bg-white text-[#5C645E] border-[#E4DFD3]'
            }`}
          >
            <span className="sm:hidden">{item.short}</span>
            <span className="hidden sm:inline">{item.full}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Form Steps */}
        <div className="lg:col-span-7 space-y-6">
          {error && (
            <div className="rounded-xl border border-[#B4463C]/40 bg-[#B4463C]/10 p-4 text-sm text-[#B4463C]">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="rounded-xl bg-white border border-[#E4DFD3] p-6 space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-[#0F3D2E]">출발 일정 및 인원 선택</h1>
                <p className="text-xs text-[#5C645E] mt-1">
                  선택한 출발일 기준으로 주말·공휴일 티오프 라운드가 자동 계산됩니다.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1F2421] mb-1.5">
                    출발 예정일 (현지 도착일)
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E4DFD3] text-sm font-mono"
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-[#2F7A4F]">
                    감지된 주말 라운드: {autoWeekendRounds}라운드 (토·일 기준)
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1F2421] mb-1.5">
                    참가 인원 (3~6인 조 편성 가능)
                  </label>
                  <div className="flex items-center gap-2">
                    {[3, 4, 5, 6].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => {
                          setPeople(cnt);
                          if (singleRoomCount > cnt) setSingleRoomCount(cnt);
                        }}
                        className={`flex-1 min-h-[48px] rounded-xl border text-sm font-bold transition-colors ${
                          people === cnt
                            ? 'bg-[#0F3D2E] text-white border-[#0F3D2E]'
                            : 'bg-[#F7F5EF]/60 text-[#1F2421] border-[#E4DFD3] hover:border-[#0F3D2E]'
                        }`}
                      >
                        {cnt}인
                      </button>
                    ))}
                  </div>
                  {people % 2 === 1 && (
                    <p className="mt-1.5 text-xs text-[#8C6D2B]">
                      홀수 인원 조는 라운드당 추가 카트비가 반영됩니다.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1F2421] mb-1.5">
                  3라운드 선호 골프장 선택
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {['Long Vien 18H', 'Lake View 18H'].map((courseName) => (
                    <button
                      key={courseName}
                      type="button"
                      onClick={() => setThirdRoundCourse(courseName)}
                      className={`min-h-[48px] px-4 rounded-xl border text-sm font-semibold transition-colors ${
                        thirdRoundCourse === courseName
                          ? 'bg-[#0F3D2E]/8 border-[#0F3D2E] text-[#0F3D2E]'
                          : 'bg-white border-[#E4DFD3] text-[#5C645E]'
                      }`}
                    >
                      {courseName}
                    </button>
                  ))}
                </div>
              </div>

              {user.grade === 'partner' && (
                <div className="pt-2 border-t border-[#E4DFD3]">
                  <label className="block text-xs font-semibold text-[#0F3D2E] mb-1.5">
                    파트너 대리 예약 — 고객명 / 팀명
                  </label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="예: 홍길동 대표님 팀 (견적서 수신인에 표기됩니다)"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E4DFD3] text-sm"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[44px] px-6 rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] inline-flex items-center gap-2"
                >
                  다음: 호텔 및 옵션 선택
                  <ArrowRight className="w-4 h-4 text-[#C9A55C]" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="rounded-xl bg-white border border-[#E4DFD3] p-6 space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-[#0F3D2E]">호텔 등급 및 추가 옵션</h1>
                <p className="text-xs text-[#5C645E] mt-1">
                  선택 즉시 오른쪽 예상 금액 계산기에 실시간으로 반영됩니다.
                </p>
              </div>

              {/* Hotel Grade */}
              {tour.hotels.length > 1 && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#1F2421]">호텔 등급</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {tour.hotels.map((h) => (
                      <button
                        key={h.grade}
                        type="button"
                        onClick={() => setHotelGrade(h.grade)}
                        className={`p-4 rounded-xl border text-left transition-colors ${
                          hotelGrade === h.grade
                            ? 'bg-[#0F3D2E]/6 border-[#0F3D2E]'
                            : 'bg-white border-[#E4DFD3] hover:border-[#0F3D2E]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-sm font-bold text-[#0F3D2E]">
                          <span>{h.label}</span>
                          <span className="font-mono text-xs text-[#8C6D2B]">
                            {h.upgradeUsdCentsPerGroup === 0
                              ? '기본 포함'
                              : `+${formatUsd(h.upgradeUsdCentsPerGroup)}`}
                          </span>
                        </div>
                        <div className="text-xs text-[#5C645E] mt-1">{h.roomType}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Guide Option */}
              {tour.options.some((o) => o.code === 'KOREAN_GUIDE') && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#1F2421]">가이드 선택</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setGuideType('local_lao')}
                      className={`p-4 rounded-xl border text-left transition-colors ${
                        guideType === 'local_lao'
                          ? 'bg-[#0F3D2E]/6 border-[#0F3D2E]'
                          : 'bg-white border-[#E4DFD3]'
                      }`}
                    >
                      <div className="text-sm font-bold text-[#0F3D2E]">라오 현지 가이드</div>
                      <div className="text-xs text-[#5C645E] mt-1">기본 포함 (4일 전담)</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuideType('korean_speaking')}
                      className={`p-4 rounded-xl border text-left transition-colors ${
                        guideType === 'korean_speaking'
                          ? 'bg-[#0F3D2E]/6 border-[#0F3D2E]'
                          : 'bg-white border-[#E4DFD3]'
                      }`}
                    >
                      <div className="flex justify-between text-sm font-bold text-[#0F3D2E]">
                        <span>한국어 전담 가이드</span>
                        <span className="font-mono text-xs text-[#8C6D2B]">+$160</span>
                      </div>
                      <div className="text-xs text-[#5C645E] mt-1">한국인·한국어 능통 케어</div>
                    </button>
                  </div>
                </div>
              )}

              {/* Single Room, Single Cart, Airport Pickup */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E4DFD3]">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    1인 1실 싱글룸 사용 인원 (1박 $20/인)
                  </label>
                  <select
                    value={singleRoomCount}
                    onChange={(e) => setSingleRoomCount(Number(e.target.value))}
                    className="w-full min-h-[48px] px-3 rounded-xl border border-[#E4DFD3] bg-white text-sm"
                  >
                    <option value={0}>사용 안 함 (2인 1실)</option>
                    {Array.from({ length: people }, (_, idx) => idx + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}명 1인 1실 (+{formatUsd(n * tour.nights * 2000)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    싱글카트 요청 (라운드·대수 합계)
                  </label>
                  <select
                    value={singleCartRounds}
                    onChange={(e) => setSingleCartRounds(Number(e.target.value))}
                    className="w-full min-h-[48px] px-3 rounded-xl border border-[#E4DFD3] bg-white text-sm"
                  >
                    <option value={0}>2인 1카트 (기본 포함)</option>
                    {[1, 2, 3, 4, 6, 9, 12].map((n) => (
                      <option key={n} value={n}>
                        총 {n}대·라운드 요청 (구장별 $13~$25)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-start gap-3 p-4 rounded-xl border border-[#E4DFD3] bg-[#F7F5EF]/50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={airportPickup}
                  onChange={(e) => setAirportPickup(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-[#0F3D2E]"
                />
                <div className="text-sm">
                  <div className="font-semibold text-[#0F3D2E]">
                    공항 왕복 송영 신청 (1인 $25)
                  </div>
                  <div className="text-xs text-[#5C645E] mt-0.5">
                    왓타이 국제공항 도착 시 현지 스태프 미팅 및 호텔 픽업/샌딩 (도착 후 현지 직접 지불도 가능)
                  </div>
                </div>
              </label>

              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[48px] px-5 rounded-xl border border-[#E4DFD3] text-sm font-semibold text-[#5C645E]"
                >
                  이전
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="min-h-[44px] px-6 rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] inline-flex items-center gap-2"
                >
                  다음: 요청사항 및 최종 확인
                  <ArrowRight className="w-4 h-4 text-[#C9A55C]" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="rounded-xl bg-white border border-[#E4DFD3] p-6 space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-[#0F3D2E]">요청사항 및 예약 신청 확인</h1>
                <p className="text-xs text-[#5C645E] mt-1">
                  선호 티오프 시간대나 항공편 스케줄을 남겨주시면 확정 시 반영해 드립니다.
                </p>
              </div>

              <div className="rounded-xl border border-[#E4DFD3] bg-[#F7F5EF]/60 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#5C645E]">상품</span>
                  <span className="font-semibold text-[#0F3D2E]">{tour.title} ({tour.code})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C645E]">출발일 · 인원</span>
                  <span className="font-semibold">
                    {formatDateKo(startDate)} · {people}인
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C645E]">호텔 · 3R 코스</span>
                  <span className="font-semibold">
                    {hotelGrade === '4.5star' ? '4.5성 트윈' : '4성 트윈'} · {thirdRoundCourse}
                  </span>
                </div>
                {user.grade === 'partner' && clientName && (
                  <div className="flex justify-between">
                    <span className="text-[#5C645E]">고객명 (대리예약)</span>
                    <span className="font-semibold text-[#8C6D2B]">{clientName}</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1F2421] mb-1.5">
                  추가 요청사항 (선호 티오프 시간, 항공편명, 룸 배정 등)
                </label>
                <textarea
                  rows={4}
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  placeholder="예: 오전 07:30 이전 티오프 희망 / 트윈베드 2실 요청"
                  className="w-full p-3.5 rounded-xl border border-[#E4DFD3] text-sm"
                />
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-[#C9A55C]/40 bg-[#C9A55C]/10 p-4 text-xs text-[#1F2421]">
                <Info className="w-4 h-4 text-[#8C6D2B] shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  지금 신청 시 결제가 진행되지 않습니다. 관리자가 골프장 티타임과 객실 가능 여부를 확인한 후 최종 확정 금액과 계좌 안내를 드립니다.
                </span>
              </div>

              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[48px] px-5 rounded-xl border border-[#E4DFD3] text-sm font-semibold text-[#5C645E]"
                >
                  이전
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmit}
                  className="min-h-[44px] px-7 rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] disabled:opacity-60 inline-flex items-center gap-2 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#C9A55C]" />
                  {submitting ? '신청 접수 중...' : '예약 신청 완료하기'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Sticky Real-time Estimate Box (Desktop) */}
        <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-24">
          <div className="rounded-xl bg-white border border-[#E4DFD3] p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E4DFD3]">
              <div>
                <div className="text-xs font-semibold text-[#8C6D2B]">실시간 예상 견적</div>
                <div className="text-base font-bold text-[#0F3D2E] mt-0.5">{tour.title}</div>
              </div>
              <Calendar className="w-5 h-5 text-[#2F7A4F]" />
            </div>

            <div className="space-y-2.5 text-sm">
              {estimate.lines.map((line, i) => (
                <div key={i} className="flex items-start justify-between gap-3">
                  <span className="text-xs sm:text-sm text-[#5C645E]">{line.label}</span>
                  <span className="font-mono font-semibold text-[#1F2421] tabular-nums whitespace-nowrap">
                    {formatUsd(line.amountUsdCents)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#E4DFD3] space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-bold text-[#0F3D2E]">예상 합계</span>
                <span className="text-2xl font-bold font-mono text-[#0F3D2E] tabular-nums">
                  {formatUsd(estimate.totalCents)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[#5C645E]">
                <span>네이버 송금환율(1,412원) 참고</span>
                <span className="font-mono tabular-nums">
                  약 {formatKrwApprox(estimate.totalCents, 1412)}
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-[#F7F5EF] p-3 text-[11px] text-[#5C645E] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#2F7A4F] shrink-0 mt-0.5" />
              <span>
                신청 당시 단가로 저장되며, 최종 확정 금액은 담당자 확인 후 견적서 PDF로 안내됩니다.
              </span>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Bottom Live Estimate Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-15 bg-white/95 backdrop-blur-md border-t border-[#E4DFD3] px-3.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="text-left min-h-[44px] flex flex-col justify-center min-w-0"
        >
          <span className="text-[11px] text-[#8C6D2B] font-semibold flex items-center gap-0.5">
            예상 견적 내역 <ChevronUp className="w-3.5 h-3.5" />
          </span>
          <span className="text-base font-bold font-mono text-[#0F3D2E] tabular-nums leading-tight">
            {formatUsd(estimate.totalCents)}
            <span className="text-[11px] font-sans font-normal text-[#5C645E] ml-1.5">
              (약 {formatKrwApprox(estimate.totalCents, 1412)})
            </span>
          </span>
        </button>

        {step < 3 ? (
          <button
            type="button"
            onClick={() => {
              setStep((s) => (s === 1 ? 2 : 3));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            다음 단계
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {submitting ? '접수 중...' : '신청 완료'}
          </button>
        )}
      </div>

      {/* Mobile Bottom Sheet for Itemized Breakdown */}
      {mobileSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white p-5 space-y-4 max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-[#E4DFD3] rounded-full mx-auto" />
            <div className="flex items-center justify-between pb-3 border-b border-[#E4DFD3]">
              <div>
                <div className="text-xs font-semibold text-[#8C6D2B]">실시간 예상 견적 상세</div>
                <div className="text-base font-bold text-[#0F3D2E]">{tour.title}</div>
              </div>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#5C645E]"
                aria-label="닫기"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              {estimate.lines.map((line, i) => (
                <div key={i} className="flex items-start justify-between gap-3">
                  <span className="text-[#5C645E]">{line.label}</span>
                  <span className="font-mono font-semibold text-[#1F2421] tabular-nums whitespace-nowrap">
                    {formatUsd(line.amountUsdCents)}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-[#E4DFD3] flex items-baseline justify-between">
              <span className="text-sm font-bold text-[#0F3D2E]">예상 합계</span>
              <div className="text-right">
                <div className="text-xl font-bold font-mono text-[#0F3D2E] tabular-nums">
                  {formatUsd(estimate.totalCents)}
                </div>
                <div className="text-[11px] text-[#5C645E] tabular-nums">
                  약 {formatKrwApprox(estimate.totalCents, 1412)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
