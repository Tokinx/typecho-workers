import { withAssetVersion } from '@/lib/theme';
import { themeImageUrl } from '@/lib/url';

export function branding(config: Record<string, unknown>, assetVersion?: string) {
  const defaultIcon = (size: number, dark = false) =>
    withAssetVersion(`/themes/typecho-theme-mist/assets/mark-${size}${dark ? '-dark' : ''}.png`, assetVersion);
  const logo = themeImageUrl(config.logoUrl);
  const banner = themeImageUrl(config.bannerUrl) || '/themes/typecho-theme-mist/assets/lake.webp';
  const sizes = typeof config.logoSize === 'string' && /^[1-9]\d{0,4}x[1-9]\d{0,4}$/.test(config.logoSize)
    ? config.logoSize : undefined;
  return {
    logo, banner,
    icon: logo || defaultIcon(32),
    darkIcon: logo ? undefined : defaultIcon(32, true),
    touchIcon: logo || defaultIcon(180),
    manifestIcons: logo ? [{ src: logo, sizes }] : [192, 512].map(size => ({
      src: defaultIcon(size), sizes: `${size}x${size}`, type: 'image/png',
    })),
  };
}
