import type { ThemeBaseProps, ThemePostProps } from '@/lib/theme-props';
import { loadThemeConfig } from '@/lib/theme';
import { normalizeOptimizeParams } from '@/lib/image-transform';
import { formatDate, generateSlug } from '@/lib/content';
import { escapeHtml } from '@/lib/escape';

export const MIST_THEME_ID = 'typecho-theme-mist';

export type MistSection = 'home' | 'articles' | 'notes' | 'about' | 'none';
export type MistContinuousLoadMode = 'manual' | 'auto-2' | 'infinite';
export type MistCommentComponentLoadMode = 'auto' | 'dwell' | 'manual';
export type MistCommentInitialLoadMode = 'manual' | 'auto-first' | 'auto-2' | 'infinite';

export interface MistSettings {
  githubUrl: string;
  socialUrl: string;
  email: string;
  continuousLoadMode: MistContinuousLoadMode;
  commentComponentLoadMode: MistCommentComponentLoadMode;
  commentInitialLoadMode: MistCommentInitialLoadMode;
  /** Query params appended to same-origin upload URLs in content bodies (EdgeOne). */
  imageOptimizeParams: string;
  /** Query params appended to thumbnail URLs; falls back to imageOptimizeParams when empty. */
  thumbOptimizeParams: string;
}

export function mistSettings(options: ThemeBaseProps['options']): MistSettings {
  const settings = loadThemeConfig(options, MIST_THEME_ID);
  const savedSettings = readSavedMistSettings(options);
  const legacyCommentMode = savedSettings?.commentInitialLoadMode;
  const componentLoadMode = Object.prototype.hasOwnProperty.call(savedSettings || {}, 'commentComponentLoadMode')
    ? settings.commentComponentLoadMode
    : legacyCommentMode === 'dwell' || legacyCommentMode === 'dwell-auto-2'
      ? 'dwell'
      : settings.commentComponentLoadMode;
  const imageOptimizeParams = normalizeOptimizeParams(settings.imageOptimizeParams);
  return {
    githubUrl: safeExternalUrl(settings.githubUrl),
    socialUrl: safeExternalUrl(settings.socialUrl),
    email: safeEmail(settings.email),
    continuousLoadMode: normalizeContinuousLoadMode(settings.continuousLoadMode),
    commentComponentLoadMode: normalizeCommentComponentLoadMode(componentLoadMode),
    commentInitialLoadMode: normalizeCommentInitialLoadMode(settings.commentInitialLoadMode),
    imageOptimizeParams,
    thumbOptimizeParams: normalizeOptimizeParams(settings.thumbOptimizeParams) || imageOptimizeParams,
  };
}

function readSavedMistSettings(options: ThemeBaseProps['options']): Record<string, unknown> | null {
  const raw = options?.[`theme:${MIST_THEME_ID}`];
  if (!raw) return null;
  try {
    const saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export function normalizeContinuousLoadMode(value: unknown): MistContinuousLoadMode {
  if (value === 'auto-2') return 'auto-2';
  return value === 'infinite' ? value : 'manual';
}

export function normalizeCommentComponentLoadMode(value: unknown): MistCommentComponentLoadMode {
  return value === 'dwell' || value === 'auto' ? value : 'manual';
}

export function normalizeCommentInitialLoadMode(value: unknown): MistCommentInitialLoadMode {
  if (value === 'auto-2' || value === 'dwell-auto-2') return 'auto-2';
  if (value === 'infinite') return 'infinite';
  if (value === 'manual') return 'manual';
  if (value === 'auto-first' || value === 'dwell' || value === 'auto') return 'auto-first';
  return 'manual';
}

export function safeExternalUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
  } catch {
    return '';
  }
}

export function safeEmail(value: unknown): string {
  if (typeof value !== 'string') return '';
  const email = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

export function formatMistDate(timestamp: number, format = 'Y-m-d', timezoneOffset = 28800): string {
  const dateFormat = format || 'Y-m-d';
  const tokens = dateFormat.replace(/\\./g, '');
  if (/[cU]/.test(tokens)) return formatDate(timestamp, dateFormat, timezoneOffset);
  // Preserve the site's date order and its choice of 12- or 24-hour time.
  const withMinutes = /[HhGg]/.test(tokens)
    ? dateFormat.replace(/\\.|[HhGg]/g, token => token.length === 1 && !tokens.includes('i') ? token + ':i' : token)
    : dateFormat + ' H:i';
  return formatDate(timestamp, withMinutes.replace(/:s\b/g, ''), timezoneOffset);
}

export function plainExcerpt(value: string, length = 150): string {
  const plain = value
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > length ? `${plain.slice(0, length).trim()}...` : plain;
}

export function readingMinutes(html: string): number {
  const characters = html.replace(/<[^>]*>/g, '').replace(/\s+/g, '').length;
  return Math.max(1, Math.ceil(characters / 420));
}

/** Hero summary: only Intelligence 智能摘要; empty when missing or password-locked. */
export function mistArticleSummary(
  post: Pick<ThemePostProps['post'], 'hasPassword' | 'passwordVerified'>,
  intelligenceSummary: string | null | undefined,
): string {
  if (post.hasPassword && !post.passwordVerified) return '';
  return (intelligenceSummary || '').trim();
}

export interface MistTocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

const TOC_HEADING_RE = /<(h[23])(\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
const TOC_EXISTING_ID_RE = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
const TOC_MIN_ITEMS = 2;

/**
 * Collect h2/h3 headings for the article TOC and ensure each has a unique id.
 * Returns an empty items list when there are fewer than two headings.
 */
export function prepareArticleToc(html: string): { html: string; items: MistTocItem[] } {
  if (!html) return { html: '', items: [] };

  const used = new Set<string>();
  const items: MistTocItem[] = [];

  const nextHtml = html.replace(TOC_HEADING_RE, (match, tag: string, attrs = '', inner: string) => {
    const text = plainHeadingText(inner);
    if (!text) return match;

    const level = Number(tag.slice(1)) as 2 | 3;
    const existing = TOC_EXISTING_ID_RE.exec(attrs)?.slice(1).find(Boolean)?.trim();
    let id = existing || generateSlug(text) || `section-${items.length + 1}`;
    const base = id;
    let suffix = 2;
    while (used.has(id)) id = `${base}-${suffix++}`;
    used.add(id);
    items.push({ id, text, level });

    if (existing) {
      if (existing === id) return match;
      const rewrittenAttrs = attrs.replace(TOC_EXISTING_ID_RE, ` id="${escapeHtml(id)}"`);
      return `<${tag}${rewrittenAttrs}>${inner}</${tag}>`;
    }

    const suffixAttrs = attrs ? `${attrs} id="${escapeHtml(id)}"` : ` id="${escapeHtml(id)}"`;
    return `<${tag}${suffixAttrs}>${inner}</${tag}>`;
  });

  if (items.length < TOC_MIN_ITEMS) return { html: nextHtml, items: [] };
  return { html: nextHtml, items };
}

function plainHeadingText(inner: string): string {
  return inner
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
