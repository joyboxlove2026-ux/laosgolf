import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  Shield,
} from 'lucide-react';
import type { SafeUser } from '../server/types.ts';
import { apiRequest, setStoredToken } from '../lib/api.ts';
import { BrandMark } from '../components/BrandMark.tsx';
import { KakaoInquiryModal } from '../components/ShellLayout.tsx';
import { ResilientImage } from '../components/ResilientImage.tsx';

type AuthScreen = 'login' | 'join' | 'forgot';

interface AuthGateProps {
  onAuthenticated: (user: SafeUser) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ onAuthenticated }) => {
  const [screen, setScreen] = useState<AuthScreen>('login');

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keepLoggedIn, setKeepLoggedIn] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Join state
  const [joinForm, setJoinForm] = useState({
    name: '',
    phone: '',
    email: '',
    kakaoId: '',
    company: '',
    inviteCode: '',
    password: '',
    agreed: false,
  });
  const [inviteCheck, setInviteCheck] = useState<{
    checked: boolean;
    valid: boolean;
    message: string;
  } | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Forgot password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMsg, setForgotMsg] = useState<string | null>(null);

  const doLogin = async (loginEmail: string, loginPassword: string) => {
    setLoginError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: SafeUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword, keepLoggedIn }),
      });
      setStoredToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : '로그인에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    return doLogin(email, password);
  };

  // 체험 계정: 입력란을 채우고 즉시 로그인
  const fillDemoAccount = (demoEmail: string, demoPw: string) => {
    setEmail(demoEmail);
    setPassword(demoPw);
    return doLogin(demoEmail, demoPw);
  };

  const handleValidateInvite = async () => {
    if (!joinForm.inviteCode.trim()) return;
    setJoinError(null);
    try {
      const res = await apiRequest<{ valid: boolean; label: string }>(
        '/api/auth/validate-invite',
        {
          method: 'POST',
          body: JSON.stringify({ code: joinForm.inviteCode }),
        }
      );
      setInviteCheck({ checked: true, valid: true, message: res.label });
    } catch (err) {
      setInviteCheck({
        checked: true,
        valid: false,
        message: err instanceof Error ? err.message : '유효하지 않은 코드입니다.',
      });
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    if (!joinForm.agreed) {
      setJoinError('폐쇄몰 회원 약관 및 가격 비공개 원칙에 동의해 주세요.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: SafeUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(joinForm),
      });
      setStoredToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : '가입 신청에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setForgotMsg(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setForgotMsg(res.message);
    } catch (err) {
      setForgotMsg(err instanceof Error ? err.message : '요청 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 sm:p-6 overflow-hidden">
      {/* Full-bleed Golf Course Backdrop + Deep Green 40% Overlay */}
      <ResilientImage
        src="/src/assets/images/hero_vientiane_golf_1796726140695.jpg"
        alt="비엔티안 챔피언십 골프 코스"
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div className="absolute inset-0 bg-[#0F3D2E]/60 backdrop-blur-[2px]" />

      {/* Centered Card */}
      <div className="relative z-10 w-full max-w-md rounded-xl bg-white/97 border border-[#E4DFD3] p-6 sm:p-8 text-[#1F2421]">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center pb-6 border-b border-[#E4DFD3]">
          <BrandMark className="w-11 h-11 mb-3" />
          <div className="font-serif-accent text-xs tracking-[0.2em] text-[#8C6D2B] uppercase">
            Private Members Lounge
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F3D2E] mt-1 tracking-tight">
            그린 디스커버리
          </h1>
          <p className="text-xs text-[#5C645E] mt-1">
            인트라 그룹 · 라오스 비엔티안 골프 회원 전용 라운지
          </p>
        </div>

        {screen === 'login' && (
          <form onSubmit={handleLogin} className="pt-6 space-y-4">
            {loginError && (
              <div className="flex items-start gap-2.5 rounded-lg border border-[#B4463C]/35 bg-[#B4463C]/8 p-3 text-xs text-[#B4463C]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-[#1F2421] mb-1.5">
                이메일
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E4DFD3] bg-[#F7F5EF]/50 text-sm focus:bg-white focus:border-[#0F3D2E] transition-colors"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-[#1F2421] mb-1.5">
                비밀번호
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="비밀번호를 입력하세요"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E4DFD3] bg-[#F7F5EF]/50 text-sm focus:bg-white focus:border-[#0F3D2E] transition-colors"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 text-[#5C645E] cursor-pointer select-none min-h-[40px]">
                <input
                  type="checkbox"
                  checked={keepLoggedIn}
                  onChange={(e) => setKeepLoggedIn(e.target.checked)}
                  className="w-4 h-4 accent-[#0F3D2E] rounded"
                />
                <span>로그인 유지 (30일)</span>
              </label>
              <button
                type="button"
                onClick={() => setScreen('forgot')}
                className="text-[#5C645E] hover:text-[#0F3D2E] min-h-[40px] px-1"
              >
                비밀번호 찾기
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4 text-[#C9A55C]" />
              {loading ? '확인 중...' : '회원 로그인'}
            </button>

            <div className="pt-2 flex items-center justify-between text-xs border-t border-[#E4DFD3]">
              <span className="text-[#5C645E]">초대코드를 받으셨나요?</span>
              <button
                type="button"
                onClick={() => setScreen('join')}
                className="min-h-[40px] px-2 font-semibold text-[#0F3D2E] hover:text-[#2F7A4F]"
              >
                회원 가입 신청 →
              </button>
            </div>

            {/* Quick Test Accounts for seamless evaluation across all 4 grades */}
            <div className="rounded-xl border border-[#E4DFD3] bg-[#F7F5EF] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#5C645E]">
                <span className="flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-[#C9A55C]" />
                  등급별 체험 계정 바로 입력
                </span>
                <span>클릭 후 로그인</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => fillDemoAccount('member@greendiscovery.kr', 'golf1234!')}
                  className="min-h-[40px] px-2.5 rounded-lg border border-[#E4DFD3] bg-white text-xs font-medium text-[#1F2421] hover:border-[#0F3D2E] text-left transition-colors"
                >
                  일반 회원 <span className="text-[#5C645E]">(판매가)</span>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemoAccount('partner@greendiscovery.kr', 'golf1234!')}
                  className="min-h-[40px] px-2.5 rounded-lg border border-[#E4DFD3] bg-white text-xs font-medium text-[#1F2421] hover:border-[#0F3D2E] text-left transition-colors"
                >
                  파트너 <span className="text-[#8C6D2B]">(B2B가)</span>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemoAccount('admin@greendiscovery.kr', 'admin1234!')}
                  className="min-h-[40px] px-2.5 rounded-lg border border-[#E4DFD3] bg-white text-xs font-medium text-[#1F2421] hover:border-[#0F3D2E] text-left transition-colors"
                >
                  관리자 <span className="text-[#2F7A4F]">(전체관리)</span>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemoAccount('pending@greendiscovery.kr', 'golf1234!')}
                  className="min-h-[40px] px-2.5 rounded-lg border border-[#E4DFD3] bg-white text-xs font-medium text-[#1F2421] hover:border-[#0F3D2E] text-left transition-colors"
                >
                  승인 대기 <span className="text-[#5C645E]">(대기화면)</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {screen === 'join' && (
          <form onSubmit={handleJoin} className="pt-5 space-y-3">
            <div className="flex items-center justify-between pb-1">
              <button
                type="button"
                onClick={() => setScreen('login')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5C645E] hover:text-[#0F3D2E] min-h-[36px]"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> 로그인으로
              </button>
              <span className="text-xs font-semibold text-[#0F3D2E]">회원 가입 신청</span>
            </div>

            {joinError && (
              <div className="flex items-start gap-2 rounded-lg border border-[#B4463C]/35 bg-[#B4463C]/8 p-3 text-xs text-[#B4463C]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{joinError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1">
                초대코드 <span className="text-[#B4463C]">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={joinForm.inviteCode}
                  onChange={(e) => {
                    setJoinForm({ ...joinForm, inviteCode: e.target.value.toUpperCase() });
                    setInviteCheck(null);
                  }}
                  placeholder="예: GD-VIP-2026 또는 PARTNER-KR01"
                  className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] bg-[#F7F5EF]/50 text-sm font-mono uppercase focus:bg-white focus:border-[#0F3D2E]"
                />
                <button
                  type="button"
                  onClick={handleValidateInvite}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[#0F3D2E] text-xs font-semibold text-[#0F3D2E] hover:bg-[#0F3D2E] hover:text-white whitespace-nowrap shrink-0 transition-colors"
                >
                  코드 확인
                </button>
              </div>
              {inviteCheck && (
                <p
                  className={`mt-1 text-xs flex items-center gap-1 ${
                    inviteCheck.valid ? 'text-[#2F7A4F]' : 'text-[#B4463C]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {inviteCheck.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold mb-1">성함 *</label>
                <input
                  type="text"
                  required
                  value={joinForm.name}
                  onChange={(e) => setJoinForm({ ...joinForm, name: e.target.value })}
                  placeholder="홍길동"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">휴대폰 *</label>
                <input
                  type="tel"
                  required
                  value={joinForm.phone}
                  onChange={(e) => setJoinForm({ ...joinForm, phone: e.target.value })}
                  placeholder="010-0000-0000"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">이메일 *</label>
              <input
                type="email"
                required
                value={joinForm.email}
                onChange={(e) => setJoinForm({ ...joinForm, email: e.target.value })}
                placeholder="golf@example.com"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold mb-1">카카오톡 ID</label>
                <input
                  type="text"
                  value={joinForm.kakaoId}
                  onChange={(e) => setJoinForm({ ...joinForm, kakaoId: e.target.value })}
                  placeholder="카톡 ID"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">소속 (동호회/여행사)</label>
                <input
                  type="text"
                  value={joinForm.company}
                  onChange={(e) => setJoinForm({ ...joinForm, company: e.target.value })}
                  placeholder="개인 또는 소속명"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">비밀번호 (6자 이상) *</label>
              <input
                type="password"
                required
                minLength={6}
                value={joinForm.password}
                onChange={(e) => setJoinForm({ ...joinForm, password: e.target.value })}
                placeholder="비밀번호 설정"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4DFD3] text-sm"
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-[#5C645E] cursor-pointer py-1">
              <input
                type="checkbox"
                checked={joinForm.agreed}
                onChange={(e) => setJoinForm({ ...joinForm, agreed: e.target.checked })}
                className="w-4 h-4 mt-0.5 accent-[#0F3D2E]"
              />
              <span>
                회원 전용 폐쇄몰 가격 및 견적 정보를 외부에 공개하지 않으며, 관리자 승인 후 이용 가능함에 동의합니다.
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] disabled:opacity-60 transition-colors"
            >
              {loading ? '신청 접수 중...' : '가입 승인 신청하기'}
            </button>
          </form>
        )}

        {screen === 'forgot' && (
          <form onSubmit={handleForgot} className="pt-6 space-y-4">
            <button
              type="button"
              onClick={() => {
                setScreen('login');
                setForgotMsg(null);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#5C645E] hover:text-[#0F3D2E]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> 로그인으로 돌아가기
            </button>

            <div>
              <h2 className="text-base font-bold text-[#0F3D2E]">비밀번호 재설정</h2>
              <p className="text-xs text-[#5C645E] mt-1">
                가입 시 등록한 이메일 주소를 입력하시면 재설정 안내를 보내드립니다.
              </p>
            </div>

            {forgotMsg && (
              <div className="rounded-xl border border-[#2F7A4F]/30 bg-[#2F7A4F]/10 p-3 text-xs text-[#0F3D2E] leading-relaxed">
                {forgotMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1.5">등록된 이메일</label>
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E4DFD3] text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4 text-[#C9A55C]" />
              재설정 안내 받기
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-[11px] text-[#5C645E]">
          승인된 회원 전용 서비스입니다 · 검색엔진 비공개 운영
        </p>
      </div>
    </div>
  );
};

export const PendingApprovalPage: React.FC<{
  user: SafeUser;
  onLogout: () => void;
}> = ({ user, onLogout }) => {
  const [inquiryOpen, setInquiryOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F7F5EF] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg rounded-xl bg-white border border-[#E4DFD3] p-6 sm:p-8">
        <div className="flex items-center justify-between pb-5 border-b border-[#E4DFD3]">
          <div className="flex items-center gap-2.5">
            <BrandMark className="w-9 h-9" />
            <div>
              <div className="text-sm font-bold text-[#0F3D2E]">그린 디스커버리</div>
              <div className="text-[11px] text-[#5C645E]">회원 승인 대기 안내</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-[#E4DFD3] text-xs font-medium text-[#5C645E] hover:text-[#1F2421]"
          >
            <LogOut className="w-3.5 h-3.5" />
            로그아웃
          </button>
        </div>

        <div className="py-8 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#C9A55C]/15 border border-[#C9A55C]/40 flex items-center justify-center text-[#8C6D2B]">
            <Clock className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-[#0F3D2E]">
            관리자 승인 확인 중입니다
          </h1>
          <p className="text-sm text-[#5C645E] leading-relaxed max-w-md mx-auto">
            본 라운지는 가격 비공개 폐쇄몰로 운영되며, 운영팀 확인 후 승인되면
            비엔티안 골프 패키지 요금 열람 및 예약 신청이 즉시 가능해집니다.
          </p>
        </div>

        <div className="rounded-xl border border-[#E4DFD3] bg-[#F7F5EF]/60 p-4 space-y-2 text-xs">
          <div className="flex justify-between py-1">
            <span className="text-[#5C645E]">신청자</span>
            <span className="font-semibold text-[#1F2421]">{user.name}</span>
          </div>
          <div className="flex justify-between py-1 border-t border-[#E4DFD3]">
            <span className="text-[#5C645E]">이메일</span>
            <span className="font-mono text-[#1F2421]">{user.email}</span>
          </div>
          <div className="flex justify-between py-1 border-t border-[#E4DFD3]">
            <span className="text-[#5C645E]">소속</span>
            <span className="text-[#1F2421]">{user.company || '개인'}</span>
          </div>
          <div className="flex justify-between py-1 border-t border-[#E4DFD3]">
            <span className="text-[#5C645E]">현재 상태</span>
            <span className="font-semibold text-[#8C6D2B]">승인 대기 중</span>
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => setInquiryOpen(true)}
            className="flex-1 min-h-[48px] rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4 text-[#C9A55C]" />
            카카오톡 빠른 승인 문의
          </button>
        </div>
      </div>

      <KakaoInquiryModal open={inquiryOpen} onClose={() => setInquiryOpen(false)} />
    </div>
  );
};
