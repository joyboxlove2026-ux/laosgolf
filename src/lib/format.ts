import type { BookingStatus, UserGrade } from '../server/types.ts';

export function formatUsd(cents: number): string {
  const dollars = cents / 100;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(dollars);
}

export function formatKrwApprox(cents: number, rateKrw = 1412): string {
  const krw = Math.round((cents / 100) * rateKrw);
  return `${new Intl.NumberFormat('ko-KR').format(krw)}원`;
}

export function formatDateKo(isoOrDate: string): string {
  if (!isoOrDate) return '-';
  const d = new Date(isoOrDate.includes('T') ? isoOrDate : `${isoOrDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')} (${weekdays[d.getDay()]})`;
}

export function formatGradeKo(grade: UserGrade): string {
  switch (grade) {
    case 'member':
      return '일반 회원';
    case 'partner':
      return '파트너';
    case 'admin':
      return '관리자';
    case 'pending':
      return '승인 대기';
    case 'blocked':
      return '이용 정지';
  }
}

export function formatBookingStatusKo(status: BookingStatus): {
  label: string;
  colorClass: string;
  dotColor: string;
} {
  switch (status) {
    case 'requested':
      return {
        label: '예약 신청',
        colorClass: 'text-[#8C6D2B] bg-[#C9A55C]/12 border-[#C9A55C]/35',
        dotColor: '#C9A55C',
      };
    case 'confirmed':
      return {
        label: '예약 확정 · 입금대기',
        colorClass: 'text-[#1E5C3A] bg-[#2F7A4F]/10 border-[#2F7A4F]/30',
        dotColor: '#2F7A4F',
      };
    case 'paid':
      return {
        label: '입금 완료',
        colorClass: 'text-[#0F3D2E] bg-[#0F3D2E]/10 border-[#0F3D2E]/30',
        dotColor: '#0F3D2E',
      };
    case 'completed':
      return {
        label: '출발 완료',
        colorClass: 'text-[#4A5550] bg-[#1F2421]/6 border-[#1F2421]/15',
        dotColor: '#4A5550',
      };
    case 'cancelled':
      return {
        label: '취소됨',
        colorClass: 'text-[#B4463C] bg-[#B4463C]/10 border-[#B4463C]/30',
        dotColor: '#B4463C',
      };
  }
}
