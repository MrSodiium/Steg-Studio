import { getLanguageOption } from './countryLanguageMap';

const CACHE_PREFIX = 'steg_studio_i18n_v1_';
const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const;

const originalTextMap = new WeakMap<Text, string>();
const originalAttrMap = new WeakMap<Element, Partial<Record<(typeof TRANSLATABLE_ATTRS)[number], string>>>();
const memoryCache = new Map<string, Map<string, string>>();

let activeLangCode = 'en';
let observer: MutationObserver | null = null;
let flushTimer: number | null = null;
let isApplyingMutations = false;
let activeJobId = 0;

export interface TranslationProgressCallbacks {
  onStart?: () => void;
  onFinish?: () => void;
  onError?: (message: string) => void;
}

let currentCallbacks: TranslationProgressCallbacks = {};

function getLangCache(langCode: string): Map<string, string> {
  let cache = memoryCache.get(langCode);
  if (cache) return cache;

  cache = new Map<string, string>();
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${CACHE_PREFIX}${langCode}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === 'string') {
              cache.set(k, v);
            }
          }
        }
      }
    } catch {
      // ignore corrupted cache
    }
  }
  memoryCache.set(langCode, cache);
  return cache;
}

function persistLangCache(langCode: string, cache: Map<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    // Cap persisted dictionary to 800 most recent entries to keep localStorage fast
    const entries = Array.from(cache.entries());
    const trimmed = entries.length > 800 ? entries.slice(entries.length - 800) : entries;
    const obj: Record<string, string> = {};
    for (const [k, v] of trimmed) {
      obj[k] = v;
    }
    window.localStorage.setItem(`${CACHE_PREFIX}${langCode}`, JSON.stringify(obj));
  } catch {
    // ignore storage quota errors
  }
}

function shouldSkipElement(el: Element | null): boolean {
  let curr: Element | null = el;
  while (curr) {
    const tag = curr.tagName;
    if (
      tag === 'SCRIPT' ||
      tag === 'STYLE' ||
      tag === 'NOSCRIPT' ||
      tag === 'SVG' ||
      tag === 'CANVAS' ||
      tag === 'CODE' ||
      tag === 'PRE' ||
      tag === 'KBD'
    ) {
      return true;
    }
    if (curr.getAttribute('data-no-translate') === 'true') {
      return true;
    }
    curr = curr.parentElement;
  }
  return false;
}

function isTranslatableText(trimmed: string): boolean {
  if (!trimmed || trimmed.length < 2) return false;
  // Must contain at least one letter (avoid translating pure numbers, symbols, punctuation, timestamps)
  if (!/\p{L}/u.test(trimmed)) return false;
  // Skip standalone SHA-256 hex digests or long continuous hex/base64 tokens
  if (/^[0-9a-f]{16,}$/i.test(trimmed)) return false;
  // Skip standalone technical units/acronyms like "AES-256-GCM", "SHA-256", "PNG", "WAV"
  if (/^(AES-256-GCM|PBKDF2|SHA-256|LSB|DCT|DWT|PNG|JPEG|WebP|WAV|MP4|PDF|JSON|UTF-8|RGB|dB|PSNR|MSE|SNR|QR)$/i.test(trimmed)) {
    return false;
  }
  return true;
}

function splitWhitespace(raw: string): { leading: string; core: string; trailing: string } {
  const match = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!match) return { leading: '', core: raw, trailing: '' };
  return { leading: match[1], core: match[2], trailing: match[3] };
}

