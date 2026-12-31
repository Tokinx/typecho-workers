import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getThemeConfigDefaults, getThemeStylesheets, registerTheme } from '@/lib/theme';
import { compactNoteExcerpt } from '../../src/themes/typecho-theme-mist/components/compact';
import { resolveStream } from '@/lib/theme-shared/stream';
import { formatMistDate, mistSettings } from '../../src/themes/typecho-theme-mist/components/mist';

const id = 'typecho-theme-mist';
const read = (file: string, theme = id) => readFileSync(join(process.cwd(), 'src/themes', theme, file), 'utf8');
const component = (file: string) => read('components/' + file + '.astro');
const manifest = JSON.parse(read('theme.json'));

describe('Mist', () => {
  it('registers a complete public theme with only its own stylesheet', () => {
    expect(manifest).toMatchObject({ id, name: 'Mist', commentsMode: 'api', publicHtml: true });
    expect(JSON.parse(read('package.json')).keywords).toEqual(expect.arrayContaining(['typecho', 'theme']));
    registerTheme(id, manifest, '/themes/' + id + '/style.css');
    expect(getThemeStylesheets(id)).toEqual(['/themes/' + id + '/style.css']);
    expect(getThemeConfigDefaults(id)).toMatchObject({ colorMode: 'system', logoUrl: '', bannerUrl: '', imagePreview: 'on' });
    for (const name of ['Index', 'Archive', 'Post', 'Page', 'NotFound']) {
      expect(component(name)).toContain("import Shell from './Shell.astro'");
    }
  });

  it('respects the Intelligence switch when loading article summaries', () => {
    expect(component('Post')).toContain('await readThemeSummary(db, post.cid, options)');
  });

  it('keeps navigation targets, templates, styles and scripts in the Mist namespace', () => {
    const root = join(process.cwd(), 'src/themes', id);
    for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (/\.(astro|ts|css|svg|json)$/.test(file)) expect(read(file), file).not.toMatch(/warm/i);
    }
    const shell = component('Shell');
    expect(shell).toContain('<main id="mist-content" tabindex="-1">');
    expect(shell.match(/href="#mist-content"/g)).toHaveLength(2);
    expect(shell).toContain('bodyClass="mist-theme"');
    expect(component('MistComments')).toContain('data-comment-form-actions');
    expect(component('MistComments')).toContain('data-comment-form-inner');
  });

  it('inherits all Warm controls but reads only its own saved values', () => {
    expect(manifest.config).toMatchObject(JSON.parse(read('theme.json', 'typecho-theme-warm')).config);
    const options = {
      theme: id,
      'theme:typecho-theme-warm': JSON.stringify({ continuousLoadMode: 'infinite', email: 'warm@example.org' }),
      ['theme:' + id]: JSON.stringify({
        continuousLoadMode: 'auto-2', commentComponentLoadMode: 'dwell', commentInitialLoadMode: 'auto-first',
        imageOptimizeParams: '?quality=80', githubUrl: 'javascript:alert(1)',
      }),
    };
    expect(mistSettings(options as unknown as Parameters<typeof mistSettings>[0])).toMatchObject({
      continuousLoadMode: 'auto-2', commentComponentLoadMode: 'dwell', commentInitialLoadMode: 'auto-first',
      email: '', githubUrl: '', thumbOptimizeParams: 'quality=80',
    });
  });

  it.each([
    ['', true, 'mixed'], ['stream=posts', true, 'posts'], ['stream=notes', true, 'notes'],
    ['stream=posts&topic=walk', true, 'notes'], ['stream=posts&topic=', true, 'posts'],
    ['stream=notes&topic=walk', false, 'posts'],
  ] as const)('selects %s with Notes enabled=%s', (query, enabled, stream) => {
    expect(resolveStream(new URLSearchParams(query), enabled)).toBe(stream);
  });

  it('keeps the search focus ring inside the scrollable sidebar', () => {
    const focus = read('style.css').match(/#mist-search input:focus-visible\s*\{([^}]+)\}/)?.[1];
    expect(focus).toContain('outline: 2px solid var(--mist-muted)');
    expect(focus).toContain('outline-offset: -2px');
  });

  it('groups only category links under the article menu', () => {
    const shell = read('components/Shell.astro');
    const menu = shell.match(/<nav id="mist-nav"[\s\S]*?<\/nav>/)![0];
    expect(menu).toMatch(/<details[^>]*>\s*<summary[^>]*>[\s\S]*?文章\s*<svg[^>]*mist-disclosure[\s\S]*?<\/svg>\s*<\/summary>[\s\S]*?categories.map[\s\S]*?<\/details>/);
    expect(menu).not.toMatch(/归档|分类|全部文章|view=archive/);
    expect(menu).toContain('c === selectedCategory');
    expect(menu).toContain('categories.length ?');
  });

  it('selects the article’s first category on expansion without opening it on arrival', () => {
    expect(component('Post')).toContain('articleCategorySlug={isNote ? undefined : categories[0]?.slug}');
    const shell = component('Shell');
    expect(shell).toContain('categories.find(c => c.slug === Astro.props.articleCategorySlug)');
    expect(shell).toContain('<details open={!!archiveCategory}>');
    expect(shell).toContain("archiveCategory ? 'page' : 'location'");
  });

  it('rounds loading controls and reply notices without a left rule', () => {
    const css = read('style.css');
    for (const selector of ['.mist-replying', '.mist-comment-pagination button[data-comment-load-more]', '.mist-note__images-more', '.mist-note__attachment']) {
      const rule = css.split('\n' + selector + ' {')[1]?.split('}')[0];
      expect(rule).toContain('border-radius: var(--mist-radius)');
    }
    expect(css.split('.mist-replying {')[1].split('}')[0]).not.toContain('border-left');
  });

  it('renders the active article menu with a centered SVG disclosure', () => {
    const css = read('style.css');
    expect(component('Shell')).toContain('class="mist-icon mist-disclosure"');
    expect(css).toContain('details[open] .mist-disclosure path:last-child');
    expect(css).toContain('#mist-nav details:not([open]) > summary:is(:hover, .is-active)');
    expect(css).toMatch(/#mist-nav \[aria-current\],[^{]+\{\s*background: var\(--mist-surface\)/);
  });

  it('uses minute precision across post and note listings and detail pages', () => {
    const timestamp = Date.UTC(2026, 11, 31, 11, 20, 54) / 1000;
    expect(formatMistDate(timestamp)).toBe('2026-12-31 19:20');
    expect(formatMistDate(timestamp, 'Y/m/d H:i:s', 0)).toBe('2026/12/31 11:20');
    expect(formatMistDate(timestamp, 'm-d g:i a')).toBe('12-31 7:20 pm');
    expect(formatMistDate(timestamp, 'Y-m-d H')).toBe('2026-12-31 19:20');
    for (const name of ['Index', 'Post', 'Archive']) {
      expect(component(name)).toMatch(/formatMistDate\(\w+.created, options.postDateFormat, options.timezone\)/);
    }
  });

  it('shares article typography and limits only single-image note grids to 460px', () => {
    expect(component('Shell')).not.toContain('笔记详情');
    expect(component('Post')).toContain('class="mist-prose"');
    expect(component('Post')).toMatch(/<MistNoteMedia\s+note=\{note\}/);
    expect(component('MistNoteMedia')).not.toContain('mist-note__images--detail');
    const css = read('style.css');
    expect(css).not.toMatch(/mist-note-prose|mist-note__images--detail/);
    expect(css).toContain('.mist-note__images.has-1 { max-width: 460px; }');
    expect(css).not.toMatch(/\.mist-note__images(?:\.has-[234])?\s*\{[^}]*max-width/);
    expect(read('style.css')).toMatch(/\.mist-note__images \{[^}]+grid-template-columns: minmax\(0, 1fr\)/);
    expect(component('MistComments')).toContain('data-cancel-reply>取消回复</button>');
  });

  it('clears the last blockquote child margin even when alert spacing applies', () => {
    const css = read('style.css');
    expect(css).toMatch(/\.mist-prose blockquote > :last-child,\s*\.mist-note__content blockquote > :last-child\s*\{\s*margin-bottom: 0 !important;/);
  });

  it('colors alert titles and borders by type in both modes without recoloring ordinary quotes', () => {
    const css = read('style.css');
    for (const [variant, color] of Object.entries({ note: '#5b8ab5', tip: '#6a9a6e', warning: '#c4a035' })) {
      expect(css).toContain(`.markdown-alert-${variant} { --mist-alert-color: ${color};`);
      expect(css).toContain(`[data-mist="dark"] .markdown-alert-${variant} { --mist-alert-color:`);
    }
    expect(css).toContain('border-left-color: var(--mist-alert-color, var(--mist-muted))');
    expect(css).toContain('color: var(--mist-alert-color, var(--mist-text))');
    expect(css).not.toContain('.mist-content .markdown-alert .markdown-alert-title');
    expect(css).not.toContain('.mist-content :is(blockquote,.markdown-alert)');
  });

  it('flattens nested alert blocks without leaking headings or media into compact rows', () => {
    const alert = '<blockquote class="markdown-alert"><p class="markdown-alert-title">NOTE</p><p>这是一条<strong>提示</strong>。</p></blockquote>';
    expect(compactNoteExcerpt(alert.repeat(6))).toBe('这是一条提示。');
    expect(compactNoteExcerpt('<p><img src="/image"></p><pre><code>A &amp; B\n C</code></pre>')).toBe('A & B C');
    expect(compactNoteExcerpt('<video controls></video>')).toBe('查看附件');
    expect(compactNoteExcerpt('<p>&lt;script&gt;</p>')).toBe('<script>');
  });

  it('keeps the banner on the first home page and the form above the growing list', () => {
    expect(read('components/Shell.astro')).toMatch(/front && firstPage && \(\s*<img class="mist-banner"/);
    expect(manifest.config).not.toHaveProperty('banner');
    expect(manifest.config).not.toHaveProperty('logoAsIcon');
    for (const key of ['logoUrl', 'bannerUrl']) {
      const fallback = manifest.config[key].imageUpload.fallback;
      expect(readFileSync(join(process.cwd(), 'src', fallback)).length).toBeGreaterThan(0);
    }
    for (const name of ['Post', 'Page']) expect(component(name)).toContain('<MistComments');
    expect(component('MistComments')).toMatch(/\$\{renderForm\([^}]+\}\s*<div class="mist-comment-list"/);
  });

  it('excludes image links from InstantClick on initial load, navigation and appended pages', () => {
    const shell = component('Shell');
    expect(shell).toContain("config.imagePreview === 'off' ? '' : viewImageSource");
    const script = shell.match(/<script is:inline data-no-instant>([\s\S]*?)<\/script>/)![1];
    const makeGrid = () => {
      const attributes = new Map<string, string>();
      const image = { parentElement: { setAttribute: (k: string, v: string) => attributes.set(k, v) } };
      return {
        attributes, addEventListener() {},
        querySelectorAll: (selector: string) => selector.startsWith('[view-image] a:') ? [image] : [],
      };
    };
    const document = makeGrid();
    const window = {
      addEventListener() {}, ViewImage: { init() {} },
      mistRepairNoteMedia: undefined as unknown as (root: ReturnType<typeof makeGrid>) => void,
    };
    runInNewContext(script, { document, window, ViewImage: window.ViewImage, CSS: { supports: () => true } });
    expect(document.attributes.has('data-no-instant')).toBe(true);
    const appended = makeGrid();
    window.mistRepairNoteMedia(appended);
    expect(appended.attributes.has('data-no-instant')).toBe(true);
    expect(component('MistStreamPagination')).toContain('window.mistRepairNoteMedia(stream)');
  });
});
