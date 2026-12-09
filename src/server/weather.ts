import type { CourseWeatherForecastDay, CourseWeatherResponse } from './types.ts';

const GMP_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

export interface CourseDefinition {
  key: 'lakeview' | 'longvien' | 'mekong';
  nameKo: string;
  searchQuery: string;
}

export const VIENTIANE_COURSES: CourseDefinition[] = [
  {
    key: 'lakeview',
    nameKo: '레이크뷰 C.C',
    searchQuery: 'Lake View Golf Club Vientiane Laos',
  },
  {
    key: 'longvien',
    nameKo: '롱비엔 C.C',
    searchQuery: 'Long Vien Golf Club Vientiane Laos',
  },
  {
    key: 'mekong',
    nameKo: '메콩 C.C',
    searchQuery: 'Mekong Golf Resort Vientiane Laos',
  },
];

interface ResolvedPlace {
  placeId: string;
  placeName: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  googleMapsUri: string | null;
  resolvedAt: number;
}

interface CachedWeather {
  data: CourseWeatherResponse;
  cachedAt: number;
}

const placeCache = new Map<string, ResolvedPlace>();
const weatherCache = new Map<string, CachedWeather>();
let quotaLatchedUntil = 0;

const PLACE_CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours (well within 30-day Terms)
const WEATHER_CACHE_TTL_MS = 1000 * 60 * 20; // 20 minutes
const MANUAL_REFRESH_COOLDOWN_MS = 1000 * 60; // 1 minute minimum between live refreshes

export class WeatherServiceError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function getMapsApiKey(): string {
  return (
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
}

function toCelsius(obj?: { degrees?: number; unit?: string } | null): number | null {
  if (!obj || typeof obj.degrees !== 'number') return null;
  if (obj.unit === 'FAHRENHEIT') {
    return Math.round((((obj.degrees - 32) * 5) / 9) * 10) / 10;
  }
  return Math.round(obj.degrees * 10) / 10;
}

function translateCondition(type?: string, fallbackText?: string): string {
  const map: Record<string, string> = {
    CLEAR: '맑음',
    MOSTLY_CLEAR: '대체로 맑음',
    PARTLY_CLOUDY: '구름 조금',
    MOSTLY_CLOUDY: '구름 많음',
    CLOUDY: '흐림',
    WINDY: '바람 강함',
    WIND_AND_RAIN: '비 · 바람',
    LIGHT_RAIN_SHOWERS: '약한 소나기',
    CHANCE_OF_SHOWERS: '소나기 가능',
    SCATTERED_SHOWERS: '곳곳에 소나기',
    RAIN_SHOWERS: '소나기',
    HEAVY_RAIN_SHOWERS: '강한 소나기',
    LIGHT_TO_MODERATE_RAIN: '약~보통 비',
    MODERATE_TO_HEAVY_RAIN: '강한 비',
    RAIN: '비',
    LIGHT_RAIN: '약한 비',
    HEAVY_RAIN: '폭우',
    RAIN_PERIODICALLY_HEAVY: '간헐적 강한 비',
    THUNDERSTORM: '뇌우',
    THUNDERSHOWER: '천둥 소나기',
    LIGHT_THUNDERSTORM_RAIN: '약한 뇌우',
    SCATTERED_THUNDERSTORMS: '국지성 뇌우',
    HEAVY_THUNDERSTORM: '강한 뇌우',
    FOG: '안개',
    MIST: '박무',
    HAZE: '연무',
  };
  if (type && map[type]) return map[type];
  return fallbackText || '기상 확인';
}

function translateWindCardinal(cardinal?: string): string {
  const map: Record<string, string> = {
    NORTH: '북풍',
    NORTH_NORTHEAST: '북북동풍',
    NORTHEAST: '북동풍',
    EAST_NORTHEAST: '동북동풍',
    EAST: '동풍',
    EAST_SOUTHEAST: '동남동풍',
    SOUTHEAST: '남동풍',
    SOUTH_SOUTHEAST: '남남동풍',
    SOUTH: '남풍',
    SOUTH_SOUTHWEST: '남남서풍',
    SOUTHWEST: '남서풍',
    WEST_SOUTHWEST: '서남서풍',
    WEST: '서풍',
    WEST_NORTHWEST: '서북서풍',
    NORTHWEST: '북서풍',
    NORTH_NORTHWEST: '북북서풍',
  };
  if (cardinal && map[cardinal]) return map[cardinal];
  return '미풍';
}

function buildGolfAdvisory(params: {
  tempC: number;
  rainProb: number;
  windKmh: number;
  uvIndex: number;
}): string {
  if (params.rainProb >= 55) {
    return '강수 가능성이 높습니다. 방수 파우치와 여분 장갑·우비를 준비하세요.';
  }
  if (params.windKmh >= 24) {
    return '페어웨이 맞바람이 다소 강합니다. 한 클럽 넉넉한 공략을 권장합니다.';
  }
  if (params.tempC >= 33) {
    return '낮 기온이 높습니다. 오전 이른 티오프와 충분한 수분 보충을 권장합니다.';
  }
  if (params.uvIndex >= 7) {
    return '라운딩 쾌적 · 자외선이 강하므로 선크림과 모자·선글라스를 챙기세요.';
  }
  if (params.tempC >= 19 && params.tempC <= 31 && params.rainProb <= 25) {
    return '건기 쾌청 컨디션 · 라운딩하기 가장 좋은 기온과 시야입니다.';
  }
  return '전반적으로 무난한 라운딩 기상입니다. 티오프 전 현지 강수만 확인하세요.';
}

async function checkQuotaOrThrow(res: Response, bodyText: string): Promise<void> {
  let parsed: { error?: { status?: string; code?: number; message?: string } } | null = null;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    parsed = null;
  }