function collectTranslatableTargets(root: Element): {
  textTargets: Array<{ node: Text; leading: string; core: string; trailing: string }>;
  attrTargets: Array<{ el: Element; attr: (typeof TRANSLATABLE_ATTRS)[number]; original: string }>;
} {
  const textTargets: Array<{ node: Text; leading: string; core: string; trailing: string }> = [];
  const attrTargets: Array<{ el: Element; attr: (typeof TRANSLATABLE_ATTRS)[number]; original: string }> = [];

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let current: Node | null = walker.currentNode;

  while (current) {
    if (current.nodeType === Node.TEXT_NODE) {
      const textNode = current as Text;
      const parent = textNode.parentElement;
      if (parent && !shouldSkipElement(parent)) {
        if (!originalTextMap.has(textNode)) {
          originalTextMap.set(textNode, textNode.nodeValue ?? '');
        }
        const orig = originalTextMap.get(textNode) ?? '';
        const { leading, core, trailing } = splitWhitespace(orig);
        if (isTranslatableText(core)) {
          textTargets.push({ node: textNode, leading, core, trailing });
        }
      }
    } else if (current.nodeType === Node.ELEMENT_NODE) {
      const el = current as Element;
      if (!shouldSkipElement(el)) {
        let savedAttrs = originalAttrMap.get(el);
        for (const attr of TRANSLATABLE_ATTRS) {
          const val = el.getAttribute(attr);
          if (val !== null) {
            if (!savedAttrs) {
              savedAttrs = {};
              originalAttrMap.set(el, savedAttrs);
            }
            if (savedAttrs[attr] === undefined) {
              savedAttrs[attr] = val;
            }
            const origAttr = savedAttrs[attr] ?? val;
            const trimmed = origAttr.trim();
            if (isTranslatableText(trimmed)) {
              attrTargets.push({ el, attr, original: origAttr });
            }
          }
        }
      }
    }
    current = walker.nextNode();
  }

  return { textTargets, attrTargets };
}

function restoreEnglishDom(root: Element): void {
  isApplyingMutations = true;
  try {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let current: Node | null = walker.currentNode;
    while (current) {
      if (current.nodeType === Node.TEXT_NODE) {
        const textNode = current as Text;
        const orig = originalTextMap.get(textNode);
        if (orig !== undefined && textNode.nodeValue !== orig) {
          textNode.nodeValue = orig;
        }
      } else if (current.nodeType === Node.ELEMENT_NODE) {
        const el = current as Element;
        const savedAttrs = originalAttrMap.get(el);
        if (savedAttrs) {
          for (const attr of TRANSLATABLE_ATTRS) {
            const origAttr = savedAttrs[attr];
            if (origAttr !== undefined && el.getAttribute(attr) !== origAttr) {
              el.setAttribute(attr, origAttr);
            }
          }
        }
      }
      current = walker.nextNode();
    }
  } finally {
    observer?.takeRecords();
    isApplyingMutations = false;
  }
}

async function fetchTranslationsBatch(
  texts: string[],
  langCode: string,
  langName: string
): Promise<string[]> {
  const response = await fetch('/api/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetLanguageCode: langCode,
      targetLanguageName: langName,
      texts,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    translations?: string[];
    error?: string;
  };

  if (!response.ok || !Array.isArray(payload.translations)) {
    throw new Error(payload.error || `Translation failed (HTTP ${response.status}).`);
  }

  return payload.translations;
}

