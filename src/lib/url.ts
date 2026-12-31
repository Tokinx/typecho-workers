export function normalizeHttpUrl(value: string): string | null {
  const raw = value.trim();
  if (!raw) return '';

  // Quotes and angle brackets have no valid unencoded role in an HTTP URL.
  // Reject them before parsing so legacy attribute rendering stays safe.
  if (/["'<>\u0000-\u001F\u007F]/.test(raw)) return null;

  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Theme images accept root-relative paths and explicit HTTP(S) URLs. */
export function themeImageUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const raw = value.trim();
  if (/["'<>\\\u0000-\u001F\u007F]/.test(raw)) return '';
  if (/^\/(?!\/)/.test(raw)) return raw;
  if (!/^https?:\/\//i.test(raw)) return '';
  const href = normalizeHttpUrl(raw);
  if (!href) return '';
  const url = new URL(href);
  return url.username || url.password ? '' : href;
}
