import type { Metadata } from 'next';
import { getTenantBranding } from '@/lib/branding';
import AdminLoginClient from '@/app/login/AdminLoginClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getTenantBranding();
  const iconUrl = branding.pwaIconUrl || branding.clubLogo || '/globe_192.png';
  const title = `${branding.clubName} · Admin`;

  return {
    title: `${branding.adminLoginTitle} | Panel de Administración`,
    description: branding.adminLoginSubtitle,
    manifest: '/admin/manifest.webmanifest',
    icons: {
      icon: iconUrl,
      apple: iconUrl,
    },
    appleWebApp: {
      capable: true,
      title,
      statusBarStyle: 'black-translucent',
    },
  };
}

export default async function AdminLoginPage() {
  const branding = await getTenantBranding();
  return <AdminLoginClient branding={branding} />;
}
