import React, { useCallback, useEffect, useState } from 'react';
import type { BookingRecord, NoticeRecord, SafeUser, TourClientView } from './server/types.ts';
import { apiRequest, setStoredToken } from './lib/api.ts';
import { type AppRoute, ShellLayout } from './components/ShellLayout.tsx';
import { AuthGate, PendingApprovalPage } from './pages/AuthPages.tsx';
import { MemberHomePage } from './pages/MemberHomePage.tsx';
import { TourDetailPage } from './pages/TourDetailPage.tsx';
import { BookingPage } from './pages/BookingPage.tsx';
import { MyBookingsPage, NoticePage, ProfilePage } from './pages/MemberSubPages.tsx';
import { AdminConsolePage } from './pages/AdminConsolePage.tsx';

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<SafeUser | null>(null);
  const [route, setRoute] = useState<AppRoute>({ name: 'home' });

  const [tours, setTours] = useState<TourClientView[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [notices, setNotices] = useState<NoticeRecord[]>([]);
  const [dataError, setDataError] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const loadMemberData = useCallback(async () => {
    setDataError(null);
    try {
      const [toursRes, bookingsRes, noticesRes] = await Promise.all([
        apiRequest<{ tours: TourClientView[] }>('/api/tours'),
        apiRequest<{ bookings: BookingRecord[] }>('/api/bookings'),
        apiRequest<{ notices: NoticeRecord[] }>('/api/notices'),
      ]);
      setTours(toursRes.tours);
      setBookings(bookingsRes.bookings);
      setNotices(noticesRes.notices);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : '데이터를 불러오는 중 오류가 발생했습니다.'
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<{ user: SafeUser | null }>('/api/auth/me')
      .then((res) => {
        if (!active) return;
        setUser(res.user);
        setAuthLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user && user.grade !== 'pending' && user.grade !== 'blocked') {
      loadMemberData();
    }
  }, [user, loadMemberData]);

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setStoredToken(null);
    setUser(null);
    setTours([]);
    setBookings([]);
    setNotices([]);
    setRoute({ name: 'home' });
  };

  const navigate = (next: AppRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7F5EF] flex items-center justify-center text-sm text-[#0F3D2E] font-medium">
        회원 라운지 보안 세션을 확인하고 있습니다...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        onAuthenticated={(loggedInUser) => {
          setUser(loggedInUser);
          setRoute({ name: 'home' });
        }}
      />
    );
  }

  if (user.grade === 'pending') {
    return <PendingApprovalPage user={user} onLogout={handleLogout} />;
  }

  const activeTour =
    (route.name === 'tour' || route.name === 'book')
      ? tours.find((t) => t.id === route.tourId) || tours[0]
      : undefined;

  const quotaBanner = quotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  return (
    <>
      {quotaBanner}
      <ShellLayout user={user} route={route} onNavigate={navigate} onLogout={handleLogout}>
      {dataError && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
          <div className="rounded-xl border border-[#B4463C]/40 bg-[#B4463C]/10 p-3 text-xs text-[#B4463C]">
            {dataError}
          </div>
        </div>
      )}

      {route.name === 'home' && (
        <MemberHomePage
          user={user}
          tours={tours}
          notices={notices}
          onNavigate={navigate}
        />
      )}

      {route.name === 'tour' && activeTour && (
        <TourDetailPage user={user} tour={activeTour} onNavigate={navigate} />
      )}

      {route.name === 'book' && activeTour && (
        <BookingPage
          user={user}
          tour={activeTour}
          onNavigate={navigate}
          onBooked={() => {
            loadMemberData();
            navigate({ name: 'bookings' });
          }}
        />
      )}

      {route.name === 'bookings' && (
        <MyBookingsPage bookings={bookings} onRefresh={loadMemberData} />
      )}

      {route.name === 'profile' && (
        <ProfilePage user={user} onUserUpdated={(u) => setUser(u)} />
      )}

      {route.name === 'notice' && <NoticePage notices={notices} />}

      {route.name === 'admin' && user.grade === 'admin' && (
        <AdminConsolePage onDataMutated={loadMemberData} />
      )}
    </ShellLayout>
    </>
  );
}
