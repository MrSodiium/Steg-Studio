import React from 'react';
import { Globe, Loader2, RotateCcw, AlertTriangle, X, Languages } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DetectedGeoInfo } from '../utils/geoLocation';
import { getLanguageOption, LANGUAGE_CATALOG, LanguageOption } from '../utils/countryLanguageMap';

interface LanguageBannerProps {
  geoInfo: DetectedGeoInfo | null;
  currentLanguage: string;
  isTranslating: boolean;
  translationError: string | null;
  bannerDismissed: boolean;
  onSelectLanguage: (langCode: string) => void;
  onDismissBanner: () => void;
  onDismissError: () => void;
}

export const LanguageBanner: React.FC<LanguageBannerProps> = ({
  geoInfo,
  currentLanguage,
  isTranslating,
  translationError,
  bannerDismissed,
  onSelectLanguage,
  onDismissBanner,
  onDismissError,
}) => {
  const activeLang = getLanguageOption(currentLanguage);

  const shouldRender =
    Boolean(translationError) ||
    isTranslating ||
    currentLanguage !== 'en' ||
    (!bannerDismissed && Boolean(geoInfo));

  const regionalCodes = new Set(
    (geoInfo?.regionalLanguages ?? []).map((lang) => lang.code.toLowerCase())
  );
  const remainingLanguages: LanguageOption[] = LANGUAGE_CATALOG.filter(
    (lang) => !regionalCodes.has(lang.code.toLowerCase())
  );

  const renderLanguageOptions = () => (
    <>
      {geoInfo && geoInfo.regionalLanguages.length > 0 && (
        <optgroup label={`Detected Region (${geoInfo.countryCode || geoInfo.countryName})`}>
          {geoInfo.regionalLanguages.map((lang) => (
            <option key={`reg-${lang.code}`} value={lang.code} data-no-translate="true">
              {lang.nativeName} — {lang.name}
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label="All Languages">
        {remainingLanguages.map((lang) => (
          <option key={lang.code} value={lang.code} data-no-translate="true">
            {lang.nativeName} — {lang.name}
          </option>
        ))}
      </optgroup>
    </>
  );

  return (
    <AnimatePresence initial={false}>
      {shouldRender && (
        <motion.section
          id="geo-language-banner"
          aria-label="Location and language controls"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] } }}
          exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
          className="border-b border-slate-800/80 bg-slate-900/90 backdrop-blur-sm"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5">
            {translationError ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <div className="flex items-start sm:items-center gap-2 text-rose-300">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5 sm:mt-0" />
                  <span>{translationError}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {currentLanguage !== 'en' && (
                    <button
                      type="button"
                      onClick={() => onSelectLanguage('en')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore English</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onDismissError}
                    aria-label="Dismiss translation error"
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : isTranslating ? (
              <div className="flex items-center justify-between gap-3 text-xs text-slate-200">
                <div className="flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
                  <span>
                    Translating interface text to{' '}
                    <strong className="text-cyan-300" data-no-translate="true">
                      {activeLang.nativeName} ({activeLang.name})
                    </strong>
                    ...
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectLanguage('en')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Cancel / English</span>
                </button>
              </div>
            ) : currentLanguage !== 'en' ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-300">
                  <Languages className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Viewing interface in</span>
                  <span className="font-semibold text-emerald-400" data-no-translate="true">
                    {activeLang.nativeName} ({activeLang.name})
                  </span>
                  {geoInfo && (
                    <>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">
                        Detected IP{' '}
                        <span className="font-mono tabular-nums text-slate-300" data-no-translate="true">
                          {geoInfo.ip}
                        </span>{' '}
                        ({<span data-no-translate="true">{geoInfo.countryName}</span>})
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label="Switch interface language"
                    data-no-translate="true"
                    value={currentLanguage}
                    onChange={(e) => onSelectLanguage(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/50 cursor-pointer"
                  >
                    {renderLanguageOptions()}
                  </select>
                  <button
                    type="button"
                    onClick={() => onSelectLanguage('en')}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Restore English</span>
                  </button>
                </div>
              </div>
            ) : (
              geoInfo && (
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-300">
                    <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>
                      Detected IP{' '}
                      <span className="font-mono tabular-nums text-slate-100" data-no-translate="true">
                        {geoInfo.ip}
                      </span>
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="font-medium text-slate-100" data-no-translate="true">
                      {geoInfo.countryName}
                      {geoInfo.countryCode ? ` (${geoInfo.countryCode})` : ''}
                    </span>
                    <span className="text-slate-600">·</span>
                    {geoInfo.suggestedLanguage.code !== 'en' ? (
                      <span>
                        Convert all text into{' '}
                        <strong className="text-emerald-400" data-no-translate="true">
                          {geoInfo.suggestedLanguage.nativeName} ({geoInfo.suggestedLanguage.name})
                        </strong>
                        ?
                      </span>
                    ) : (
                      <span className="text-slate-400">
                        Convert interface text to any global language
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {geoInfo.suggestedLanguage.code !== 'en' && (
                      <button
                        id="convert-detected-language-btn"
                        type="button"
                        onClick={() => onSelectLanguage(geoInfo.suggestedLanguage.code)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm shadow-emerald-500/20"
                      >
                        <Languages className="w-3.5 h-3.5" />
                        <span>
                          Convert to{' '}
                          <span data-no-translate="true">{geoInfo.suggestedLanguage.nativeName}</span>
                        </span>
                      </button>
                    )}

                    <select
                      id="banner-language-select"
                      aria-label="Choose language for full app translation"
                      data-no-translate="true"
                      value={currentLanguage}
                      onChange={(e) => onSelectLanguage(e.target.value)}
                      className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500/50 cursor-pointer"
                    >
                      {renderLanguageOptions()}
                    </select>

                    <button
                      type="button"
                      onClick={onDismissBanner}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/90 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-white font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      aria-label="Keep English and dismiss banner"
                    >
                      <span>{geoInfo.suggestedLanguage.code !== 'en' ? 'Keep English' : 'Dismiss'}</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
};