  if (
    res.status === 429 ||
    parsed?.error?.status === 'RESOURCE_EXHAUSTED' ||
    parsed?.error?.code === 429
  ) {
    quotaLatchedUntil = Date.now() + 1000 * 60 * 5;
    throw new WeatherServiceError(
      'Google Maps Platform 일일 할당량에 도달해 실시간 날씨를 불러올 수 없습니다.',
      429,
      'GMP_QUOTA_EXCEEDED'
    );
  }

  if (!res.ok) {
    const detail = parsed?.error?.message || `HTTP ${res.status}`;
    throw new WeatherServiceError(
      `기상 정보를 조회하는 중 오류가 발생했습니다. (${detail})`,
      res.status >= 400 && res.status < 500 ? res.status : 502,
      'GMP_WEATHER_ERROR'
    );
  }
}

async function resolveCoursePlace(
  course: CourseDefinition,
  apiKey: string
): Promise<ResolvedPlace> {
  const cached = placeCache.get(course.key);
  if (cached && Date.now() - cached.resolvedAt < PLACE_CACHE_TTL_MS) {
    return cached;
  }

  const endpoint = 'https://places.googleapis.com/v1/places:searchText';
  const fieldMask = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.location',
    'places.googleMapsUri',
  ].join(',');

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': fieldMask,
      'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
    },
    body: JSON.stringify({
      textQuery: course.searchQuery,
      languageCode: 'ko',
      regionCode: 'LA',
      pageSize: 1,
    }),
  });

  const text = await res.text();
  await checkQuotaOrThrow(res, text);

  const data = JSON.parse(text) as {
    places?: Array<{
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      location?: { latitude?: number; longitude?: number };
      googleMapsUri?: string;
    }>;
  };

  const place = data.places?.[0];
  if (
    !place ||
    typeof place.location?.latitude !== 'number' ||
    typeof place.location?.longitude !== 'number'
  ) {
    throw new WeatherServiceError(
      `${course.nameKo} 위치 정보를 찾을 수 없습니다.`,
      404,
      'PLACE_NOT_FOUND'
    );
  }

  const resolved: ResolvedPlace = {
    placeId: place.id || course.key,
    placeName: place.displayName?.text || course.nameKo,
    formattedAddress: place.formattedAddress || 'Vientiane, Laos',
    latitude: place.location.latitude,
    longitude: place.location.longitude,
    googleMapsUri: place.googleMapsUri || null,
    resolvedAt: Date.now(),
  };

  placeCache.set(course.key, resolved);
  return resolved;
}

