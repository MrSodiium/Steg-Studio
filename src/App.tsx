/**
 * Steg Studio
 * Multi-Media Steganography & Forensics Platform
 */

import { useState, useEffect, useRef } from 'react';
import { AnimatePresence, MotionConfig, motion, useAnimationControls } from 'motion/react';
import { Header, AppTab } from './components/Header';
import { SidebarDrawer } from './components/SidebarDrawer';
import { OverviewLanding } from './components/OverviewLanding';
import { Encoder } from './components/Encoder';
import { Decoder } from './components/Decoder';
import { AudioStudio } from './components/AudioStudio';
import { VideoStudio } from './components/VideoStudio';
import { DocumentStudio } from './components/DocumentStudio';
import { SteganalysisHub } from './components/SteganalysisHub';
import { HistoryLog } from './components/HistoryLog';
import { SecurityGuide } from './components/SecurityGuide';
import { Feedback } from './components/Feedback';
import { CommandPalette } from './components/CommandPalette';
import { LanguageBanner } from './components/LanguageBanner';
import { MediaType } from './types';
import { dispatchStudioAction, ShortcutItem, StudioActionType } from './utils/shortcuts';
import { StudioTheme, getStoredTheme, applyTheme } from './utils/theme';
import {
  DetectedGeoInfo,
  detectVisitorLocation,
  dismissGeoBanner,
  getSavedLanguageCode,
  isGeoBannerDismissed,
  saveLanguageCode,
} from './utils/geoLocation';
import { applyAppLanguage, stopObserver } from './utils/domTranslator';
import {
  FileImage,
  Lock,
  Eye,
  Shield,
  ScanEye,
  MessageSquare,
  History,
  Keyboard,
  Moon,
  Contrast
} from 'lucide-react';

