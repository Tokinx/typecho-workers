import { stripHtmlTags } from '@/lib/markdown';

// Use the first non-empty block. Rich markup stays in the full view only.
export function compactNoteExcerpt(html: string): string {
  const body = html.replace(/<p class="markdown-alert-title">[^<]*<\/p>/gi, '');
  for (const block of body.split(/<\/(?:p|li|h[1-6]|pre|blockquote|tr)>/i)) {
    // Inline emphasis and links must not introduce spaces around punctuation.
    const inline = block.replace(/<\/?(?:a|strong|em|b|i|span|code|del|ins)\b[^>]*>/gi, '');
    const text = stripHtmlTags(inline.replace(/&nbsp;/gi, ' '))
      .replace(/&(amp|lt|gt|quot|#39);/g, (_, key: string) => entities[key]!);
    if (text) return text.length > 200 ? Array.from(text).slice(0, 200).join('') + '…' : text;
  }
  return '查看附件';
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
