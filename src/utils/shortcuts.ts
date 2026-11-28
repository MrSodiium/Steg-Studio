import { AppTab } from '../components/Header';
import { MediaType } from '../types';

export type StudioActionType = 'encode' | 'decode';

export const STUDIO_ACTION_EVENT = 'steg-studio-keyboard-action';

export function dispatchStudioAction(action: StudioActionType): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<{ action: StudioActionType }>(STUDIO_ACTION_EVENT, {
        detail: { action },
      })
    );
  }
}

export interface ShortcutItem {
  id: string;
  title: string;
  description: string;
  category: 'Navigation' | 'Studio Actions' | 'Tools';
  keys: string[];
  tab?: AppTab;
  mediaType?: MediaType;
  imageSubTab?: 'encode' | 'decode';
  action?: StudioActionType | 'open-dictionary' | 'open-shortcuts' | 'toggle-theme';
}

export const KEYBOARD_SHORTCUTS: ShortcutItem[] = [
  {
    id: 'nav-overview',
    title: 'Go to Overview',
    description: 'Platform directory and studio capabilities overview',
    category: 'Navigation',
    keys: ['Alt', '1'],
    tab: 'home',
  },
  {
    id: 'nav-image-encode',
    title: 'Image Studio — Hide (Encode)',
    description: 'Open RGB Bit-Plane Image Encoder with batch & QR support',
    category: 'Navigation',
    keys: ['Alt', '2'],
    tab: 'studio',
    mediaType: 'image',
    imageSubTab: 'encode',
  },
  {
    id: 'nav-image-decode',
    title: 'Image Studio — Extract (Decode)',
    description: 'Open RGB Bit-Plane Image Decoder and header probe',
    category: 'Navigation',
    keys: ['Alt', 'Shift', '2'],
    tab: 'studio',
    mediaType: 'image',
    imageSubTab: 'decode',
  },
  {
    id: 'nav-video',
    title: 'Video Studio',
    description: 'Container atom & stream steganography workspace',
    category: 'Navigation',
    keys: ['Alt', '3'],
    tab: 'studio',
    mediaType: 'video',
  },
  {
    id: 'nav-audio',
    title: 'Audio Studio',
    description: '16-bit PCM WAV sample LSB encoding & waveform comparator',
    category: 'Navigation',
    keys: ['Alt', '4'],
    tab: 'studio',
    mediaType: 'audio',
  },
  {
    id: 'nav-document',
    title: 'Document Studio',
    description: 'Zero-width Unicode & EOF trailer document steganography',
    category: 'Navigation',
    keys: ['Alt', '5'],
    tab: 'studio',
    mediaType: 'document',
  },
  {
    id: 'nav-steganalysis',
    title: 'Steganalysis Hub',
    description: 'Chi-Square test, entropy heatmap inspector & forensic probes',
    category: 'Navigation',
    keys: ['Alt', '6'],
    tab: 'steganalysis',
  },
  {
    id: 'nav-history',
    title: 'Operation History Log',
    description: 'Filters, SHA-256 verification, encrypted backups & PDF audits',
    category: 'Navigation',
    keys: ['Alt', '7'],
    tab: 'history',
  },
  {
    id: 'nav-security',
    title: 'Security Guide & Stego-Dictionary',
    description: 'Zero-knowledge cryptography & steganography theory lexicon',
    category: 'Navigation',
    keys: ['Alt', '8'],
    tab: 'security',
  },
  {
    id: 'nav-feedback',
    title: 'Feedback & Diagnostics',
    description: 'Submit bug reports or feature feedback',
    category: 'Navigation',
    keys: ['Alt', '9'],
    tab: 'feedback',
  },
  {
    id: 'action-encode',
    title: 'Trigger Encode in Active Studio',
    description: 'Runs hide/encode on the active Image, Audio, Video, or Document studio',
    category: 'Studio Actions',
    keys: ['Ctrl', 'Shift', 'E'],
    action: 'encode',
  },
  {
    id: 'action-decode',
    title: 'Trigger Decode in Active Studio',
    description: 'Runs extract/decode on the active Image, Audio, Video, or Document studio',
    category: 'Studio Actions',
    keys: ['Ctrl', 'Shift', 'D'],
    action: 'decode',
  },
  {
    id: 'tool-dictionary',
    title: 'Open Stego-Dictionary',
    description: 'Jump directly to the steganography theory & detection encyclopedia',
    category: 'Tools',
    keys: ['Alt', 'G'],
    action: 'open-dictionary',
  },
  {
    id: 'tool-theme',
    title: 'Switch Theme (Slate / Midnight Blue)',
    description: 'Toggle between Slate dark and Midnight Blue high-contrast theme',
    category: 'Tools',
    keys: ['Alt', 'T'],
    action: 'toggle-theme',
  },
  {
    id: 'tool-palette',
    title: 'Toggle Command Palette & Shortcuts',
    description: 'Search views, run actions, or browse all keyboard shortcuts',
    category: 'Tools',
    keys: ['Ctrl', 'K'],
    action: 'open-shortcuts',
  },
];