async function translateRootDom(langCode: string, jobId: number): Promise<void> {
  const root = document.getElementById('root');
  if (!root || langCode === 'en') return;

  const langMeta = getLanguageOption(langCode);
  const cache = getLangCache(langCode);
  const { textTargets, attrTargets } = collectTranslatableTargets(root);

  // Apply already-cached translations immediately
  const missingSet = new Set<string>();
  isApplyingMutations = true;
  try {
    for (const item of textTargets) {
      const cached = cache.get(item.core);
      if (cached !== undefined) {
        const nextVal = `${item.leading}${cached}${item.trailing}`;
        if (item.node.nodeValue !== nextVal) {
          item.node.nodeValue = nextVal;
        }
      } else {
        missingSet.add(item.core);
      }
    }

    for (const item of attrTargets) {
      const trimmed = item.original.trim();
      const cached = cache.get(trimmed);
      if (cached !== undefined) {
        if (item.el.getAttribute(item.attr) !== cached) {
          item.el.setAttribute(item.attr, cached);
        }
      } else {
        missingSet.add(trimmed);
      }
    }
  } finally {
    observer?.takeRecords();
    isApplyingMutations = false;
  }

  const missing = Array.from(missingSet);
  if (missing.length === 0) {
    return;
  }

  currentCallbacks.onStart?.();

  try {
    const CHUNK_SIZE = 45;
    const chunks: string[][] = [];
    for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
      chunks.push(missing.slice(i, i + CHUNK_SIZE));
    }

    // Process up to 2 chunks concurrently
    for (let i = 0; i < chunks.length; i += 2) {
      if (jobId !== activeJobId || activeLangCode !== langCode) return;
      const pair = chunks.slice(i, i + 2);
      const results = await Promise.all(
        pair.map((chunk) => fetchTranslationsBatch(chunk, langCode, langMeta.name))
      );

      if (jobId !== activeJobId || activeLangCode !== langCode) return;

      pair.forEach((chunk, chunkIdx) => {
        const translatedChunk = results[chunkIdx];
        chunk.forEach((sourceStr, idx) => {
          const targetStr = translatedChunk?.[idx];
          if (typeof targetStr === 'string' && targetStr.trim().length > 0) {
            cache.set(sourceStr, targetStr);
          }
        });
      });

      // Re-apply freshly translated chunks to DOM immediately so UI populates progressively
      const latestTargets = collectTranslatableTargets(root);
      isApplyingMutations = true;
      try {
        for (const item of latestTargets.textTargets) {
          const translated = cache.get(item.core);
          if (translated !== undefined) {
            const nextVal = `${item.leading}${translated}${item.trailing}`;
            if (item.node.nodeValue !== nextVal) {
              item.node.nodeValue = nextVal;
            }
          }
        }
        for (const item of latestTargets.attrTargets) {
          const translated = cache.get(item.original.trim());
          if (translated !== undefined && item.el.getAttribute(item.attr) !== translated) {
            item.el.setAttribute(item.attr, translated);
          }
        }
      } finally {
        observer?.takeRecords();
        isApplyingMutations = false;
      }
    }

    persistLangCache(langCode, cache);
  } catch (err: unknown) {
    if (jobId === activeJobId) {
      currentCallbacks.onError?.(
        err instanceof Error ? err.message : 'Unable to translate page text right now.'
      );
    }
  } finally {
    if (jobId === activeJobId) {
      currentCallbacks.onFinish?.();
    }
  }
}

function scheduleTranslateFlush(): void {
  if (activeLangCode === 'en') return;
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
  }
  const jobId = activeJobId;
  const lang = activeLangCode;
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    void translateRootDom(lang, jobId);
  }, 60);
}

function startObserver(): void {
  stopObserver();
  const root = document.getElementById('root');
  if (!root) return;

  observer = new MutationObserver((mutations) => {
    if (isApplyingMutations || activeLangCode === 'en') return;
    let hasRelevantMutation = false;
    for (const m of mutations) {
      if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
        const textNode = m.target as Text;
        if (!shouldSkipElement(textNode.parentElement)) {
          originalTextMap.set(textNode, textNode.nodeValue ?? '');
          hasRelevantMutation = true;
        }
      } else if (m.type === 'childList') {
        hasRelevantMutation = true;
      }
    }
    if (hasRelevantMutation) {
      scheduleTranslateFlush();
    }
  });

  observer.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
  });
}

export function stopObserver(): void {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
}

export async function applyAppLanguage(
  langCode: string,
  callbacks?: TranslationProgressCallbacks
): Promise<void> {
  if (callbacks) {
    currentCallbacks = callbacks;
  }

  activeJobId++;
  const jobId = activeJobId;
  activeLangCode = langCode || 'en';

  const langMeta = getLanguageOption(activeLangCode);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = langMeta.code;
    document.documentElement.dir = langMeta.rtl ? 'rtl' : 'ltr';
  }

  const root = document.getElementById('root');
  if (!root) return;

  if (activeLangCode === 'en') {
    stopObserver();
    restoreEnglishDom(root);
    currentCallbacks.onFinish?.();
    return;
  }

  // First restore clean English source nodes before translating into a new non-English target
  restoreEnglishDom(root);
  startObserver();
  await translateRootDom(activeLangCode, jobId);
}
