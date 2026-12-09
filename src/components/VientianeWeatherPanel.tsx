import React, { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  ExternalLink,
  MapPin,
  RefreshCw,
  Sun,
  Thermometer,
  Umbrella,
  Wind,
} from 'lucide-react';
import type { CourseWeatherResponse } from '../server/types.ts';
import { apiRequest } from '../lib/api.ts';

interface CourseTab {
  key: string;
  nameKo: string;
}

const DEFAULT_COURSES: CourseTab[] = [
  { key: 'lakeview', nameKo: '레이크뷰 C.C' },
  { key: 'longvien', nameKo: '롱비엔 C.C' },
  { key: 'mekong', nameKo: '메콩 C.C' },
];

function WeatherFallbackIcon({
  conditionType,
  className = 'w-7 h-7',
}: {
  conditionType: string;
  className?: string;
}) {
  const upper = conditionType.toUpperCase();
  if (upper.includes('THUNDER')) {
    return <CloudLightning className={`${className} text-[#8C6D2B]`} />;
  }
  if (upper.includes('RAIN') || upper.includes('SHOWER')) {
    return <CloudRain className={`${className} text-[#2F7A4F]`} />;
  }
  if (upper.includes('PARTLY_CLOUDY') || upper.includes('MOSTLY_CLEAR')) {
    return <CloudSun className={`${className} text-[#C9A55C]`} />;
  }
  if (upper.includes('CLOUD') || upper.includes('FOG') || upper.includes('MIST')) {
    return <Cloud className={`${className} text-[#5C645E]`} />;
  }
  if (upper.includes('WIND')) {
    return <Wind className={`${className} text-[#2F7A4F]`} />;
  }
  return <Sun className={`${className} text-[#C9A55C]`} />;
}

function WeatherConditionGlyph({
  iconUri,
  conditionType,
  alt,
  className = 'w-9 h-9',
}: {
  iconUri: string | null;
  conditionType: string;
  alt: string;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [iconUri]);

  if (!iconUri || imgFailed) {
    return <WeatherFallbackIcon conditionType={conditionType} className={className} />;
  }

  return (
    <img
      src={iconUri}
      alt={alt}
      className={`${className} object-contain shrink-0`}
      onError={() => setImgFailed(true)}
    />
  );
}

