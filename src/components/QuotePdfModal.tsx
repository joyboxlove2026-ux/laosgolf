import React from 'react';
import { Printer, X } from 'lucide-react';
import type { BookingRecord } from '../server/types.ts';
import { formatDateKo, formatKrwApprox, formatUsd } from '../lib/format.ts';
import { BrandMark } from './BrandMark.tsx';

interface QuotePdfModalProps {
  booking: BookingRecord | null;
  onClose: () => void;
}

export const QuotePdfModal: React.FC<QuotePdfModalProps> = ({ booking, onClose }) => {
  if (!booking) return null;

  const activeAmount = booking.finalUsdCents ?? booking.estimateUsdCents;
  const isConfirmedAmount = booking.finalUsdCents !== null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white rounded-xl border border-[#E4DFD3] overflow-hidden print-only-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Bar (hidden when printing) */}
        <div className="px-5 py-3.5 bg-[#0F3D2E] text-white flex items-center justify-between gap-4 no-print">
          <div className="text-sm font-semibold">
            {isConfirmedAmount ? '확정 견적서' : '예상 견적서'} · {booking.bookingNumber}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] px-4 rounded-lg bg-[#C9A55C] text-[#0F3D2E] text-xs font-bold hover:bg-[#D5B570] flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4" />
              PDF 저장 / 인쇄
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] rounded-lg text-white/80 hover:text-white flex items-center justify-center"
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Quotation Document */}
        <div className="p-6 sm:p-10 space-y-6 text-[#1F2421] bg-white">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b-2 border-[#0F3D2E]">
            <div className="flex items-center gap-3">
              <BrandMark className="w-11 h-11" />
              <div>
                <div className="font-serif-accent text-xs tracking-[0.18em] text-[#8C6D2B] uppercase">
                  Intra Group · Green Discovery
                </div>
                <h2 className="text-xl font-bold text-[#0F3D2E]">
                  비엔티안 골프 패키지 {isConfirmedAmount ? '확정 견적서' : '예상 견적서'}
                </h2>
              </div>
            </div>
            <div className="text-xs text-[#5C645E] sm:text-right space-y-0.5 font-mono">
              <div>견적 코드: {booking.tourCode}</div>
              <div>예약 번호: {booking.bookingNumber}</div>
              <div>발행일: {formatDateKo(booking.updatedAt)}</div>
            </div>
          </div>

          {/* Client & Trip Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-xl border border-[#E4DFD3] bg-[#F7F5EF]/60 p-4 text-xs">
            <div>
              <div className="text-[#5C645E]">수신 / 고객명</div>
              <div className="font-bold text-[#0F3D2E] mt-1">{booking.clientName}</div>
            </div>
            <div>
              <div className="text-[#5C645E]">소속 / 신청자</div>
              <div className="font-semibold mt-1">
                {booking.userCompany} · {booking.userName}
              </div>
            </div>
            <div>
              <div className="text-[#5C645E]">출발 예정일</div>
              <div className="font-semibold font-mono mt-1">{formatDateKo(booking.startDate)}</div>
            </div>
            <div>
              <div className="text-[#5C645E]">인원 · 호텔</div>
              <div className="font-semibold mt-1">
                {booking.people}인 · {booking.hotelGrade === '4.5star' ? '4.5성 트윈' : '4성 트윈'}
              </div>
            </div>
          </div>

          {/* Itemized Breakdown */}
          <div>
            <h3 className="text-sm font-bold text-[#0F3D2E] mb-2.5">
              상세 산출 내역 ({booking.tourTitle})
            </h3>
            <table className="w-full text-sm border-collapse border-t border-b border-[#E4DFD3]">
              <thead>
                <tr className="border-b border-[#E4DFD3] text-xs text-[#5C645E] bg-[#F7F5EF]/50">
                  <th className="py-2.5 px-3 text-left font-semibold">항목</th>
                  <th className="py-2.5 px-3 text-right font-semibold">금액 (USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DFD3]">
                {booking.breakdown.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-3 text-[#1F2421]">{item.label}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1F2421]">
                      {formatUsd(item.amountUsdCents)}
                    </td>
                  </tr>
                ))}
                {isConfirmedAmount && booking.finalUsdCents !== booking.estimateUsdCents && (
                  <tr>
                    <td className="py-2.5 px-3 text-[#2F7A4F] font-medium">
                      운영팀 최종 확정 조정
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#2F7A4F]">
                      {formatUsd((booking.finalUsdCents ?? 0) - booking.estimateUsdCents)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Total Box */}
          <div className="rounded-xl border border-[#0F3D2E] bg-[#0F3D2E] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-[#E5D4AD]">
                {isConfirmedAmount ? '최종 확정 합계 (USD)' : '예상 합계 (확정 전)'}
              </div>
              <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums mt-0.5">
                {formatUsd(activeAmount)}
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-xs text-[#E5D4AD]">
                원화 환산 참고 (송금환율 {booking.exchangeRateKrw.toLocaleString()}원 기준)
              </div>
              <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                약 {formatKrwApprox(activeAmount, booking.exchangeRateKrw)}
              </div>
            </div>
          </div>

          {/* Inclusions & Policy */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#5C645E] pt-2">
            <div className="rounded-xl border border-[#E4DFD3] p-4 space-y-1.5">
              <div className="font-bold text-[#0F3D2E]">포함 · 특기사항</div>
              <p>• 호텔 조식, 전용 미니밴, 현지 가이드, 그린피·캐디피·카트비, 전통안마 1.5H 포함</p>
              <p>• No Option · No Shopping 상품으로 강제 쇼핑·옵션 없음</p>
              <p>• 3라운드 희망 코스: {booking.thirdRoundCourse}</p>
            </div>
            <div className="rounded-xl border border-[#E4DFD3] p-4 space-y-1.5">
              <div className="font-bold text-[#0F3D2E]">입금 및 현지 지불 안내</div>
              <p>• 송금 계좌: 확정 안내 시 지정 계좌로 네이버 송금환율 기준 입금</p>
              <p>• 현지 매너팁(직접 지불): 기사·가이드 1일 $10 / 캐디 30~35만 킵($14~$15)</p>
              {booking.adminMemo && (
                <p className="text-[#0F3D2E] font-medium pt-1">• 담당자 메모: {booking.adminMemo}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