const VIEW_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [activeMediaType, setActiveMediaType] = useState<MediaType>('image');
  const [activeTab, setActiveTab] = useState<AppTab>('home');

  // Image studio subtab state
  const [imageSubTab, setImageSubTab] = useState<'encode' | 'decode'>('encode');
  const [transferredImage, setTransferredImage] = useState<string | null>(null);
  const [transferredPassword, setTransferredPassword] = useState<string>('');

  // Theme state ('slate' | 'midnight') + subtle container cross-fade
  const [theme, setTheme] = useState<StudioTheme>(() => getStoredTheme());
  const themeControls = useAnimationControls();

  const handleSelectTheme = (nextTheme: StudioTheme) => {
    if (nextTheme === theme) return;
    setTheme(nextTheme);
    applyTheme(nextTheme, true);
    void themeControls.start({
      opacity: [0.82, 1],
      transition: { duration: 0.2, ease: VIEW_EASE },
    });
  };

  const handleToggleTheme = () => {
    const next: StudioTheme = theme === 'slate' ? 'midnight' : 'slate';
    handleSelectTheme(next);
    showShortcutNotice(
      next === 'midnight' ? 'Theme: Midnight Blue (High Contrast)' : 'Theme: Slate Dark'
    );
  };

  // IP Geolocation & Multi-Language Translation
  const [geoInfo, setGeoInfo] = useState<DetectedGeoInfo | null>(null);
  const [currentLanguage, setCurrentLanguage] = useState<string>(() => getSavedLanguageCode());
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => isGeoBannerDismissed());

  const handleSelectLanguage = (langCode: string) => {
    const target = langCode || 'en';
    setTranslationError(null);
    setCurrentLanguage(target);
    saveLanguageCode(target);
    void applyAppLanguage(target, {
      onStart: () => setIsTranslating(true),
      onFinish: () => setIsTranslating(false),
      onError: (msg) => {
        setIsTranslating(false);
        setTranslationError(msg);
      },
    });
  };

  const handleDismissBanner = () => {
    dismissGeoBanner();
    setBannerDismissed(true);
  };

  useEffect(() => {
    let cancelled = false;
    void detectVisitorLocation().then((info) => {
      if (!cancelled && info) {
        setGeoInfo(info);
      }
    });

    const savedLang = getSavedLanguageCode();
    let timerId: number | null = null;
    if (savedLang && savedLang !== 'en') {
      timerId = window.setTimeout(() => {
        if (!cancelled) {
          void applyAppLanguage(savedLang, {
            onStart: () => setIsTranslating(true),
            onFinish: () => setIsTranslating(false),
            onError: (msg) => {
              setIsTranslating(false);
              setTranslationError(msg);
            },
          });
        }
      }, 80);
    }

    return () => {
      cancelled = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      stopObserver();
    };
  }, []);

  // Global Keyboard Shortcut Manager & Command Palette
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [paletteInitialTab, setPaletteInitialTab] = useState<'commands' | 'shortcuts'>('commands');
  const [shortcutNotice, setShortcutNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showShortcutNotice = (msg: string) => {
    setShortcutNotice(msg);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setShortcutNotice(null);
    }, 2000);
  };

  const handleOpenStudio = (media: MediaType, subTab?: 'encode' | 'decode') => {
    setActiveMediaType(media);
    if (media === 'image' && subTab) {
      setImageSubTab(subTab);
    }
    setActiveTab('studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenTab = (tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSendToDecoder = (dataUrl: string, passwordHint?: string) => {
    setTransferredImage(dataUrl);
    setTransferredPassword(passwordHint || '');
    setActiveMediaType('image');
    setActiveTab('studio');
    setImageSubTab('decode');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const triggerStudioOperation = (action: StudioActionType) => {
    const label = action === 'encode' ? 'Encode' : 'Decode';
    if (activeTab !== 'studio') {
      setActiveMediaType('image');
      setImageSubTab(action);
      setActiveTab('studio');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showShortcutNotice(`Switched to Image ${label} Studio`);
      return;
    }

    if (activeMediaType === 'image' && imageSubTab !== action) {
      setImageSubTab(action);
      showShortcutNotice(`Switched to Image ${label} — running ${label}`);
      window.setTimeout(() => dispatchStudioAction(action), 220);
      return;
    }

    showShortcutNotice(`Triggered ${label} (${activeMediaType})`);
    dispatchStudioAction(action);
  };

  const handleExecuteCommand = (item: ShortcutItem) => {
    if (item.action === 'encode' || item.action === 'decode') {
      triggerStudioOperation(item.action);
      return;
    }
    if (item.action === 'open-dictionary') {
      setActiveTab('security');
      showShortcutNotice('Opened Stego-Dictionary');
      window.setTimeout(() => {
        document.getElementById('stego-dictionary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 240);
      return;
    }
    if (item.action === 'open-shortcuts') {
      setPaletteInitialTab('shortcuts');
      setPaletteOpen(true);
      return;
    }
    if (item.action === 'toggle-theme') {
      handleToggleTheme();
      return;
    }
    if (item.tab === 'studio' && item.mediaType) {
      handleOpenStudio(item.mediaType, item.imageSubTab);
      showShortcutNotice(item.title);
    } else if (item.tab) {
      handleOpenTab(item.tab);
      showShortcutNotice(item.title);
    }
  };

  const shortcutStateRef = useRef({
    activeTab,
    activeMediaType,
    imageSubTab,
    paletteOpen,
    triggerStudioOperation,
    handleExecuteCommand,
    handleToggleTheme,
  });
  shortcutStateRef.current = {
    activeTab,
    activeMediaType,
    imageSubTab,
    paletteOpen,
    triggerStudioOperation,
    handleExecuteCommand,
    handleToggleTheme,
  };

  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target.isContentEditable
      );
    };

    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      // Ctrl+K / Cmd+K -> Toggle Command Palette
      if (mod && !e.altKey && key === 'k') {
        e.preventDefault();
        setPaletteInitialTab('commands');
        setPaletteOpen((prev) => !prev);
        return;
      }

      // Ctrl+Shift+E or Alt+E -> Trigger Encode
      if ((mod && e.shiftKey && key === 'e') || (e.altKey && !mod && !e.shiftKey && key === 'e')) {
        e.preventDefault();
        setPaletteOpen(false);
        shortcutStateRef.current.triggerStudioOperation('encode');
        return;
      }

      // Ctrl+Shift+D or Alt+D -> Trigger Decode
      if ((mod && e.shiftKey && key === 'd') || (e.altKey && !mod && !e.shiftKey && key === 'd')) {
        e.preventDefault();
        setPaletteOpen(false);
        shortcutStateRef.current.triggerStudioOperation('decode');
        return;
      }

      // Alt+G -> Jump directly to Stego-Dictionary
      if (e.altKey && !mod && key === 'g') {
        e.preventDefault();
        setPaletteOpen(false);
        setActiveTab('security');
        showShortcutNotice('Opened Stego-Dictionary');
        window.setTimeout(() => {
          document.getElementById('stego-dictionary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 240);
        return;
      }

      // Alt+T -> Toggle Theme (Slate / Midnight Blue)
      if (e.altKey && !mod && key === 't') {
        e.preventDefault();
        shortcutStateRef.current.handleToggleTheme();
        return;
      }

      // Alt+1..9 -> Fast Tab Switching
      if (e.altKey && !mod && ['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(e.key)) {
        e.preventDefault();
        setPaletteOpen(false);
        switch (e.key) {
          case '1':
            handleOpenTab('home');
            showShortcutNotice('Overview');
            break;
          case '2':
            handleOpenStudio('image', e.shiftKey ? 'decode' : 'encode');
            showShortcutNotice(e.shiftKey ? 'Image Studio · Decode' : 'Image Studio · Encode');
            break;
          case '3':
            handleOpenStudio('video');
            showShortcutNotice('Video Studio');
            break;
          case '4':
            handleOpenStudio('audio');
            showShortcutNotice('Audio Studio');
            break;
          case '5':
            handleOpenStudio('document');
            showShortcutNotice('Document Studio');
            break;
          case '6':
            handleOpenTab('steganalysis');
            showShortcutNotice('Steganalysis Hub');
            break;
          case '7':
            handleOpenTab('history');
            showShortcutNotice('Operation History Log');
            break;
          case '8':
            handleOpenTab('security');
            showShortcutNotice('Security Guide & Stego-Dictionary');
            break;
          case '9':
            handleOpenTab('feedback');
            showShortcutNotice('Feedback');
            break;
        }
        return;
      }

      // '?' outside input fields -> Open Shortcut Map
      if (e.key === '?' && !mod && !e.altKey && !isTypingTarget(e.target)) {
        e.preventDefault();
        setPaletteInitialTab('shortcuts');
        setPaletteOpen(true);
      }
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', onGlobalKeyDown);
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const activeViewKey =
    activeTab === 'studio' ? `studio-${activeMediaType}` : activeTab;

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        id="app-theme-container"
        animate={themeControls}
        className="min-h-screen bg-slate-950 text-slate-100 flex flex-col antialiased"
      >
        {/* Global Command Palette & Shortcut Manager */}
        <CommandPalette
          isOpen={paletteOpen}
          initialTab={paletteInitialTab}
          onClose={() => setPaletteOpen(false)}
          onExecuteCommand={handleExecuteCommand}
        />

        {/* Fleeting Keyboard Action Feedback */}
        {shortcutNotice && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 px-3.5 py-2 rounded-xl bg-slate-900 border border-emerald-500/40 shadow-xl text-xs font-medium text-emerald-300 flex items-center gap-2 pointer-events-none"
          >
            <Keyboard className="w-3.5 h-3.5 text-emerald-400" />
            <span>{shortcutNotice}</span>
          </div>
        )}

        {/* 3-Bars Sidebar Drawer */}
        <SidebarDrawer
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          activeMediaType={activeMediaType}
          onSelectMediaType={(type) => {
            setActiveMediaType(type);
            setActiveTab('studio');
          }}
          onSelectTab={handleOpenTab}
          activeTab={activeTab}
        />

        {/* Top Header with 3 Bars Button */}
        <Header
          onOpenSidebar={() => setSidebarOpen(true)}
          activeMediaType={activeMediaType}
          onSelectMediaType={(type) => {
            setActiveMediaType(type);
            setActiveTab('studio');
          }}
          activeTab={activeTab}
          setActiveTab={handleOpenTab}
          onOpenCommandPalette={() => {
            setPaletteInitialTab('commands');
            setPaletteOpen(true);
          }}
          currentLanguage={currentLanguage}
          isTranslating={isTranslating}
          onSelectLanguage={handleSelectLanguage}
        />

        {/* IP Geolocation Detection & Full-App Language Banner */}
        <LanguageBanner
          geoInfo={geoInfo}
          currentLanguage={currentLanguage}
          isTranslating={isTranslating}
          translationError={translationError}
          bannerDismissed={bannerDismissed}
          onSelectLanguage={handleSelectLanguage}
          onDismissBanner={handleDismissBanner}
          onDismissError={() => setTranslationError(null)}
        />

        {/* Main Content Area with Smooth Transitions */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeViewKey}
              initial={{ opacity: 0, y: 8 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: { duration: 0.18, ease: VIEW_EASE },
              }}
              exit={{
                opacity: 0,
                y: -6,
                transition: { duration: 0.12, ease: 'easeIn' },
              }}
            >
              {/* Introduction & Directory View */}
              {activeTab === 'home' && (
                <OverviewLanding
                  onOpenStudio={handleOpenStudio}
                  onOpenTab={handleOpenTab}
                />
              )}

              {/* Studio View */}
              {activeTab === 'studio' && (
                <div className="space-y-6">
                  {/* IMAGE STUDIO */}
                  {activeMediaType === 'image' && (
                    <div className="space-y-6">
                      {/* Image Subtabs Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
                        <div>
                          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-1">
                            <FileImage className="w-3.5 h-3.5" />
                            <span>RGB Bit-Plane Steganography</span>
                          </div>
                          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                            Image Carrier Studio
                          </h2>
                          <p className="text-xs text-slate-400">
                            Hide & extract password-protected secrets within lossless PNG and WebP images
                          </p>
                        </div>

                        <div className="relative flex items-center p-1 bg-slate-900 border border-slate-800 rounded-xl shrink-0">
                          <button
                            type="button"
                            onClick={() => setImageSubTab('encode')}
                            className={`relative z-10 flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              imageSubTab === 'encode'
                                ? 'text-slate-950 font-bold'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {imageSubTab === 'encode' && (
                              <motion.span
                                layoutId="image-subtab-indicator"
                                transition={{ duration: 0.18, ease: VIEW_EASE }}
                                className="absolute inset-0 rounded-lg bg-emerald-500 shadow-md shadow-emerald-500/20 -z-10"
                              />
                            )}
                            <Lock className="w-3.5 h-3.5" />
                            <span>Hide Message</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setImageSubTab('decode')}
                            className={`relative z-10 flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              imageSubTab === 'decode'
                                ? 'text-slate-950 font-bold'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {imageSubTab === 'decode' && (
                              <motion.span
                                layoutId="image-subtab-indicator"
                                transition={{ duration: 0.18, ease: VIEW_EASE }}
                                className="absolute inset-0 rounded-lg bg-emerald-500 shadow-md shadow-emerald-500/20 -z-10"
                              />
                            )}
                            <Eye className="w-3.5 h-3.5" />
                            <span>Extract Message</span>
                          </button>
                        </div>
                      </div>

                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                          key={imageSubTab}
                          initial={{ opacity: 0, x: imageSubTab === 'encode' ? -10 : 10 }}
                          animate={{
                            opacity: 1,
                            x: 0,
                            transition: { duration: 0.16, ease: VIEW_EASE },
                          }}
                          exit={{
                            opacity: 0,
                            x: imageSubTab === 'encode' ? 10 : -10,
                            transition: { duration: 0.1, ease: 'easeIn' },
                          }}
                        >
                          {imageSubTab === 'encode' ? (
                            <Encoder onSendToDecoder={handleSendToDecoder} />
                          ) : (
                            <Decoder
                              initialImageSrc={transferredImage}
                              initialPassword={transferredPassword}
                            />
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  )}

                  {/* VIDEO STUDIO */}
                  {activeMediaType === 'video' && <VideoStudio />}

                  {/* AUDIO STUDIO */}
                  {activeMediaType === 'audio' && <AudioStudio />}

                  {/* DOCUMENT STUDIO */}
                  {activeMediaType === 'document' && <DocumentStudio />}
                </div>
              )}

              {/* Dedicated Steganalysis Hub */}
              {activeTab === 'steganalysis' && <SteganalysisHub />}

              {/* Local Operation History Log */}
              {activeTab === 'history' && <HistoryLog onOpenStudio={handleOpenStudio} />}

              {/* Security Guide */}
              {activeTab === 'security' && <SecurityGuide />}

              {/* Feedback View */}
              {activeTab === 'feedback' && (
                <Feedback
                  onNavigateToEncode={() => {
                    setActiveMediaType('image');
                    setActiveTab('studio');
                    setImageSubTab('encode');
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950/90 py-6 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-center justify-between gap-4">
          <div className="text-slate-400 text-center lg:text-left">
            Steg Studio · Zero-Knowledge Client-Side Cryptography · Plausible Deniability
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5 text-slate-400">
            <button
              type="button"
              onClick={() => handleOpenTab('home')}
              className="hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Carrier Media
            </button>
            <button
              type="button"
              onClick={() => handleOpenTab('steganalysis')}
              className="hover:text-cyan-400 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanEye className="w-3.5 h-3.5" />
              <span>Steganalysis</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenTab('history')}
              className="hover:text-emerald-400 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>History</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenTab('security')}
              className="hover:text-emerald-400 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Security</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenTab('feedback')}
              className="hover:text-emerald-400 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Feedback</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPaletteInitialTab('shortcuts');
                setPaletteOpen(true);
              }}
              className="hover:text-cyan-400 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span>Shortcuts (Ctrl+K)</span>
            </button>

            {/* Footer Theme Switcher: Slate vs Midnight Blue High-Contrast */}
            <div
              id="footer-theme-toggle"
              role="group"
              aria-label="Color theme switcher"
              className="inline-flex items-center p-1 rounded-xl bg-slate-900 border border-slate-800 shrink-0"
            >
              <button
                id="theme-option-slate"
                type="button"
                aria-pressed={theme === 'slate'}
                onClick={() => handleSelectTheme('slate')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  theme === 'slate'
                    ? 'bg-slate-800 text-slate-100 border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Moon className="w-3 h-3" />
                <span>Slate</span>
              </button>
              <button
                id="theme-option-midnight"
                type="button"
                aria-pressed={theme === 'midnight'}
                onClick={() => handleSelectTheme('midnight')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  theme === 'midnight'
                    ? 'bg-cyan-500 text-slate-950 font-bold border border-cyan-400'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Contrast className="w-3 h-3" />
                <span>Midnight Blue</span>
              </button>
            </div>
          </div>
        </div>
      </footer>
      </motion.div>
    </MotionConfig>
  );
}
