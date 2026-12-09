import React, { useState } from 'react';
import { ArrowRight, Bell, ChevronRight, ShieldCheck } from 'lucide-react';
import type { NoticeRecord, SafeUser, TourClientView } from '../server/types.ts';
import type { AppRoute } from '../components/ShellLayout.tsx';
import { ResilientImage } from '../components/ResilientImage.tsx';
import { VientianeWeatherPanel } from '../components/VientianeWeatherPanel.tsx';
import { formatDateKo, formatUsd } from '../lib/format.ts';

interface MemberHomePageProps {
  user: SafeUser;
  tours: TourClientView[];
  notices: NoticeRecord[];
  onNavigate: (route: AppRoute) => void;
}

const INFRASTRUCTURE_HIGHLIGHTS = [
  {
    id: 'course',
    eyebrow: '54H CHAMPIONSHIP',
    title: '레이크뷰 · 롱비엔 코스',
    description: '그린·캐디·2인 1카트 기본 포함',
    imageUrl: '/src/assets/images/course_lake_view_1796726139232.jpg',
  },
  {
    id: 'resort',
    eyebrow: '4★ · 4.5★ STAY',
    title: '시내 4성 · 메콩 리조트',
    description: '2인 1실 조식 포함 · 일정 맞춤 선택',
    imageUrl: '/src/assets/images/resort_pool_terrace_1796760516065.jpg',
  },
  {
    id: 'vehicle',
    eyebrow: 'PRIVATE TRANSFER',
    title: '전 일정 전용 VIP 미니밴',
    description: '호텔↔골프장 전담 기사 · 유류 포함',
    imageUrl: '/src/assets/images/club_vip_minivan_1796760513320.jpg',
  },
  {
    id: 'lounge',
    eyebrow: 'DINING & RECOVERY',
    title: '클럽하우스 · 전통안마',
    description: '노옵션·노쇼핑 · 라오 안마 1.5H 포함',
    imageUrl: '/src/assets/images/clubhouse_dining_terrace_1796760516522.jpg',
  },
] as const;

