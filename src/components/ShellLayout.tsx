import React, { useState } from 'react';
import {
  Bell,
  CalendarCheck,
  Check,
  Compass,
  Copy,
  LogOut,
  MessageCircle,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { SafeUser } from '../server/types.ts';
import { formatGradeKo } from '../lib/format.ts';
import { BrandMark } from './BrandMark.tsx';

export type AppRoute =
  | { name: 'home' }
  | { name: 'tour'; tourId: string }
  | { name: 'book'; tourId: string }
  | { name: 'bookings' }
  | { name: 'profile' }
  | { name: 'notice' }
  | { name: 'community' }
  | { name: 'admin'; tab?: string };

interface ShellLayoutProps {
  user: SafeUser;
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const KakaoInquiryModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const [copied, setCopied] = useState<string | null>(null);

  if (!open) return null;

  const copyText = (label: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopied(label);
    setTimeout(() => setCopied(null), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-white border border-[#E4DFD3] p-6 text-[#1F2421]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E4DFD3]">
          <div>
            <p className="font-serif-accent text-xs tracking-widest text-[#C9A55C] uppercase">
              Concierge Desk
            </p>
            <h3 className="text-lg font-bold text-[#0F3D2E] mt-0.5">
              운영팀 1:1 전담 상담 안내
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5C645E] hover:bg-[#F7F5EF] transition-colors"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-5 space-y-3 text-sm">
          <p className="text-[#5C645E] leading-relaxed">
            일정 맞춤 조율, 3인·5인 조 편성, 현지 티타임 긴급 확인 및 입금 문의는
            비엔티안 직영 전담 매니저에게 바로 연결됩니다.
          </p>

          <div className="rounded-xl border border-[#E4DFD3] bg-[#F7F5EF]/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[#5C645E]">카카오톡 공식 상담 ID</div>
                <div className="font-mono font-semibold text-[#0F3D2E] mt-0.5">
                  intragroup_laos
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyText('kakao', 'intragroup_laos')}
                className="min-h-[40px] px-3 rounded-lg border border-[#E4DFD3] bg-white text-xs font-semibold text-[#0F3D2E] hover:border-[#0F3D2E] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                {copied === 'kakao' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#2F7A4F]" /> 복사됨
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> ID 복사
                  </>
                )}
              </button>
            </div>

            <div className="border-t border-[#E4DFD3] pt-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[#5C645E]">현지 직통 / WhatsApp</div>
                <div className="font-mono font-semibold text-[#0F3D2E] mt-0.5">
                  +856-20-5551-0392
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyText('wa', '+856-20-5551-0392')}
                className="min-h-[40px] px-3 rounded-lg border border-[#E4DFD3] bg-white text-xs font-semibold text-[#0F3D2E] hover:border-[#0F3D2E] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                {copied === 'wa' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#2F7A4F]" /> 복사됨
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> 번호 복사
                  </>
                )}
              </button>
            </div>
          </div>

          <p className="text-xs text-[#5C645E]">
            상담 시간: 평일 · 토요일 09:00 ~ 19:00 (한국시간 기준)
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] transition-colors"
        >
          확인
        </button>
      </div>
    </div>
  );
};

