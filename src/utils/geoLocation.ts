import {
  getCountryDisplayName,
  LanguageOption,
  resolveLanguageForCountry,
} from './countryLanguageMap';

export interface DetectedGeoInfo {
  ip: string;
  countryCode: string;
  countryName: string;
  region: string;
  city: string;
  source: string;
  suggestedLanguage: LanguageOption;
  regionalLanguages: LanguageOption[];
}

const GEO_DISMISSED_KEY = 'steg_studio_geo_banner_dismissed_v1';
const PREFERRED_LANG_KEY = 'steg_studio_language_v1';

export function getSavedLanguageCode(): string {
  if (typeof window === 'undefined') return 'en';
  try {
    return window.localStorage.getItem(PREFERRED_LANG_KEY) || 'en';
  } catch {
    return 'en';
  }
}

export function saveLanguageCode(code: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFERRED_LANG_KEY, code);
  } catch {
    // ignore storage errors
  }
}

export function isGeoBannerDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(GEO_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissGeoBanner(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GEO_DISMISSED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

async function fetchJsonSafe(url: string, timeoutMs = 4000): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function detectVisitorLocation(): Promise<DetectedGeoInfo | null> {
  let ip = '';
  let countryCode = '';
  let countryName = '';
  let region = '';
  let city = '';
  let source = 'server';

  // 1. Query backend /api/geo first (handles Cloud Run / reverse-proxy headers)
  const serverGeo = await fetchJsonSafe('/api/geo', 4000);
  if (serverGeo) {
    if (typeof serverGeo.ip === 'string') ip = serverGeo.ip;
    if (typeof serverGeo.countryCode === 'string') countryCode = serverGeo.countryCode.toUpperCase();
    if (typeof serverGeo.countryName === 'string') countryName = serverGeo.countryName;
    if (typeof serverGeo.region === 'string') region = serverGeo.region;
    if (typeof serverGeo.city === 'string') city = serverGeo.city;
    if (typeof serverGeo.source === 'string') source = serverGeo.source;
  }

  // 2. If server saw loopback/private IP or couldn't resolve country, query public IP directly from browser
  if (!countryCode || serverGeo?.isPrivateIp === true) {
    const ipwho = await fetchJsonSafe('https://ipwho.is/', 4500);
    if (ipwho && ipwho.success !== false && typeof ipwho.country_code === 'string') {
      ip = typeof ipwho.ip === 'string' ? ipwho.ip : ip;
      countryCode = ipwho.country_code.toUpperCase();
      countryName = typeof ipwho.country === 'string' ? ipwho.country : countryName;
      region = typeof ipwho.region === 'string' ? ipwho.region : region;
      city = typeof ipwho.city === 'string' ? ipwho.city : city;
      source = 'browser-ipwho';
    } else {
      const ipapi = await fetchJsonSafe('https://ipapi.co/json/', 4500);
      if (ipapi && typeof ipapi.country_code === 'string') {
        ip = typeof ipapi.ip === 'string' ? ipapi.ip : ip;
        countryCode = ipapi.country_code.toUpperCase();
        countryName = typeof ipapi.country_name === 'string' ? ipapi.country_name : countryName;
        region = typeof ipapi.region === 'string' ? ipapi.region : region;
        city = typeof ipapi.city === 'string' ? ipapi.city : city;
        source = 'browser-ipapi';
      }
    }
  }

  if (!countryCode && !ip) {
    return null;
  }

  const { primary, regional } = resolveLanguageForCountry(countryCode);
  return {
    ip: ip || 'Unavailable',
    countryCode,
    countryName: getCountryDisplayName(countryCode, countryName),
    region,
    city,
    source,
    suggestedLanguage: primary,
    regionalLanguages: regional,
  };
}
