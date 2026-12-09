import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Car,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flag,
  MessageCircle,
  Minus,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import type { SafeUser, TourClientView } from '../server/types.ts';
import type { AppRoute } from '../components/ShellLayout.tsx';
import { KakaoInquiryModal } from '../components/ShellLayout.tsx';
import { ResilientImage } from '../components/ResilientImage.tsx';
import { formatUsd } from '../lib/format.ts';

interface TourDetailPageProps {
  user: SafeUser;
  tour: TourClientView;
  onNavigate: (route: AppRoute) => void;
}

export const TourDetailPage: React.FC<TourDetailPageProps> = ({
  user,
  tour,
  onNavigate,
}) => {
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [inquiryOpen, setInquiryOpen] = useState(false);

  const mediaList = tour.media.length > 0 ? tour.media : [];
  const currentMedia = mediaList[activeMediaIdx] || mediaList[0];

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8">
      {/* Breadcrumb Back */}
      <div className="mb-3 sm:mb-4 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'home' })}
          className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-semibold text-[#5C645E] hover:text-[#0F3D2E]"
        >
          <ArrowLeft className="w-4 h-4" />
          라운지로 돌아가기
        </button>
        <span className="font-mono text-xs text-[#8C6D2B]">{tour.code}</span>
      </div>

      {/* Quick Section Jump Bar (especially helpful on mobile!) */}
      <div className="mb-5 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto">
        <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-white border border-[#E4DFD3]">
          {[
            { id: 'sec-items', label: '기본구성' },
            { id: 'sec-itinerary', label: '일정표' },
            { id: 'sec-courses', label: '골프장·호텔' },
            { id: 'sec-fees', label: '포함·추가요금' },
            { id: 'sec-faq', label: 'FAQ' },
          ].map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              className="min-h-[38px] px-3 rounded-lg text-xs font-semibold text-[#5C645E] hover:text-[#0F3D2E] hover:bg-[#F7F5EF] whitespace-nowrap shrink-0 transition-colors"
            >
              {sec.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 2-Column Layout: Content Left + Sticky Purchase Module Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-8 sm:space-y-10">
          {/* 1. Hero & Gallery */}
          <section className="rounded-xl bg-white border border-[#E4DFD3] overflow-hidden">
            <div className="relative aspect-[16/10] bg-[#0F3D2E]/10">
              {currentMedia && (
                <ResilientImage
                  src={currentMedia.url}
                  alt={currentMedia.caption}
                  className="w-full h-full object-cover"
                  fallbackTitle={tour.title}
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

              {mediaList.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveMediaIdx((i) => (i - 1 + mediaList.length) % mediaList.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 text-white flex items-center justify-center hover:bg-black/65 transition-colors"
                    aria-label="이전 사진"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMediaIdx((i) => (i + 1) % mediaList.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 text-white flex items-center justify-center hover:bg-black/65 transition-colors"
                    aria-label="다음 사진"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 text-white">
                <div className="text-xs text-[#E5D4AD]">
                  {tour.location} · {tour.nights}박 {tour.days}일 · {tour.holes}홀
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold mt-1">{tour.title}</h1>
                {currentMedia?.caption && (
                  <p className="text-xs text-white/80 mt-1">{currentMedia.caption}</p>
                )}
              </div>
            </div>

            {mediaList.length > 1 && (
              <div className="p-3 border-t border-[#E4DFD3] flex gap-2 overflow-x-auto">
                {mediaList.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveMediaIdx(idx)}
                    className={`relative w-20 h-14 rounded-lg overflow-hidden shrink-0 border-2 transition-colors ${
                      idx === activeMediaIdx ? 'border-[#0F3D2E]' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <ResilientImage src={m.url} alt={m.caption} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 2. 한눈에 보기 (Icon Summary Cards) */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-white border border-[#E4DFD3] p-4">
              <Calendar className="w-5 h-5 text-[#2F7A4F] mb-2" />
              <div className="text-xs text-[#5C645E]">일정 기간</div>
              <div className="text-sm font-bold text-[#0F3D2E] mt-0.5">
                {tour.nights}박 {tour.days}일
              </div>
            </div>
            <div className="rounded-xl bg-white border border-[#E4DFD3] p-4">
              <Flag className="w-5 h-5 text-[#2F7A4F] mb-2" />
              <div className="text-xs text-[#5C645E]">라운딩</div>
              <div className="text-sm font-bold text-[#0F3D2E] mt-0.5">
                총 {tour.holes}홀 (18H×{Math.round(tour.holes / 18)})
              </div>
            </div>
            <div className="rounded-xl bg-white border border-[#E4DFD3] p-4">
              <Users className="w-5 h-5 text-[#2F7A4F] mb-2" />
              <div className="text-xs text-[#5C645E]">기본 조 편성</div>
              <div className="text-sm font-bold text-[#0F3D2E] mt-0.5">
                {tour.groupSize}인 1조 (3·5인 가능)
              </div>
            </div>
            <div className="rounded-xl bg-white border border-[#E4DFD3] p-4">
              <Car className="w-5 h-5 text-[#2F7A4F] mb-2" />
              <div className="text-xs text-[#5C645E]">차량 · 가이드</div>
              <div className="text-sm font-bold text-[#0F3D2E] mt-0.5">
                전용 미니밴 · 전담 가이드
              </div>
            </div>
          </section>

          {/* 기본 구성표 (Mobile card list + Desktop table) */}
          <section id="sec-items" className="scroll-mt-20 rounded-xl bg-white border border-[#E4DFD3] p-4 sm:p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#0F3D2E]">기본 구성 내역</h2>
              <p className="text-xs text-[#5C645E] mt-0.5">
                견적서 코드 {tour.code} 기준 기본 포함 품목입니다.
              </p>
            </div>
            {/* Mobile clean stacked list (zero horizontal scroll) */}
            <div className="md:hidden divide-y divide-[#E4DFD3]">
              {tour.items.map((item) => (
                <div key={item.id} className="py-3 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-[#1F2421]">{item.name}</span>
                    <span className="text-xs font-mono font-semibold text-[#0F3D2E] whitespace-nowrap shrink-0">
                      {item.days} · {item.units}
                    </span>
                  </div>
                  {item.note && (
                    <div className="text-xs text-[#5C645E]">{item.note}</div>
                  )}
                </div>
              ))}
            </div>
            {/* Desktop hairline table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4DFD3] text-xs text-[#5C645E]">
                    <th className="py-2.5 pr-4 font-semibold">품목</th>
                    <th className="py-2.5 pr-4 font-semibold">일수/횟수</th>
                    <th className="py-2.5 pr-4 font-semibold">수량</th>
                    <th className="py-2.5 font-semibold">비고</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4DFD3]">
                  {tour.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4 font-semibold text-[#1F2421]">{item.name}</td>
                      <td className="py-3 pr-4 text-[#5C645E] whitespace-nowrap">{item.days}</td>
                      <td className="py-3 pr-4 text-[#5C645E] whitespace-nowrap">{item.units}</td>
                      <td className="py-3 text-xs text-[#5C645E]">{item.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. 일정표 (Day 1~4 Timeline) */}
          <section id="sec-itinerary" className="scroll-mt-20 rounded-xl bg-white border border-[#E4DFD3] p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#0F3D2E]">일정표 타임라인</h2>
                <p className="text-xs text-[#5C645E] mt-0.5">
                  세부 티오프 시간은 운영사 및 현지 골프장 확인 후 최종 확정됩니다.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {tour.itinerary.map((day) => (
                <div
                  key={day.day}
                  className="rounded-xl border border-[#E4DFD3] p-4 sm:p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-bold text-[#8C6D2B]">
                        DAY {day.day}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-[#0F3D2E]">
                        {day.title}
                      </h3>
                    </div>
                  </div>
                  <ul className="space-y-1.5 text-sm text-[#1F2421]">
                    {day.schedule.map((line, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-[#2F7A4F] font-bold mt-0.5">•</span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2 border-t border-[#E4DFD3] flex flex-wrap gap-4 text-xs text-[#5C645E]">
                    <span>식사: {day.meals}</span>
                    <span>숙박: {day.stay}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 4. 골프장 소개 */}
          <section id="sec-courses" className="scroll-mt-20 space-y-4">
            <h2 className="text-lg font-bold text-[#0F3D2E]">라운딩 골프장 안내</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {tour.courses.map((course) => (
                <div
                  key={course.name}
                  className="rounded-xl bg-white border border-[#E4DFD3] overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] bg-[#0F3D2E]/10">
                    <ResilientImage
                      src={course.imageUrl}
                      alt={course.name}
                      className="w-full h-full object-cover"
                      fallbackTitle={course.name}
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#8C6D2B] font-semibold">
                          {course.holes}홀 · Par {course.par}
                        </span>
                        <span className="font-mono text-[#0F3D2E] font-semibold">
                          싱글카트 {course.singleCartUsd}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-[#0F3D2E]">
                        {course.name} <span className="text-xs font-normal text-[#5C645E]">({course.koreanName})</span>
                      </h3>
                      <p className="text-xs text-[#5C645E] leading-relaxed">
                        {course.description}
                      </p>
                    </div>
                    <ul className="pt-3 border-t border-[#E4DFD3] space-y-1 text-xs text-[#1F2421]">
                      {course.highlights.map((h, i) => (
                        <li key={i} className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#2F7A4F] shrink-0" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 5. 호텔 비교 */}
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-[#0F3D2E]">호텔 등급 선택 안내</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {tour.hotels.map((hotel) => (
                <div
                  key={hotel.grade}
                  className="rounded-xl bg-white border border-[#E4DFD3] overflow-hidden flex flex-col"
                >
                  <div className="aspect-[16/10] bg-[#0F3D2E]/10">
                    <ResilientImage
                      src={hotel.imageUrl}
                      alt={hotel.label}
                      className="w-full h-full object-cover"
                      fallbackTitle={hotel.label}
                    />
                  </div>
                  <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-[#0F3D2E]">{hotel.label}</h3>
                        <span className="font-mono text-xs font-bold text-[#8C6D2B] tabular-nums whitespace-nowrap shrink-0">
                          {hotel.upgradeUsdCentsPerGroup === 0
                            ? '기본 포함'
                            : `+${formatUsd(hotel.upgradeUsdCentsPerGroup)} / 팀`}
                        </span>
                      </div>
                      <div className="text-xs text-[#5C645E]">
                        {hotel.exampleNames} · {hotel.roomType}
                      </div>
                    </div>
                    <ul className="pt-3 border-t border-[#E4DFD3] space-y-1.5 text-xs text-[#1F2421]">
                      {hotel.features.map((f, i) => (
                        <li key={i} className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#2F7A4F] shrink-0" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 6. 포함 · 불포함 체크리스트 */}
          <section id="sec-fees" className="scroll-mt-20 rounded-xl bg-white border border-[#E4DFD3] p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-[#0F3D2E] flex items-center gap-2">
                <Check className="w-4 h-4 text-[#2F7A4F]" />
                포함 사항
              </h2>
              <ul className="space-y-2 text-sm text-[#1F2421]">
                {tour.inclusions.map((inc, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#2F7A4F] shrink-0 mt-0.5" />
                    <span>{inc}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-3 pt-4 border-t border-[#E4DFD3] md:pt-0 md:border-t-0 md:border-l md:pl-6">
              <h2 className="text-base font-bold text-[#B4463C] flex items-center gap-2">
                <Minus className="w-4 h-4 text-[#B4463C]" />
                불포함 사항
              </h2>
              <ul className="space-y-2 text-sm text-[#5C645E]">
                {tour.exclusions.map((exc, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Minus className="w-4 h-4 text-[#B4463C] shrink-0 mt-0.5" />
                    <span>{exc}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* 7. 추가 요금표 & 팁 안내 */}
          <section className="rounded-xl bg-white border border-[#E4DFD3] p-4 sm:p-6 space-y-6">
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-[#0F3D2E]">추가 요금 및 옵션 단가표</h2>
              {/* Mobile stacked card list */}
              <div className="md:hidden divide-y divide-[#E4DFD3]">
                {tour.options.map((opt) => (
                  <div key={opt.id} className="py-3 space-y-1">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-sm font-semibold text-[#1F2421]">{opt.name}</span>
                      <span className="font-mono text-sm font-bold text-[#8C6D2B] tabular-nums whitespace-nowrap shrink-0">
                        {formatUsd(opt.priceUsdCents)}
                      </span>
                    </div>
                    <div className="text-xs text-[#5C645E]">
                      {opt.unitLabel} · {opt.description}
                    </div>
                  </div>
                ))}
              </div>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4DFD3] text-xs text-[#5C645E]">
                      <th className="py-2.5 pr-4 text-left font-semibold">항목</th>
                      <th className="py-2.5 pr-4 text-left font-semibold">적용 기준</th>
                      <th className="py-2.5 text-right font-semibold">추가 금액</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4DFD3]">
                    {tour.options.map((opt) => (
                      <tr key={opt.id}>
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-[#1F2421]">{opt.name}</div>
                          <div className="text-xs text-[#5C645E] mt-0.5">{opt.description}</div>
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#5C645E] whitespace-nowrap">
                          {opt.unitLabel}
                        </td>
                        <td className="py-3 text-right font-mono font-bold text-[#8C6D2B] tabular-nums whitespace-nowrap">
                          {formatUsd(opt.priceUsdCents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="pt-5 border-t border-[#E4DFD3] space-y-3">
              <h3 className="text-base font-bold text-[#0F3D2E]">현지 매너팁 안내 (직접 지불)</h3>
              <div className="divide-y divide-[#E4DFD3] text-sm">
                {tour.tips.map((tip, i) => (
                  <div key={i} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div>
                      <span className="font-semibold text-[#1F2421]">{tip.target}</span>
                      <span className="text-xs text-[#5C645E] ml-2">({tip.note})</span>
                    </div>
                    <span className="font-mono font-semibold text-[#8C6D2B] tabular-nums">
                      {tip.amount}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 8. 특기사항 */}
          <section className="rounded-xl bg-[#0F3D2E] text-[#F7F5EF] p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2 text-[#C9A55C] font-semibold text-sm">
              <ShieldCheck className="w-4 h-4" />
              <span>그린 디스커버리 운영 원칙 및 특기사항</span>
            </div>
            <ul className="space-y-2 text-sm text-[#F7F5EF]/90">
              {tour.specialNotes.map((note, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-[#C9A55C]">•</span>
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* 9. FAQ & 카톡 문의 */}
          <section id="sec-faq" className="scroll-mt-20 rounded-xl bg-white border border-[#E4DFD3] p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-bold text-[#0F3D2E]">자주 묻는 질문</h2>
              <button
                type="button"
                onClick={() => setInquiryOpen(true)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#0F3D2E] text-sm font-semibold text-[#0F3D2E] hover:bg-[#0F3D2E] hover:text-white transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                카톡 1:1 문의
              </button>
            </div>
            <div className="divide-y divide-[#E4DFD3]">
              {tour.faqs.map((faq, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={idx} className="py-3">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left min-h-[40px]"
                    >
                      <span className="text-sm font-semibold text-[#1F2421]">{faq.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#5C645E] shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-sm text-[#5C645E] leading-relaxed">{faq.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Desktop Sticky Purchase Module */}
        <aside className="hidden lg:block lg:col-span-4 sticky top-24">
          <div className="rounded-xl bg-white border border-[#E4DFD3] p-6 space-y-5">
            <div>
              <div className="text-xs text-[#5C645E]">
                {user.grade === 'partner'
                  ? '파트너 전용가 (B2B 할인 적용)'
                  : '승인 회원 전용가'}{' '}
                · 4인 1조 기준
              </div>
              <div className="flex items-baseline gap-2.5 mt-1">
                <span className="text-3xl font-bold text-[#0F3D2E] font-mono tabular-nums">
                  {formatUsd(tour.pricing.displayPriceUsdCents)}
                </span>
                {tour.pricing.retailPriceUsdCents &&
                  tour.pricing.retailPriceUsdCents >
                    tour.pricing.displayPriceUsdCents && (
                    <span className="text-sm text-[#5C645E] line-through font-mono tabular-nums">
                      {formatUsd(tour.pricing.retailPriceUsdCents)}
                    </span>
                  )}
              </div>
              <div className="text-xs text-[#8C6D2B] mt-1 tabular-nums">
                1인당 약{' '}
                {formatUsd(
                  Math.round(tour.pricing.displayPriceUsdCents / tour.groupSize)
                )}{' '}
                상당
              </div>
            </div>

            <div className="py-4 border-y border-[#E4DFD3] space-y-2.5 text-xs text-[#5C645E]">
              <div className="flex justify-between">
                <span>일정</span>
                <span className="font-semibold text-[#1F2421]">
                  {tour.nights}박 {tour.days}일 · {tour.holes}홀
                </span>
              </div>
              <div className="flex justify-between">
                <span>특징</span>
                <span className="font-semibold text-[#2F7A4F]">No Option · No Shopping</span>
              </div>
              <div className="flex justify-between">
                <span>결제 방식</span>
                <span className="font-semibold text-[#1F2421]">확정 후 계좌 송금</span>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => onNavigate({ name: 'book', tourId: tour.id })}
                className="w-full min-h-[48px] rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] transition-colors flex items-center justify-center gap-2"
              >
                <UserCheck className="w-4 h-4 text-[#C9A55C]" />
                예약 신청하기
              </button>
              <button
                type="button"
                onClick={() => setInquiryOpen(true)}
                className="w-full min-h-[48px] rounded-xl border border-[#E4DFD3] text-sm font-semibold text-[#1F2421] hover:border-[#0F3D2E] transition-colors flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 text-[#2F7A4F]" />
                일정 상담 · 카톡 문의
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Bottom CTA Bar (slim 60px, fits 15% mobile cap) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-15 bg-white/95 backdrop-blur-md border-t border-[#E4DFD3] px-3.5 flex items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="text-[11px] text-[#5C645E] truncate">
            4인 기준 · 1인 {formatUsd(Math.round(tour.pricing.displayPriceUsdCents / tour.groupSize))}
          </div>
          <div className="text-base font-bold text-[#0F3D2E] font-mono tabular-nums leading-tight">
            {formatUsd(tour.pricing.displayPriceUsdCents)}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setInquiryOpen(true)}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E4DFD3] text-[#0F3D2E] flex items-center justify-center"
            aria-label="카톡 문의"
          >
            <MessageCircle className="w-5 h-5 text-[#2F7A4F]" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'book', tourId: tour.id })}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] transition-colors whitespace-nowrap"
          >
            예약 신청
          </button>
        </div>
      </div>

      <KakaoInquiryModal open={inquiryOpen} onClose={() => setInquiryOpen(false)} />
    </div>
  );
};