function formatVientianeLocalTime(timeZoneId: string): string {
  try {
    return new Intl.DateTimeFormat('ko-KR', {
      timeZone: timeZoneId || 'Asia/Vientiane',
      month: 'numeric',
      day: 'numeric',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
  } catch {
    return 'Asia/Vientiane';
  }
}

function uvLevelKo(uv: number): string {
  if (uv >= 8) return `${uv} (매우 높음)`;
  if (uv >= 6) return `${uv} (높음)`;
  if (uv >= 3) return `${uv} (보통)`;
  return `${uv} (낮음)`;
}

export const VientianeWeatherPanel: React.FC = () => {
  const [courses, setCourses] = useState<CourseTab[]>(DEFAULT_COURSES);
  const [selectedCourse, setSelectedCourse] = useState<string>('lakeview');
  const [weatherByCourse, setWeatherByCourse] = useState<
    Record<string, CourseWeatherResponse>
  >({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quotaHalted, setQuotaHalted] = useState(false);

  const fetchWeather = useCallback(
    async (courseKey: string, forceRefresh = false) => {
      if (quotaHalted && !forceRefresh) return;

      if (forceRefresh) {
        setRefreshing(true);
      } else if (!weatherByCourse[courseKey]) {
        setLoading(true);
      }
      setErrorMsg(null);

      try {
        const res = await apiRequest<{
          courses?: CourseTab[];
          weather: CourseWeatherResponse;
        }>(
          `/api/weather/vientiane?course=${encodeURIComponent(courseKey)}${
            forceRefresh ? '&refresh=1' : ''
          }`
        );

        if (Array.isArray(res.courses) && res.courses.length > 0) {
          setCourses(res.courses);
        }
        setWeatherByCourse((prev) => ({
          ...prev,
          [courseKey]: res.weather,
        }));
        setQuotaHalted(false);
      } catch (err) {
        const apiErr = err as Error & { status?: number; code?: string };
        if (apiErr.status === 429 || apiErr.code === 'GMP_QUOTA_EXCEEDED') {
          setQuotaHalted(true);
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setErrorMsg(
          apiErr.message || '현지 골프장 날씨를 불러오는 중 오류가 발생했습니다.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [quotaHalted, weatherByCourse]
  );

  useEffect(() => {
    if (!weatherByCourse[selectedCourse] && !quotaHalted) {
      fetchWeather(selectedCourse, false);
    } else {
      setLoading(false);
    }
  }, [selectedCourse, fetchWeather, weatherByCourse, quotaHalted]);

  const activeWeather = weatherByCourse[selectedCourse];

  return (
    <section className="rounded-xl bg-white border border-[#E4DFD3] overflow-hidden">
      {/* Header & Course Tabs */}
      <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-[#E4DFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="font-serif-accent text-[11px] tracking-widest text-[#8C6D2B] uppercase">
            Vientiane Live Course Weather
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            <h2 className="text-base sm:text-lg font-bold text-[#0F3D2E]">
              비엔티안 골프장 실시간 날씨 · 기온
            </h2>
            {activeWeather && (
              <span className="text-[11px] text-[#5C645E] font-mono tabular-nums hidden sm:inline">
                현지시각 {formatVientianeLocalTime(activeWeather.timeZoneId)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F7F5EF] border border-[#E4DFD3] overflow-x-auto">
            {courses.map((c) => {
              const active = c.key === selectedCourse;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSelectedCourse(c.key);
                  }}
                  className={`min-h-[34px] px-2.5 sm:px-3 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#0F3D2E] text-white'
                      : 'text-[#5C645E] hover:text-[#0F3D2E]'
                  }`}
                >
                  {c.nameKo}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => fetchWeather(selectedCourse, true)}
            disabled={refreshing || loading}
            aria-label="날씨 새로고침"
            className="min-h-[40px] min-w-[40px] rounded-lg border border-[#E4DFD3] text-[#0F3D2E] hover:border-[#0F3D2E] disabled:opacity-50 flex items-center justify-center shrink-0 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-6">
        {loading && !activeWeather ? (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-[#5C645E]">
            <RefreshCw className="w-5 h-5 animate-spin text-[#2F7A4F]" />
            <span>비엔티안 골프장 실시간 기상 데이터를 조회하고 있습니다...</span>
          </div>
        ) : errorMsg && !activeWeather ? (
          <div className="py-6 px-4 rounded-lg bg-[#F7F5EF] border border-[#E4DFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-[#1F2421]">{errorMsg}</div>
            <button
              type="button"
              onClick={() => {
                setQuotaHalted(false);
                fetchWeather(selectedCourse, true);
              }}
              className="min-h-[40px] px-4 rounded-lg bg-[#0F3D2E] text-white text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              다시 조회
            </button>
          </div>
        ) : activeWeather ? (
          <div className="space-y-4 sm:space-y-5">
            {errorMsg && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                {errorMsg} (마지막 조회 기준 데이터를 표시 중입니다.)
              </div>
            )}

            {/* Current Temp + Telemetry Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-center">
              {/* Left: Primary Temp & Condition */}
              <div className="lg:col-span-5 flex items-center justify-between sm:justify-start gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-xl bg-[#F7F5EF] border border-[#E4DFD3] flex items-center justify-center shrink-0">
                    <WeatherConditionGlyph
                      iconUri={activeWeather.current.iconUri}
                      conditionType={activeWeather.current.conditionType}
                      alt={activeWeather.current.conditionKo}
                      className="w-10 h-10"
                    />
                  </div>
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl sm:text-4xl font-bold text-[#0F3D2E] font-mono tabular-nums tracking-tight">
                        {activeWeather.current.tempC.toFixed(1)}°
                      </span>
                      <span className="text-sm font-semibold text-[#1F2421]">
                        {activeWeather.current.conditionKo}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#5C645E] mt-1 font-mono tabular-nums">
                      <span>체감 {activeWeather.current.feelsLikeC.toFixed(1)}°</span>
                      {activeWeather.current.todayMaxC !== null &&
                        activeWeather.current.todayMinC !== null && (
                          <span>
                            최고 {Math.round(activeWeather.current.todayMaxC)}° / 최저{' '}
                            {Math.round(activeWeather.current.todayMinC)}°
                          </span>
                        )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: 4 Golf Weather Telemetry Cells */}
              <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-lg bg-[#F7F5EF]/70 border border-[#E4DFD3] px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#5C645E]">
                    <Droplets className="w-3.5 h-3.5 text-[#2F7A4F]" />
                    <span>습도</span>
                  </div>
                  <div className="text-sm font-bold text-[#0F3D2E] font-mono tabular-nums mt-1">
                    {activeWeather.current.humidity}%
                  </div>
                </div>

                <div className="rounded-lg bg-[#F7F5EF]/70 border border-[#E4DFD3] px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#5C645E]">
                    <Wind className="w-3.5 h-3.5 text-[#2F7A4F]" />
                    <span>바람</span>
                  </div>
                  <div className="text-sm font-bold text-[#0F3D2E] font-mono tabular-nums mt-1 truncate">
                    {activeWeather.current.windKmh} km/h · {activeWeather.current.windDirectionKo}
                  </div>
                </div>

                <div className="rounded-lg bg-[#F7F5EF]/70 border border-[#E4DFD3] px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#5C645E]">
                    <Umbrella className="w-3.5 h-3.5 text-[#2F7A4F]" />
                    <span>강수확률</span>
                  </div>
                  <div className="text-sm font-bold text-[#0F3D2E] font-mono tabular-nums mt-1">
                    {activeWeather.current.rainProbability}%
                  </div>
                </div>

                <div className="rounded-lg bg-[#F7F5EF]/70 border border-[#E4DFD3] px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#5C645E]">
                    <Thermometer className="w-3.5 h-3.5 text-[#8C6D2B]" />
                    <span>자외선 지수</span>
                  </div>
                  <div className="text-sm font-bold text-[#0F3D2E] font-mono tabular-nums mt-1">
                    {uvLevelKo(activeWeather.current.uvIndex)}
                  </div>
                </div>
              </div>
            </div>

            {/* Golf Advisory & Place Link */}
            <div className="rounded-lg bg-[#F7F5EF] border border-[#E4DFD3] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="text-[#1F2421] font-medium">
                <span className="text-[#0F3D2E] font-bold mr-1.5">라운딩 팁</span>
                {activeWeather.current.advisory}
              </div>
              <div className="flex items-center gap-3 text-[11px] text-[#5C645E] shrink-0">
                <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
                  <MapPin className="w-3 h-3 text-[#8C6D2B] shrink-0" />
                  {activeWeather.placeName}
                </span>
                {activeWeather.googleMapsUri && (
                  <a
                    href={activeWeather.googleMapsUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#0F3D2E] hover:underline whitespace-nowrap"
                  >
                    Google 지도
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            {/* 5-Day Forecast Strip */}
            {activeWeather.forecastDays.length > 0 && (
              <div className="pt-1">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-[#0F3D2E]">
                    향후 5일 주간 라운딩 예보
                  </span>
                  <span className="text-[11px] text-[#5C645E] sm:hidden font-mono">
                    {formatVientianeLocalTime(activeWeather.timeZoneId)}
                  </span>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-5 sm:overflow-visible sm:pb-0">
                  {activeWeather.forecastDays.map((day, idx) => (
                    <div
                      key={day.dateLabel}
                      className="min-w-[104px] sm:min-w-0 rounded-lg border border-[#E4DFD3] bg-[#F7F5EF]/45 px-3 py-2.5 flex flex-col items-center text-center gap-1.5 shrink-0"
                    >
                      <div className="text-xs font-semibold text-[#1F2421]">
                        {idx === 0 ? '오늘' : `${day.dateLabel} (${day.weekdayKo})`}
                      </div>
                      <WeatherConditionGlyph
                        iconUri={day.iconUri}
                        conditionType={day.conditionType}
                        alt={day.conditionKo}
                        className="w-7 h-7"
                      />
                      <div className="text-[11px] text-[#5C645E] truncate w-full">
                        {day.conditionKo}
                      </div>
                      <div className="text-xs font-mono font-bold tabular-nums text-[#0F3D2E]">
                        {day.maxTempC !== null ? `${Math.round(day.maxTempC)}°` : '-'}
                        <span className="text-[#5C645E] font-normal mx-1">/</span>
                        <span className="text-[#5C645E] font-normal">
                          {day.minTempC !== null ? `${Math.round(day.minTempC)}°` : '-'}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#2F7A4F] font-mono tabular-nums">
                        강수 {day.rainProbability}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
};
