import React, { useEffect, useState } from 'react';
import {
  Menu,
  Lock,
  FileImage,
  Video,
  Music,
  FileText,
  ScanEye,
  ShieldCheck,
  MessageSquare,
  Compass,
  History,
  Command,
  Globe,
  Loader2
} from 'lucide-react';
import { MediaType } from '../types';
import { getHistoryLog, HISTORY_UPDATED_EVENT } from '../utils/historyLog';
import { LANGUAGE_CATALOG } from '../utils/countryLanguageMap';

export type AppTab = 'home' | 'studio' | 'steganalysis' | 'history' | 'security' | 'feedback';

interface HeaderProps {
  onOpenSidebar: () => void;
  activeMediaType: MediaType;
  onSelectMediaType: (type: MediaType) => void;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  onOpenCommandPalette?: () => void;
  currentLanguage?: string;
  isTranslating?: boolean;
  onSelectLanguage?: (code: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenSidebar,
  activeMediaType,
  onSelectMediaType,
  activeTab,
  setActiveTab,
  onOpenCommandPalette,
  currentLanguage = 'en',
  isTranslating = false,
  onSelectLanguage,
}) => {
  const mediaIcons = {
    image: FileImage,
    video: Video,
    audio: Music,
    document: FileText,
  };

  const [historyCount, setHistoryCount] = useState<number>(() => getHistoryLog().length);

  useEffect(() => {
    const sync = () => setHistoryCount(getHistoryLog().length);
    window.addEventListener(HISTORY_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(HISTORY_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const ActiveMediaIcon = mediaIcons[activeMediaType];

  return (
    <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col lg:flex-row items-center justify-between gap-3">
        {/* Left Side: Menu Drawer Trigger + Brand */}
        <div className="flex items-center justify-between w-full lg:w-auto gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenSidebar}
              className="p-2 sm:p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition-all shadow-sm flex items-center gap-2 group cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500/50 whitespace-nowrap shrink-0"
              title="Open media selection menu (Image, Video, Audio, Document)"
              aria-label="Open carrier media selector menu"
            >
              <Menu className="w-5 h-5 text-emerald-400" />
              <span className="hidden sm:inline text-xs font-semibold text-slate-300 group-hover:text-white">
                Media Types
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="flex items-center gap-2.5 text-left cursor-pointer group focus:outline-none whitespace-nowrap shrink-0"
              title="Return to Steg Studio overview"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center shadow-lg shadow-emerald-500/20 ring-1 ring-emerald-400/30">
                <Lock className="w-4 h-4 text-white" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white group-hover:text-emerald-400 transition-colors">
                  Steg Studio
                </h1>
              </div>
            </button>
          </div>

          {/* Mobile Current Media Badge */}
          <button
            type="button"
            onClick={onOpenSidebar}
            className="lg:hidden flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 whitespace-nowrap shrink-0"
          >
            <ActiveMediaIcon className="w-3.5 h-3.5 text-emerald-400" />
            <span className="capitalize">{activeTab === 'home' ? 'Overview' : activeMediaType}</span>
          </button>
        </div>

        {/* Center / Right: Overview + Media Switcher + Main Navigation */}
        <div className="flex flex-wrap items-center justify-center gap-2 w-full lg:w-auto">
          {/* Overview Button */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'home'
                ? 'bg-slate-800 text-emerald-400 border-emerald-500/40 font-bold'
                : 'bg-slate-900/60 border-slate-800/80 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Overview</span>
          </button>

          {/* Media Quick Switcher */}
          <div className="hidden sm:flex items-center p-1 bg-slate-900 border border-slate-800 rounded-xl">
            {(['image', 'video', 'audio', 'document'] as MediaType[]).map((type) => {
              const Icon = mediaIcons[type];
              const isCurrent = activeMediaType === type && activeTab === 'studio';
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    onSelectMediaType(type);
                    setActiveTab('studio');
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isCurrent
                      ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{type}</span>
                </button>
              );
            })}
          </div>

          {/* Steganalysis Tab */}
          <button
            type="button"
            onClick={() => setActiveTab('steganalysis')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all border whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'steganalysis'
                ? 'bg-cyan-500 text-slate-950 font-bold border-cyan-400 shadow-md shadow-cyan-500/25'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            <ScanEye className={`w-4 h-4 ${activeTab === 'steganalysis' ? 'text-slate-950' : 'text-cyan-400'}`} />
            <span>Steganalysis</span>
          </button>

          {/* History Tab */}
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'history'
                ? 'bg-slate-800 text-emerald-400 border-emerald-500/30 font-bold'
                : 'bg-slate-900/60 border-slate-800/80 text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden md:inline">History</span>
            {historyCount > 0 && (
              <span className="font-mono tabular-nums text-[11px] text-emerald-400">
                ({historyCount})
              </span>
            )}
          </button>

          {/* Security Tab */}
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'security'
                ? 'bg-slate-800 text-emerald-400 border-emerald-500/30 font-bold'
                : 'bg-slate-900/60 border-slate-800/80 text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Security</span>
          </button>

          {/* Feedback Tab */}
          <button
            type="button"
            onClick={() => setActiveTab('feedback')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'feedback'
                ? 'bg-slate-800 text-emerald-400 border-emerald-500/30 font-bold'
                : 'bg-slate-900/60 border-slate-800/80 text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Feedback</span>
          </button>

          {/* Global Language Selector */}
          {onSelectLanguage && (
            <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-colors shrink-0">
              {isTranslating ? (
                <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
              ) : (
                <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              )}
              <select
                id="header-language-select"
                aria-label="Interface language"
                title="Switch interface language"
                data-no-translate="true"
                value={currentLanguage}
                onChange={(e) => onSelectLanguage(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none cursor-pointer max-w-[115px] truncate"
              >
                {LANGUAGE_CATALOG.map((lang) => (
                  <option
                    key={lang.code}
                    value={lang.code}
                    data-no-translate="true"
                    className="bg-slate-900 text-slate-100"
                  >
                    {lang.nativeName}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Command Palette / Keyboard Shortcuts Trigger */}
          {onOpenCommandPalette && (
            <button
              id="header-command-palette-btn"
              type="button"
              onClick={onOpenCommandPalette}
              title="Open navigation & action shortcuts (Ctrl+K)"
              aria-label="Open keyboard shortcut command palette (Ctrl+K)"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Command className="w-3.5 h-3.5 text-cyan-400" />
              <kbd className="font-mono text-[10px] text-slate-400">Ctrl+K</kbd>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
