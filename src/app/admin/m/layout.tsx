import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAdminSession } from '@/lib/admin-auth';
import { getTenantBranding } from '@/lib/branding';
import { buildThemeCssVars } from '@/lib/color';
import { FEATURE_KEYS, hasTenantFeature } from '@/lib/features';
import MobileAdminShell from '@/components/admin-mobile/MobileAdminShell';
import AdminPasskeyEnrollmentPrompt from '@/components/admin/AdminPasskeyEnrollmentPrompt';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getTenantBranding();
  const iconUrl = branding.pwaIconUrl || branding.clubLogo || '/globe_192.png';
  const title = `${branding.clubName} · Admin`;

  return {
    title,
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

export default async function MobileAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSession();
  if (!session) redirect('/admin/login');

  const [branding, featureStates] = await Promise.all([
    getTenantBranding(),
    Promise.all(FEATURE_KEYS.map(async (key) => [key, await hasTenantFeature(key)] as const)),
  ]);

  const enabledFeatures = featureStates.filter(([, enabled]) => enabled).map(([key]) => key);
  const cssVars = buildThemeCssVars(branding.theme, branding.primaryColor, branding.secondaryColor);

  return (
    <div
      data-theme={branding.theme}
      className={branding.themeClass}
      style={cssVars as React.CSSProperties}
    >
      <AdminPasskeyEnrollmentPrompt clubName={branding.topbarName || branding.clubName} />
      <MobileAdminShell
        clubName={branding.topbarName || branding.clubName}
        clubLogo={branding.clubLogo}
        sportEmoji={branding.sportEmoji}
        enabledFeatures={enabledFeatures}
      >
        {children}
      </MobileAdminShell>
    </div>
  );
}
