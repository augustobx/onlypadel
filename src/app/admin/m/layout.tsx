import { redirect } from 'next/navigation';
import { getAdminSession } from '@/lib/admin-auth';
import { getTenantBranding } from '@/lib/branding';
import { buildThemeCssVars } from '@/lib/color';
import { FEATURE_KEYS, hasTenantFeature } from '@/lib/features';
import MobileAdminShell from '@/components/admin-mobile/MobileAdminShell';

export const dynamic = 'force-dynamic';

export default async function MobileAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSession();
  if (!session) redirect('/login');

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
