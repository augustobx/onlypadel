import { NextResponse } from 'next/server';
import { getTenantBranding } from '@/lib/branding';
import { isPlatformRequest } from '@/lib/tenant-context';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const userAgent = request.headers.get('user-agent') || '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent);
  const startUrl = isMobile ? '/admin/m' : '/admin/dashboard';

  if (await isPlatformRequest()) {
    return NextResponse.json(
      {
        id: '/admin/',
        name: 'OnlyPadel Admin',
        short_name: 'OP Admin',
        description: 'Panel de administración de OnlyPadel',
        start_url: startUrl,
        scope: '/admin/',
        display: 'standalone',
        background_color: '#020617',
        theme_color: '#10b981',
        icons: [
          { src: '/globe_192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/globe_512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      },
      {
        headers: {
          'Content-Type': 'application/manifest+json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      }
    );
  }

  const branding = await getTenantBranding();
  const customIcon = branding.pwaIconUrl || branding.clubLogo;
  const baseShort = (branding.pwaShortName || branding.clubName || 'Club').trim();
  const adminShortName =
    baseShort.toLowerCase().includes('admin')
      ? baseShort.slice(0, 18)
      : `${baseShort.slice(0, 11).trim()} Admin`;

  const icons = customIcon
    ? [
        { src: customIcon, sizes: '192x192', purpose: 'any' },
        { src: customIcon, sizes: '512x512', purpose: 'any' },
        { src: '/globe_192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: '/globe_512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ]
    : [
        { src: '/globe_192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/globe_512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      ];

  const manifest = {
    id: '/admin/',
    name: `${branding.clubName} · Admin`,
    short_name: adminShortName,
    description: `Panel de administración de ${branding.clubName}`,
    start_url: startUrl,
    scope: '/admin/',
    display: 'standalone',
    background_color: '#020617',
    theme_color: branding.primaryColor || '#10b981',
    orientation: isMobile ? 'portrait-primary' : 'any',
    icons,
    shortcuts: [
      {
        name: 'Turnos de Hoy',
        short_name: 'Turnos',
        url: '/admin/m',
      },
      {
        name: 'Calendario',
        short_name: 'Calendario',
        url: '/admin/m/calendario',
      },
      {
        name: 'Cantina POS',
        short_name: 'Cantina',
        url: '/admin/m/cantina',
      },
      {
        name: 'Torneos',
        short_name: 'Torneos',
        url: '/admin/m/torneos',
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
