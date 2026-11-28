export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  rtl?: boolean;
}

export const LANGUAGE_CATALOG: LanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'es', name: 'Spanish', nativeName: 'Español' },
  { code: 'fr', name: 'French', nativeName: 'Français' },
  { code: 'de', name: 'German', nativeName: 'Deutsch' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語' },
  { code: 'ko', name: 'Korean', nativeName: '한국어' },
  { code: 'zh-CN', name: 'Chinese (Simplified)', nativeName: '简体中文' },
  { code: 'zh-TW', name: 'Chinese (Traditional)', nativeName: '繁體中文' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', rtl: true },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano' },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe' },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt' },
  { code: 'th', name: 'Thai', nativeName: 'ไทย' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia' },
  { code: 'ms', name: 'Malay', nativeName: 'Bahasa Melayu' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', rtl: true },
  { code: 'fa', name: 'Persian', nativeName: 'فارسی', rtl: true },
  { code: 'uk', name: 'Ukrainian', nativeName: 'Українська' },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska' },
  { code: 'nb', name: 'Norwegian', nativeName: 'Norsk' },
  { code: 'da', name: 'Danish', nativeName: 'Dansk' },
  { code: 'fi', name: 'Finnish', nativeName: 'Suomi' },
  { code: 'el', name: 'Greek', nativeName: 'Ελληνικά' },
  { code: 'he', name: 'Hebrew', nativeName: 'עברית', rtl: true },
  { code: 'cs', name: 'Czech', nativeName: 'Čeština' },
  { code: 'ro', name: 'Romanian', nativeName: 'Română' },
  { code: 'hu', name: 'Hungarian', nativeName: 'Magyar' },
  { code: 'bg', name: 'Bulgarian', nativeName: 'Български' },
  { code: 'hr', name: 'Croatian', nativeName: 'Hrvatski' },
  { code: 'sr', name: 'Serbian', nativeName: 'Српски' },
  { code: 'sk', name: 'Slovak', nativeName: 'Slovenčina' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili' },
  { code: 'tl', name: 'Filipino / Tagalog', nativeName: 'Tagalog' },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली' },
  { code: 'si', name: 'Sinhala', nativeName: 'සිංහල' },
  { code: 'my', name: 'Burmese', nativeName: 'မြန်မာဘာသာ' },
  { code: 'km', name: 'Khmer', nativeName: 'ភាសាខ្មែរ' },
  { code: 'am', name: 'Amharic', nativeName: 'አማርኛ' },
  { code: 'ca', name: 'Catalan', nativeName: 'Català' },
  { code: 'af', name: 'Afrikaans', nativeName: 'Afrikaans' },
  { code: 'az', name: 'Azerbaijani', nativeName: 'Azərbaycan' },
  { code: 'ka', name: 'Georgian', nativeName: 'ქართული' },
  { code: 'hy', name: 'Armenian', nativeName: 'Հայերեն' },
  { code: 'kk', name: 'Kazakh', nativeName: 'Қазақша' },
  { code: 'uz', name: 'Uzbek', nativeName: 'Oʻzbekcha' },
  { code: 'lt', name: 'Lithuanian', nativeName: 'Lietuvių' },
  { code: 'lv', name: 'Latvian', nativeName: 'Latviešu' },
  { code: 'et', name: 'Estonian', nativeName: 'Eesti' },
  { code: 'is', name: 'Icelandic', nativeName: 'Íslenska' },
  { code: 'sl', name: 'Slovenian', nativeName: 'Slovenščina' },
  { code: 'mn', name: 'Mongolian', nativeName: 'Монгол' },
];

const LANGUAGE_BY_CODE = new Map<string, LanguageOption>(
  LANGUAGE_CATALOG.map((lang) => [lang.code.toLowerCase(), lang])
);

const COUNTRY_PRIMARY_LANGUAGE: Record<string, string> = {
  // English-majority
  US: 'en', GB: 'en', AU: 'en', NZ: 'en', IE: 'en', CA: 'en', SG: 'en',
  JM: 'en', TT: 'en', BB: 'en', BS: 'en', BZ: 'en', GY: 'en', ZA: 'en',
  NG: 'en', GH: 'en', KE: 'sw', UG: 'en', ZW: 'en', ZM: 'en', BW: 'en',
  NA: 'en', FJ: 'en', PG: 'en', MT: 'en',
  // South Asia
  IN: 'hi', PK: 'ur', BD: 'bn', NP: 'ne', LK: 'si', BT: 'en', MV: 'en',
  // East & Southeast Asia
  JP: 'ja', KR: 'ko', KP: 'ko', CN: 'zh-CN', TW: 'zh-TW', HK: 'zh-TW', MO: 'zh-TW',
  VN: 'vi', TH: 'th', ID: 'id', MY: 'ms', BN: 'ms', PH: 'tl', MM: 'my', KH: 'km',
  MN: 'mn',
  // Western, Central & Southern Europe
  FR: 'fr', MC: 'fr', LU: 'fr', BE: 'nl', NL: 'nl', SR: 'nl',
  DE: 'de', AT: 'de', CH: 'de', LI: 'de',
  ES: 'es', AD: 'ca', PT: 'pt', BR: 'pt', AO: 'pt', MZ: 'pt', CV: 'pt', GW: 'pt', ST: 'pt', TL: 'pt',
  IT: 'it', SM: 'it', VA: 'it',
  GR: 'el', CY: 'el',
  // Northern & Eastern Europe
  SE: 'sv', NO: 'nb', DK: 'da', FI: 'fi', IS: 'is',
  PL: 'pl', CZ: 'cs', SK: 'sk', HU: 'hu', RO: 'ro', MD: 'ro',
  BG: 'bg', HR: 'hr', BA: 'hr', RS: 'sr', ME: 'sr', SI: 'sl',
  UA: 'uk', RU: 'ru', BY: 'ru',
  LT: 'lt', LV: 'lv', EE: 'et',
  // Latin America & Caribbean (Spanish)
  MX: 'es', AR: 'es', CO: 'es', CL: 'es', PE: 'es', VE: 'es', EC: 'es',
  GT: 'es', CU: 'es', BO: 'es', DO: 'es', HN: 'es', PY: 'es', SV: 'es',
  NI: 'es', CR: 'es', PA: 'es', UY: 'es', PR: 'es', GQ: 'es',
  // Middle East & North Africa
  SA: 'ar', AE: 'ar', EG: 'ar', IQ: 'ar', JO: 'ar', KW: 'ar', LB: 'ar',
  LY: 'ar', MA: 'ar', OM: 'ar', QA: 'ar', SY: 'ar', TN: 'ar', YE: 'ar',
  BH: 'ar', DZ: 'ar', SD: 'ar', PS: 'ar', MR: 'ar',
  IR: 'fa', AF: 'fa', TJ: 'fa',
  IL: 'he', TR: 'tr',
  // Caucasus, Central Asia & Sub-Saharan Africa
  AZ: 'az', GE: 'ka', AM: 'hy', KZ: 'kk', UZ: 'uz',
  TZ: 'sw', ET: 'am',
  SN: 'fr', CI: 'fr', CM: 'fr', CD: 'fr', CG: 'fr', ML: 'fr', BF: 'fr',
  NE: 'fr', TG: 'fr', BJ: 'fr', GA: 'fr', GN: 'fr', MG: 'fr', HT: 'fr',
  RW: 'fr', BI: 'fr', TD: 'fr', CF: 'fr', DJ: 'fr', KM: 'fr',
};

const COUNTRY_REGIONAL_LANGUAGES: Record<string, string[]> = {
  IN: ['hi', 'ta', 'te', 'bn', 'mr', 'gu', 'kn', 'ml', 'pa', 'ur', 'en'],
  CA: ['en', 'fr'],
  CH: ['de', 'fr', 'it', 'en'],
  BE: ['nl', 'fr', 'de', 'en'],
  SG: ['en', 'zh-CN', 'ms', 'ta'],
  ES: ['es', 'ca', 'en'],
  ZA: ['en', 'af', 'sw'],
  MY: ['ms', 'en', 'zh-CN', 'ta'],
  PH: ['tl', 'en', 'es'],
  PK: ['ur', 'pa', 'en'],
  LK: ['si', 'ta', 'en'],
};

export function getLanguageOption(code: string): LanguageOption {
  const normalized = code.trim();
  const exact = LANGUAGE_BY_CODE.get(normalized.toLowerCase());
  if (exact) return exact;

  const base = normalized.split('-')[0].toLowerCase();
  const baseMatch = LANGUAGE_BY_CODE.get(base);
  if (baseMatch) return baseMatch;

  return { code: normalized || 'en', name: normalized || 'English', nativeName: normalized || 'English' };
}

export function resolveLanguageForCountry(countryCode?: string): {
  primary: LanguageOption;
  regional: LanguageOption[];
} {
  const cc = (countryCode || '').trim().toUpperCase();
  const langCode = COUNTRY_PRIMARY_LANGUAGE[cc] || 'en';
  const primary = getLanguageOption(langCode);

  const regionalCodes = COUNTRY_REGIONAL_LANGUAGES[cc];
  const regional = regionalCodes
    ? regionalCodes.map((c) => getLanguageOption(c))
    : primary.code === 'en'
    ? [primary]
    : [primary, getLanguageOption('en')];

  return { primary, regional };
}

export function getCountryDisplayName(countryCode?: string, providedName?: string): string {
  if (providedName && providedName.trim()) return providedName.trim();
  const cc = (countryCode || '').trim().toUpperCase();
  if (!cc) return 'Unknown Region';
  try {
    const display = new Intl.DisplayNames(['en'], { type: 'region' });
    return display.of(cc) || cc;
  } catch {
    return cc;
  }
}
