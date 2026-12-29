export const dynamic = 'force-dynamic';

import { MetadataRoute } from 'next';
import { getTenantBranding } from '@/lib/branding';
import { isPlatformRequest } from '@/lib/tenant-context';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  if (await isPlatformRequest()) {
    return {
      name: 'OnlyPadel',
      short_name: 'OnlyPadel',
      description: 'Plataforma SaaS para clubes de pádel',
      start_url: '/',
      display: 'standalone',
      background_color: '#020617',
      theme_color: '#10b981',
      icons: [{ src: '/favicon.ico', sizes: 'any', type: 'image/x-icon' }],
    };
  }

  const branding = await getTenantBranding();
  const customIcon = branding.pwaIconUrl || branding.clubLogo;

  const icons: NonNullable<MetadataRoute.Manifest['icons']> = customIcon
    ? [
        { src: customIcon, sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: customIcon, sizes: '512x512', type: 'image/png', purpose: 'any' },
      ]
    : [
        { src: '/favicon.ico', sizes: 'any', type: 'image/x-icon' },
        { src: '/globe_192.png', sizes: '192x192', type: 'image/png' },
        { src: '/globe_512.png', sizes: '512x512', type: 'image/png' },
      ];

  return {
    id: '/',
    name: branding.clubName,
    short_name: branding.pwaShortName,
    description: branding.seoDescription,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: branding.isDark ? '#020617' : '#f8fafc',
    theme_color: branding.primaryColor || '#10b981',
    orientation: 'portrait-primary',
    icons,
  };
}
