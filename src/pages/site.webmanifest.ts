import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getDb } from '@/db';
import { loadOptions } from '@/lib/options';
import { getActiveTheme, loadThemeConfig } from '@/lib/theme';
import { branding } from '../themes/typecho-theme-mist/components/branding';

export const GET: APIRoute = async () => {
  const options = await loadOptions(getDb(env.DB));
  if (options.theme !== 'typecho-theme-mist') return new Response(null, { status: 404 });
  const { manifestIcons } = branding(loadThemeConfig(options, options.theme), getActiveTheme(options.theme).manifest.assetVersion);
  return new Response(JSON.stringify({
    name: options.title,
    start_url: '/',
    display: 'standalone',
    icons: manifestIcons,
  }), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-cache' },
  });
};