export const ShellLayout: React.FC<ShellLayoutProps> = ({
  user,
  route,
  onNavigate,
  onLogout,
  children,
}) => {
  const [inquiryOpen, setInquiryOpen] = useState(false);

  const isNavActive = (target: AppRoute['name']) => {
    if (target === 'home' && (route.name === 'home' || route.name === 'tour' || route.name === 'book')) {
      return true;
    }
    return route.name === target;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F5EF] text-[#1F2421]">
      {/* Top Bar Contract: Zone 1 Brand — Zone 2 4~5 links — Zone 3 Primary Action */}
      <header className="sticky top-0 z-40 bg-[#0F3D2E] text-[#F7F5EF] border-b border-[#C9A55C]/25 no-print">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-12 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 focus-visible:outline-[#C9A55C]"
          >
            <BrandMark light className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            <span className="text-sm sm:text-lg font-bold tracking-tight text-[#F7F5EF] whitespace-nowrap">
              그린 디스커버리
            </span>
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            <button
              type="button"
              onClick={() => onNavigate({ name: 'home' })}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isNavActive('home')
                  ? 'border-[#C9A55C] text-[#F7F5EF]'
                  : 'border-transparent text-[#F7F5EF]/75 hover:text-[#F7F5EF]'
              }`}
            >
              패키지 라운지
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'bookings' })}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isNavActive('bookings')
                  ? 'border-[#C9A55C] text-[#F7F5EF]'
                  : 'border-transparent text-[#F7F5EF]/75 hover:text-[#F7F5EF]'
              }`}
            >
              내 예약
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'community' })}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isNavActive('community')
                  ? 'border-[#C9A55C] text-[#F7F5EF]'
                  : 'border-transparent text-[#F7F5EF]/75 hover:text-[#F7F5EF]'
              }`}
            >
              동문 커뮤니티
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'notice' })}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isNavActive('notice')
                  ? 'border-[#C9A55C] text-[#F7F5EF]'
                  : 'border-transparent text-[#F7F5EF]/75 hover:text-[#F7F5EF]'
              }`}
            >
              공지사항
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'profile' })}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isNavActive('profile')
                  ? 'border-[#C9A55C] text-[#F7F5EF]'
                  : 'border-transparent text-[#F7F5EF]/75 hover:text-[#F7F5EF]'
              }`}
            >
              내 정보
            </button>
            {user.grade === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate({ name: 'admin', tab: 'dashboard' })}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  isNavActive('admin')
                    ? 'border-[#C9A55C] text-[#C9A55C]'
                    : 'border-transparent text-[#E5D4AD] hover:text-[#C9A55C]'
                }`}
              >
                관리자 콘솔
              </button>
            )}
          </nav>

          {/* Zone 3: Concierge + Logout */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setInquiryOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 rounded-lg border border-[#C9A55C]/50 text-xs font-semibold text-[#E5D4AD] hover:bg-[#C9A55C]/15 transition-colors whitespace-nowrap shrink-0"
              aria-label="카카오톡 문의"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">문의</span>
              <span className="hidden sm:inline">하기</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1.5 min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 rounded-lg bg-[#C9A55C] text-[#0F3D2E] text-xs font-bold hover:bg-[#D5B570] transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>로그아웃</span>
            </button>
          </div>
        </div>
      </header>

      {/* Member Identity Line (scrolls naturally so mobile sticky stays <= 15%) */}
      <div className="bg-white border-b border-[#E4DFD3] no-print">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-1.5 sm:gap-2 text-[#1F2421] min-w-0">
            <span className="font-semibold text-[#0F3D2E] truncate">{user.name} 회원님</span>
            <span aria-hidden="true" className="text-[#C9A55C] shrink-0">·</span>
            <span className="font-semibold text-[#8C6D2B] whitespace-nowrap shrink-0">
              {formatGradeKo(user.grade)}
            </span>
            {user.company && (
              <>
                <span aria-hidden="true" className="hidden sm:inline text-[#C9A55C]">·</span>
                <span className="hidden sm:inline text-[#5C645E] truncate">{user.company}</span>
              </>
            )}
          </div>
          <div className="text-[11px] sm:text-xs text-[#5C645E] whitespace-nowrap shrink-0">
            <span className="sm:hidden">네이버 송금환율 기준</span>
            <span className="hidden sm:inline">송금환율 기준: 네이버 전신환 매도율</span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 pb-24 md:pb-12">{children}</main>

      {/* Quiet Editorial Footer */}
      <footer className="hidden md:block border-t border-[#E4DFD3] bg-white py-8 text-xs text-[#5C645E] no-print">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-semibold text-[#0F3D2E]">
              인트라 그룹 · 그린 디스커버리 (INTRA GROUP | GREEN DISCOVERY)
            </div>
            <div>
              승인된 회원 및 협력 파트너 전용 폐쇄몰 · 외부 가격 공유 및 무단 배포를 금합니다.
            </div>
          </div>
          <div className="flex items-center gap-5 whitespace-nowrap">
            <button
              type="button"
              onClick={() => setInquiryOpen(true)}
              className="text-[#0F3D2E] font-medium hover:underline"
            >
              카카오톡 전담 문의
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'notice' })}
              className="hover:text-[#0F3D2E]"
            >
              환율·운영 공지
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (hidden on tour detail/booking when sticky CTA takes priority) */}
      {route.name !== 'tour' && route.name !== 'book' && (
        <nav
          aria-label="모바일 하단 메뉴"
          className={`md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-[#E4DFD3] grid ${
            user.grade === 'admin' ? 'grid-cols-5' : 'grid-cols-4'
          } items-center no-print`}
        >
          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
              isNavActive('home') ? 'text-[#0F3D2E] font-bold' : 'text-[#5C645E]'
            }`}
          >
            <Compass className="w-5 h-5" />
            <span>라운지</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'bookings' })}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
              isNavActive('bookings') ? 'text-[#0F3D2E] font-bold' : 'text-[#5C645E]'
            }`}
          >
            <CalendarCheck className="w-5 h-5" />
            <span>내 예약</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'notice' })}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
              isNavActive('notice') ? 'text-[#0F3D2E] font-bold' : 'text-[#5C645E]'
            }`}
          >
            <Bell className="w-5 h-5" />
            <span>공지</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'profile' })}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
              isNavActive('profile') ? 'text-[#0F3D2E] font-bold' : 'text-[#5C645E]'
            }`}
          >
            <User className="w-5 h-5" />
            <span>내 정보</span>
          </button>
          {user.grade === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate({ name: 'admin', tab: 'dashboard' })}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
                isNavActive('admin') ? 'text-[#0F3D2E] font-bold' : 'text-[#5C645E]'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
              <span>관리자</span>
            </button>
          )}
        </nav>
      )}

      <KakaoInquiryModal open={inquiryOpen} onClose={() => setInquiryOpen(false)} />
    </div>
  );
};
