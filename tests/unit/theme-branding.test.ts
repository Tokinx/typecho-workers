import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { branding } from '../../src/themes/typecho-theme-mist/components/branding';
import { GET } from '@/pages/site.webmanifest';

const options = vi.hoisted(() => ({ theme: 'typecho-theme-mist', title: 'Mist', 'theme:typecho-theme-mist': '' }));
vi.mock('@/db', () => ({ getDb: () => ({}) }));
vi.mock('@/lib/options', () => ({ loadOptions: async () => options }));

describe('Mist图片与站点图标', () => {
  it.each(['//example.org/icon', '/\\example.org/icon', 'data:text/html,x', 'javascript:alert(1)',
    'https://a:b@example.org/a', '/a" onerror="x', 42, null])('rejects unsafe image values %s', value => {
    expect(branding({ logoUrl: value, bannerUrl: value })).toMatchObject({
      logo: '', icon: '/themes/typecho-theme-mist/assets/mark-32.png', banner: '/themes/typecho-theme-mist/assets/lake.webp',
    });
  });

  it('ignores the obsolete icon opt-out', () => {
    expect(branding({ logoUrl: '/logo.png', bannerUrl: ' https://example.org/banner.jpg ', logoAsIcon: 'off' }))
      .toMatchObject({ touchIcon: '/logo.png', logo: '/logo.png', banner: 'https://example.org/banner.jpg', icon: '/logo.png' });
  });

  it('versions bundled icons without changing uploaded URLs', () => {
    const { icon, touchIcon, manifestIcons } = branding({}, 'abc123');
    for (const url of [icon, touchIcon, ...manifestIcons.map(image => image.src)]) {
      expect(url).toMatch(/\.png\?v=abc123$/);
    }
    const logoUrl = '/uploads/mark.png?token=abc';
    expect(branding({ logoUrl }, 'abc123')).toMatchObject({
      icon: logoUrl, darkIcon: undefined, touchIcon: logoUrl, manifestIcons: [{ src: logoUrl }],
    });
  });

  it('ships the default favicon, touch icon and manifest images at their declared sizes', () => {
    const { icon, touchIcon, manifestIcons } = branding({});
    expect(branding({}).darkIcon).toBe('/themes/typecho-theme-mist/assets/mark-32-dark.png');
    const paths = [icon, touchIcon, ...manifestIcons.map(image => image.src)];
    for (const [index, size] of [32, 180, 192, 512].entries()) {
      expect(paths[index]).toBe(`/themes/typecho-theme-mist/assets/mark-${size}.png`);
      const png = readFileSync('src' + paths[index]);
      expect(png[25]).toBe(6); // RGBA, including a transparent background
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
    }
  });

  it('publishes default or custom icons only for the active Mist theme', async () => {
    const get = (config: object) => {
      options['theme:typecho-theme-mist'] = JSON.stringify(config);
      return GET({} as Parameters<typeof GET>[0]);
    };
    const logoUrl = '/uploads/icon.png';
    expect(await (await get({ logoSize: '300x300' })).json()).toMatchObject({
      icons: [{ sizes: '192x192' }, { sizes: '512x512' }],
    });
    expect((await get({ logoUrl, logoAsIcon: 'off' })).status).toBe(200);
    const response = await get({ logoUrl, logoSize: '512x512' });
    expect(response.headers.get('Content-Type')).toContain('application/manifest+json');
    expect(await response.json()).toMatchObject({ name: 'Mist', icons: [{ src: logoUrl, sizes: '512x512' }] });
    expect(await (await get({ logoUrl, logoSize: 'unknown' })).json()).toMatchObject({ icons: [{ src: logoUrl }] });
    options.theme = 'typecho-theme-warm';
    expect((await get({ logoUrl })).status).toBe(404);
  });
});
