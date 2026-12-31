import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getThemeConfigDefaults, getThemeStylesheets, registerTheme } from '@/lib/theme';
import { compactNoteExcerpt } from '../../src/themes/typecho-theme-mist/components/compact';
import { resolveStream } from '../../src/themes/typecho-theme-warm/components/stream';
import { warmSettings } from '../../src/themes/typecho-theme-warm/components/warm';

const id = 'typecho-theme-mist';
const read = (file: string, theme = id) => readFileSync(join(process.cwd(), 'src/themes', theme, file), 'utf8');
const warm = (file: string) => read('components/' + file + '.astro', 'typecho-theme-warm');
const manifest = JSON.parse(read('theme.json'));

describe('Mist', () => {
  it('registers a complete public theme with the shared stylesheet first', () => {
    expect(manifest).toMatchObject({ id, name: 'Mist', commentsMode: 'api', publicHtml: true });
    expect(JSON.parse(read('package.json')).keywords).toEqual(expect.arrayContaining(['typecho', 'theme']));
    registerTheme(id, manifest, '/themes/' + id + '/style.css');
    expect(getThemeStylesheets(id)).toEqual(['/themes/typecho-theme-warm/style.css', '/themes/' + id + '/style.css']);
    expect(getThemeConfigDefaults(id)).toMatchObject({ colorMode: 'system', logoUrl: '', bannerUrl: '', imagePreview: 'on' });
    for (const name of ['Index', 'Archive', 'Post', 'Page', 'NotFound']) {
      expect(read('components/' + name + '.astro')).toContain('shell={Shell}');
      expect(warm(name)).toContain('Astro.props.shell ?? WarmShell');
    }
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
    expect(warmSettings(options as unknown as Parameters<typeof warmSettings>[0])).toMatchObject({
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
    expect(focus).toContain('outline: 2px solid var(--warm-muted)');
    expect(focus).toContain('outline-offset: -2px');
  });

  it('groups only category links under the article menu', () => {
    const shell = read('components/Shell.astro');
    const menu = shell.match(/<nav id="mist-nav"[\s\S]*?<\/nav>/)![0];
    expect(menu).toMatch(/<details[^>]*>\s*<summary[^>]*>[\s\S]*?文章<\/summary>[\s\S]*?categories.map[\s\S]*?<\/details>/);
    expect(menu).not.toMatch(/归档|分类|全部文章|view=archive/);
    expect(menu).toContain('c === selectedCategory');
    expect(menu).toContain('categories.length ?');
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
    for (const name of ['Post', 'Page']) expect(warm(name)).toContain('<WarmComments');
    expect(warm('WarmComments')).toMatch(/\$\{renderForm\([^}]+\}\s*<div class="warm-comment-list"/);
  });

  it('excludes image links from InstantClick on initial load, navigation and appended pages', () => {
    const shell = warm('WarmShell');
    expect(read('components/Shell.astro')).toContain("imagePreview={config.imagePreview !== 'off'}");
    expect(shell).toContain("Astro.props.imagePreview === false ? '' : viewImageSource");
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
      warmRepairNoteMedia: undefined as unknown as (root: ReturnType<typeof makeGrid>) => void,
    };
    runInNewContext(script, { document, window, ViewImage: window.ViewImage, CSS: { supports: () => true } });
    expect(document.attributes.has('data-no-instant')).toBe(true);
    const appended = makeGrid();
    window.warmRepairNoteMedia(appended);
    expect(appended.attributes.has('data-no-instant')).toBe(true);
    expect(warm('WarmStreamPagination')).toContain('window.warmRepairNoteMedia(stream)');
  });
});
