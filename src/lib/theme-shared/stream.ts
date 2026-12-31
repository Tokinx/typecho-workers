import type { ThemeNotesStreamMode } from 'typecho-plugin-notes';

/** The route and both renderers must agree on which stream owns pagination. */
export function resolveStream(params: URLSearchParams, notesEnabled: boolean): ThemeNotesStreamMode | 'posts' {
  if (!notesEnabled) return 'posts';
  if (params.get('topic') || params.get('stream') === 'notes') return 'notes';
  return params.get('stream') === 'posts' ? 'posts' : 'mixed';
}