function formatWeekdayKo(year: number, month: number, day: number): { dateLabel: string; weekdayKo: string } {
  const d = new Date(Date.UTC(year, month - 1, day));
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return {
    dateLabel: `${month}/${day}`,
    weekdayKo: weekdays[d.getUTCDay()] || '',
  };
}

export async function getCourseWeather(
  courseKeyRaw?: string,
  forceRefresh = false
): Promise<CourseWeatherResponse> {
  if (Date.now() < quotaLatchedUntil) {
    throw new WeatherServiceError(
      'Google Maps Platform 할당량 한도에 도달했습니다. 잠시 후 다시 확인해 주세요.',
      429,
      'GMP_QUOTA_EXCEEDED'
    );
  }

  const course =
    VIENTIANE_COURSES.find((c) => c.key === courseKeyRaw) || VIENTIANE_COURSES[0];

  const existing = weatherCache.get(course.key);
  if (existing) {
    const age = Date.now() - existing.cachedAt;
    if (!forceRefresh && age < WEATHER_CACHE_TTL_MS) {
      return { ...existing.data, cached: true };
    }
    if (forceRefresh && age < MANUAL_REFRESH_COOLDOWN_MS) {
      return { ...existing.data, cached: true };
    }
  }

  const apiKey = getMapsApiKey();
  if (!apiKey) {
    throw new WeatherServiceError(
      'Google Maps API 키가 설정되지 않았습니다.',
      503,
      'MAPS_KEY_MISSING'
    );
  }

  const place = await resolveCoursePlace(course, apiKey);

  const currentUrl = new URL('https://weather.googleapis.com/v1/currentConditions:lookup');
  currentUrl.searchParams.append('key', apiKey);
  currentUrl.searchParams.append('location.latitude', String(place.latitude));
  currentUrl.searchParams.append('location.longitude', String(place.longitude));
  currentUrl.searchParams.append('unitsSystem', 'METRIC');

  const dailyUrl = new URL('https://weather.googleapis.com/v1/forecast/days:lookup');
  dailyUrl.searchParams.append('key', apiKey);
  dailyUrl.searchParams.append('location.latitude', String(place.latitude));
  dailyUrl.searchParams.append('location.longitude', String(place.longitude));
  dailyUrl.searchParams.append('days', '5');
  dailyUrl.searchParams.append('pageSize', '5');

  const headers = {
    'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
  };

  const [currentRes, dailyRes] = await Promise.all([
    fetch(currentUrl.toString(), { method: 'GET', headers }),
    fetch(dailyUrl.toString(), { method: 'GET', headers }),
  ]);

  const [currentText, dailyText] = await Promise.all([
    currentRes.text(),
    dailyRes.text(),
  ]);

  await checkQuotaOrThrow(currentRes, currentText);
  await checkQuotaOrThrow(dailyRes, dailyText);

  const currentJson = JSON.parse(currentText) as {
    currentTime?: string;
    timeZone?: { id?: string };
    isDaytime?: boolean;
    weatherCondition?: {
      iconBaseUri?: string;
      description?: { text?: string };
      type?: string;
    };
    temperature?: { degrees?: number; unit?: string };
    feelsLikeTemperature?: { degrees?: number; unit?: string };
    relativeHumidity?: number;
    uvIndex?: number;
    precipitation?: { probability?: { percent?: number } };
    wind?: {
      direction?: { cardinal?: string };
      speed?: { value?: number; unit?: string };
      gust?: { value?: number; unit?: string };
    };
    cloudCover?: number;
    currentConditionsHistory?: {
      maxTemperature?: { degrees?: number; unit?: string };
      minTemperature?: { degrees?: number; unit?: string };
    };
  };

  const dailyJson = JSON.parse(dailyText) as {
    forecastDays?: Array<{
      displayDate?: { year?: number; month?: number; day?: number };
      daytimeForecast?: {
        weatherCondition?: {
          iconBaseUri?: string;
          description?: { text?: string };
          type?: string;
        };
        relativeHumidity?: number;
        precipitation?: { probability?: { percent?: number } };
        wind?: { speed?: { value?: number } };
      };
      maxTemperature?: { degrees?: number; unit?: string };
      minTemperature?: { degrees?: number; unit?: string };
    }>;
  };

  const tempC = toCelsius(currentJson.temperature) ?? 0;
  const feelsLikeC = toCelsius(currentJson.feelsLikeTemperature) ?? tempC;
  const humidity = currentJson.relativeHumidity ?? 0;
  const uvIndex = currentJson.uvIndex ?? 0;
  const windKmh = Math.round(currentJson.wind?.speed?.value ?? 0);
  const windGustKmh =
    typeof currentJson.wind?.gust?.value === 'number'
      ? Math.round(currentJson.wind.gust.value)
      : null;
  const rainProbability = currentJson.precipitation?.probability?.percent ?? 0;
  const conditionType = currentJson.weatherCondition?.type || 'CLEAR';
  const conditionKo = translateCondition(
    conditionType,
    currentJson.weatherCondition?.description?.text
  );

  const forecastDays: CourseWeatherForecastDay[] = (dailyJson.forecastDays || [])
    .slice(0, 5)
    .map((day) => {
      const y = day.displayDate?.year ?? 2026;
      const m = day.displayDate?.month ?? 1;
      const d = day.displayDate?.day ?? 1;
      const { dateLabel, weekdayKo } = formatWeekdayKo(y, m, d);
      const condType = day.daytimeForecast?.weatherCondition?.type || 'CLEAR';
      return {
        dateLabel,
        weekdayKo,
        conditionType: condType,
        conditionKo: translateCondition(
          condType,
          day.daytimeForecast?.weatherCondition?.description?.text
        ),
        iconUri: day.daytimeForecast?.weatherCondition?.iconBaseUri
          ? `${day.daytimeForecast.weatherCondition.iconBaseUri}.svg`
          : null,
        maxTempC: toCelsius(day.maxTemperature),
        minTempC: toCelsius(day.minTemperature),
        rainProbability: day.daytimeForecast?.precipitation?.probability?.percent ?? 0,
        humidity: day.daytimeForecast?.relativeHumidity ?? null,
        windKmh:
          typeof day.daytimeForecast?.wind?.speed?.value === 'number'
            ? Math.round(day.daytimeForecast.wind.speed.value)
            : null,
      };
    });

  const firstDay = forecastDays[0];
  const todayMaxC =
    firstDay?.maxTempC ??
    toCelsius(currentJson.currentConditionsHistory?.maxTemperature);
  const todayMinC =
    firstDay?.minTempC ??
    toCelsius(currentJson.currentConditionsHistory?.minTemperature);

  const report: CourseWeatherResponse = {
    courseKey: course.key,
    courseNameKo: course.nameKo,
    placeName: place.placeName,
    formattedAddress: place.formattedAddress,
    googleMapsUri: place.googleMapsUri,
    timeZoneId: currentJson.timeZone?.id || 'Asia/Vientiane',
    fetchedAt: new Date().toISOString(),
    cached: false,
    current: {
      observedAt: currentJson.currentTime || new Date().toISOString(),
      isDaytime: currentJson.isDaytime ?? true,
      tempC,
      feelsLikeC,
      todayMaxC,
      todayMinC,
      humidity,
      uvIndex,
      windKmh,
      windGustKmh,
      windDirectionKo: translateWindCardinal(currentJson.wind?.direction?.cardinal),
      rainProbability,
      cloudCover: currentJson.cloudCover ?? 0,
      conditionType,
      conditionKo,
      iconUri: currentJson.weatherCondition?.iconBaseUri
        ? `${currentJson.weatherCondition.iconBaseUri}.svg`
        : null,
      advisory: buildGolfAdvisory({
        tempC,
        rainProb: rainProbability,
        windKmh,
        uvIndex,
      }),
    },
    forecastDays,
  };

  weatherCache.set(course.key, {
    data: report,
    cachedAt: Date.now(),
  });

  return report;
}