export const MemberHomePage: React.FC<MemberHomePageProps> = ({
  user,
  tours,
  notices,
  onNavigate,
}) => {
  const featured = tours.find((t) => t.isFeatured) || tours[0];
  const topNotices = notices.slice(0, 3);
  const [heroMediaIdx, setHeroMediaIdx] = useState(0);

  const heroGallery = featured
    ? [
        featured.media[0],
        featured.media[1],
        featured.media[3] || featured.media[2],
        featured.media[6] || featured.media[4] || featured.media[2],
      ].filter((item): item is NonNullable<typeof item> => Boolean(item))
    : [];

  const activeHeroMedia = heroGallery[heroMediaIdx] || heroGallery[0];

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-10 space-y-8 sm:space-y-12">
      {/* 1. Featured Campaign Hero */}
      {featured && (
        <section className="rounded-xl bg-white border border-[#E4DFD3] overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col border-b lg:border-b-0 lg:border-r border-[#E4DFD3]">
              <div className="relative aspect-[16/10] lg:aspect-auto lg:flex-1 lg:min-h-[320px] bg-[#0F3D2E]/10">
                <ResilientImage
                  src={activeHeroMedia?.url || featured.media[0]?.url || ''}
                  alt={activeHeroMedia?.caption || featured.title}
                  className="w-full h-full object-cover lg:absolute lg:inset-0 transition-opacity duration-200"
                  fallbackTitle={featured.code}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0F3D2E]/90 via-[#0F3D2E]/25 to-transparent" />
                <div className="absolute bottom-3.5 left-4 right-4 sm:bottom-5 sm:left-6 sm:right-6 text-white">
                  <div className="font-serif-accent text-[11px] sm:text-xs tracking-widest text-[#E5D4AD] uppercase">
                    Flagship Private Package · {featured.code}
                  </div>
                  <h1 className="text-xl sm:text-3xl font-bold mt-0.5 leading-tight">
                    {featured.title}
                  </h1>
                  {activeHeroMedia?.caption && (
                    <p className="text-[11px] sm:text-xs text-white/85 mt-1 line-clamp-1">
                      {activeHeroMedia.caption}
                    </p>
                  )}
                </div>
              </div>

              {/* Interactive Hero Visual Switcher */}
              {heroGallery.length > 1 && (
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2 p-2 sm:p-2.5 bg-[#F7F5EF]/70 border-t border-[#E4DFD3]">
                  {heroGallery.map((media, idx) => {
                    const isActive = idx === heroMediaIdx;
                    return (
                      <button
                        key={media.id}
                        type="button"
                        onClick={() => setHeroMediaIdx(idx)}
                        aria-label={`대표 사진 ${idx + 1} 보기`}
                        className={`relative aspect-[16/10] rounded-lg overflow-hidden border-2 transition-all ${
                          isActive
                            ? 'border-[#0F3D2E] opacity-100'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                      >
                        <ResilientImage
                          src={media.url}
                          alt={media.caption}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 p-4 sm:p-8 flex flex-col justify-between gap-4 sm:gap-6">
              <div className="space-y-3 sm:space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C645E]">
                  <span>{featured.location}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {featured.nights}박 {featured.days}일
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{featured.holes}홀</span>
                  <span aria-hidden="true">·</span>
                  <span>{featured.groupSize}인 1조</span>
                </div>

                <p className="text-xs sm:text-sm text-[#1F2421] leading-relaxed">
                  {featured.summary}
                </p>

                <div className="pt-2 border-t border-[#E4DFD3] space-y-1 text-xs text-[#5C645E]">
                  <div className="flex items-center gap-2 text-[#0F3D2E] font-medium">
                    <ShieldCheck className="w-4 h-4 text-[#2F7A4F] shrink-0" />
                    <span>No Option · No Shopping 순수 골프 일정</span>
                  </div>
                  <div className="pl-6">
                    Lake View · Long Vien 54홀, 전용 미니밴, 전통안마 1.5H 포함
                  </div>
                </div>
              </div>

              <div className="pt-3 sm:pt-4 border-t border-[#E4DFD3] space-y-3.5">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <div className="text-xs text-[#5C645E]">
                      {user.grade === 'partner'
                        ? '파트너 전용 B2B 요금 (4인 1조 총액)'
                        : '승인 회원 전용가 (4인 1조 총액)'}
                    </div>
                    <div className="flex items-baseline gap-2.5 mt-0.5">
                      <span className="text-2xl sm:text-3xl font-bold text-[#0F3D2E] tabular-nums font-mono">
                        {formatUsd(featured.pricing.displayPriceUsdCents)}
                      </span>
                      {featured.pricing.retailPriceUsdCents &&
                        featured.pricing.retailPriceUsdCents >
                          featured.pricing.displayPriceUsdCents && (
                          <span className="text-xs text-[#5C645E] line-through tabular-nums font-mono">
                            {formatUsd(featured.pricing.retailPriceUsdCents)}
                          </span>
                        )}
                    </div>
                    <div className="text-[11px] text-[#8C6D2B] mt-0.5 tabular-nums">
                      1인당 약{' '}
                      {formatUsd(
                        Math.round(
                          featured.pricing.displayPriceUsdCents / featured.groupSize
                        )
                      )}{' '}
                      상당
                    </div>
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate({ name: 'tour', tourId: featured.id })}
                    className="flex-1 min-h-[46px] px-3.5 rounded-xl border border-[#0F3D2E] text-sm font-semibold text-[#0F3D2E] hover:bg-[#0F3D2E]/5 transition-colors whitespace-nowrap"
                  >
                    상세 일정
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate({ name: 'book', tourId: featured.id })}
                    className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    예약 신청
                    <ArrowRight className="w-4 h-4 text-[#C9A55C]" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2. Live Vientiane Golf Weather */}
      <VientianeWeatherPanel />

      {/* 3. All Member Packages Grid */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="font-serif-accent text-xs tracking-widest text-[#8C6D2B] uppercase">
              Curated Golf Packages
            </div>
            <h2 className="text-xl font-bold text-[#0F3D2E] mt-0.5">
              비엔티안 회원 전용 패키지
            </h2>
          </div>
          <span className="text-xs text-[#5C645E] tabular-nums">
            총 {tours.length}개 상품
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {tours.map((tour) => {
            const previewStrip = tour.media.slice(1, 4);
            return (
              <article
                key={tour.id}
                onClick={() => onNavigate({ name: 'tour', tourId: tour.id })}
                className="group cursor-pointer rounded-xl bg-white border border-[#E4DFD3] overflow-hidden hover:border-[#0F3D2E] transition-colors flex flex-col"
              >
                <div className="aspect-[16/10] relative overflow-hidden bg-[#0F3D2E]/10">
                  <ResilientImage
                    src={tour.media[0]?.url || ''}
                    alt={tour.title}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    fallbackTitle={tour.code}
                  />
                </div>

                {previewStrip.length > 0 && (
                  <div className="grid grid-cols-3 gap-1.5 px-4 pt-3 sm:px-5 sm:pt-3.5">
                    {previewStrip.map((thumb) => (
                      <div
                        key={thumb.id}
                        className="aspect-[4/3] rounded-md overflow-hidden bg-[#F7F5EF] border border-[#E4DFD3]/80"
                      >
                        <ResilientImage
                          src={thumb.url}
                          alt={thumb.caption}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-4 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#5C645E]">
                      <span className="font-mono font-medium text-[#8C6D2B]">{tour.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {tour.nights}박 {tour.days}일
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{tour.holes}홀</span>
                      <span aria-hidden="true">·</span>
                      <span>{tour.groupSize}인 1조</span>
                    </div>
                    <h3 className="text-lg font-bold text-[#1F2421] mt-1.5 group-hover:text-[#0F3D2E] transition-colors">
                      {tour.title}
                    </h3>
                    <p className="text-xs text-[#5C645E] mt-1 line-clamp-2">
                      {tour.subtitle}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#E4DFD3] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[11px] text-[#5C645E]">
                        {user.grade === 'partner' ? '파트너 B2B가' : '회원 판매가'} (4인 기준)
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-xl font-bold text-[#0F3D2E] font-mono tabular-nums">
                          {formatUsd(tour.pricing.displayPriceUsdCents)}
                        </span>
                        {tour.pricing.retailPriceUsdCents &&
                          tour.pricing.retailPriceUsdCents >
                            tour.pricing.displayPriceUsdCents && (
                            <span className="text-xs text-[#5C645E] line-through font-mono tabular-nums">
                              {formatUsd(tour.pricing.retailPriceUsdCents)}
                            </span>
                          )}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F3D2E] whitespace-nowrap">
                      상세보기
                      <ChevronRight className="w-4 h-4 text-[#C9A55C]" />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. Direct Operation Infrastructure Showcase */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="font-serif-accent text-xs tracking-widest text-[#8C6D2B] uppercase">
              Direct Operation Infrastructure
            </div>
            <h2 className="text-xl font-bold text-[#0F3D2E] mt-0.5">
              현지 직영 인프라 &amp; 라운딩 환경
            </h2>
          </div>
          {featured && (
            <button
              type="button"
              onClick={() => onNavigate({ name: 'tour', tourId: featured.id })}
              className="text-xs font-semibold text-[#0F3D2E] hover:text-[#2F7A4F] whitespace-nowrap shrink-0 min-h-[36px] px-1"
            >
              구성 자세히 →
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {INFRASTRUCTURE_HIGHLIGHTS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (featured) onNavigate({ name: 'tour', tourId: featured.id });
              }}
              className="group text-left rounded-xl bg-white border border-[#E4DFD3] overflow-hidden hover:border-[#0F3D2E] transition-colors flex flex-col"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#0F3D2E]/10">
                <ResilientImage
                  src={item.imageUrl}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>
              <div className="p-3 sm:p-4 space-y-1 flex-1">
                <div className="font-mono text-[10px] tracking-wider text-[#8C6D2B] uppercase">
                  {item.eyebrow}
                </div>
                <h3 className="text-xs sm:text-sm font-bold text-[#0F3D2E] leading-snug">
                  {item.title}
                </h3>
                <p className="text-[11px] sm:text-xs text-[#5C645E] leading-relaxed">
                  {item.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 4. Recent Notices (Top 3) */}
      <section className="rounded-xl bg-white border border-[#E4DFD3] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#E4DFD3]">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#C9A55C]" />
            <h2 className="text-base font-bold text-[#0F3D2E]">
              라운지 주요 공지사항
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'notice' })}
            className="text-xs font-semibold text-[#0F3D2E] hover:text-[#2F7A4F] min-h-[36px] px-1"
          >
            전체 공지 →
          </button>
        </div>

        <div className="divide-y divide-[#E4DFD3]">
          {topNotices.map((notice) => (
            <button
              key={notice.id}
              type="button"
              onClick={() => onNavigate({ name: 'notice' })}
              className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#F7F5EF]/50 px-2 -mx-2 rounded-lg transition-colors"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 text-xs text-[#5C645E]">
                  <span className="font-semibold text-[#8C6D2B]">{notice.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDateKo(notice.createdAt)}</span>
                  {notice.isPinned && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#0F3D2E] font-medium">고정</span>
                    </>
                  )}
                </div>
                <div className="text-sm font-semibold text-[#1F2421] truncate">
                  {notice.title}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#5C645E] shrink-0" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

