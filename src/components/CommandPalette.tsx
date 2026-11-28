import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Command,
  Keyboard,
  ArrowRight,
  Lock,
  Eye,
  Compass,
  FileImage,
  Video,
  Music,
  FileText,
  ScanEye,
  History,
  ShieldCheck,
  MessageSquare,
  BookOpen,
  X,
} from 'lucide-react';
import { KEYBOARD_SHORTCUTS, ShortcutItem } from '../utils/shortcuts';

interface CommandPaletteProps {
  isOpen: boolean;
  initialTab?: 'commands' | 'shortcuts';
  onClose: () => void;
  onExecuteCommand: (item: ShortcutItem) => void;
}

function getCommandIcon(item: ShortcutItem): React.ElementType {
  if (item.action === 'encode') return Lock;
  if (item.action === 'decode') return Eye;
  if (item.action === 'open-dictionary') return BookOpen;
  if (item.action === 'open-shortcuts') return Keyboard;
  if (item.tab === 'home') return Compass;
  if (item.tab === 'steganalysis') return ScanEye;
  if (item.tab === 'history') return History;
  if (item.tab === 'security') return ShieldCheck;
  if (item.tab === 'feedback') return MessageSquare;
  if (item.mediaType === 'video') return Video;
  if (item.mediaType === 'audio') return Music;
  if (item.mediaType === 'document') return FileText;
  return FileImage;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  initialTab = 'commands',
  onClose,
  onExecuteCommand,
}) => {
  const [mode, setMode] = useState<'commands' | 'shortcuts'>(initialTab);
  const [query, setQuery] = useState<string>('');
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialTab);
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
    }
  }, [isOpen, initialTab]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = KEYBOARD_SHORTCUTS.filter((item) => item.id !== 'tool-palette');
    if (!q) return base;
    return base.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.keys.join(' ').toLowerCase().includes(q)
    );
  }, [query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, mode]);

  useEffect(() => {
    if (!isOpen || mode !== 'commands') return;
    const container = listRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(`[data-cmd-index="${activeIndex}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, isOpen, mode]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }

    if (mode !== 'commands' || filteredItems.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(filteredItems.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selected = filteredItems[activeIndex];
      if (selected) {
        onExecuteCommand(selected);
        onClose();
      }
    }
  };

  const categories: Array<ShortcutItem['category']> = ['Studio Actions', 'Navigation', 'Tools'];

  return (
    <div
      id="command-palette-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="command-palette-title"
      onClick={onClose}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4 pb-8 animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-slate-900 border border-slate-700/90 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[78vh]"
      >
        {/* Top Search & Mode Header */}
        <div className="p-3.5 border-b border-slate-800 flex items-center gap-3 bg-slate-950/60">
          <div className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 shrink-0">
            <Command className="w-4 h-4" />
          </div>

          <div className="relative flex-1 min-w-0">
            <label htmlFor="command-palette-input" id="command-palette-title" className="sr-only">
              Steg Studio Command Palette and Keyboard Shortcuts
            </label>
            <Search className="w-4 h-4 text-slate-500 absolute left-0 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="command-palette-input"
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (mode !== 'commands') setMode('commands');
              }}
              placeholder="Jump to studio tab, Stego-Dictionary, or trigger Encode / Decode..."
              className="w-full pl-6 pr-2 py-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <div
            role="tablist"
            aria-label="Command palette mode"
            className="flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-lg shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'commands'}
              onClick={() => setMode('commands')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'commands'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Commands
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'shortcuts'}
              onClick={() => setMode('shortcuts')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'shortcuts'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Shortcut Map
            </button>
          </div>

          <button
            type="button"
            aria-label="Close command palette"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {mode === 'commands' ? (
          <div
            ref={listRef}
            role="listbox"
            aria-label="Available navigation and studio actions"
            className="overflow-y-auto p-2 space-y-1 flex-1"
          >
            {filteredItems.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-300">
                  No commands match &ldquo;{query}&rdquo;
                </p>
                <p className="text-xs text-slate-500">
                  Try searching for Encode, Decode, Image, Audio, History, or Steganalysis.
                </p>
              </div>
            ) : (
              filteredItems.map((item, idx) => {
                const Icon = getCommandIcon(item);
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-cmd-index={idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onExecuteCommand(item);
                      onClose();
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-800/90 border-emerald-500/40 text-white'
                        : 'bg-transparent border-transparent text-slate-300 hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`p-2 rounded-lg border shrink-0 ${
                          isSelected
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold truncate">{item.title}</span>
                          <span className="text-[11px] text-slate-500 shrink-0">
                            · {item.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((keyLabel) => (
                        <kbd
                          key={keyLabel}
                          className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 font-mono text-[10px] text-slate-300"
                        >
                          {keyLabel}
                        </kbd>
                      ))}
                      {isSelected && <ArrowRight className="w-3.5 h-3.5 text-emerald-400 ml-1" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <div className="overflow-y-auto p-4 space-y-5 flex-1">
            {categories.map((cat) => {
              const items = KEYBOARD_SHORTCUTS.filter((i) => i.category === cat);
              return (
                <div key={cat} className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-400 px-1">{cat}</h3>
                  <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-slate-950/60">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-200">{item.title}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {item.description}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.keys.map((keyLabel) => (
                            <kbd
                              key={keyLabel}
                              className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[11px] text-emerald-300"
                            >
                              {keyLabel}
                            </kbd>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>Inside Image Encoder or Decoder forms, press</span>
              <span className="inline-flex items-center gap-1 font-mono text-slate-200">
                <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[11px]">
                  Ctrl
                </kbd>
                <span>+</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[11px]">
                  Enter
                </kbd>
                <span className="font-sans text-slate-400 ml-1">to execute immediately</span>
              </span>
            </div>
          </div>
        )}

        {/* Footer Hint Bar */}
        <div className="px-4 py-2.5 border-t border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[10px] text-slate-300">
                ↑↓
              </kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[10px] text-slate-300">
                Enter
              </kbd>
              <span>Execute</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[10px] text-slate-300">
                Esc
              </kbd>
              <span>Close</span>
            </span>
          </div>
          <span className="font-mono text-slate-500">Press ? anytime for shortcut map</span>
        </div>
      </div>
    </div>
  );
};
