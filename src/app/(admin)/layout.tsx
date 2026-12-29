import type { Metadata } from "next";
import AdminSidebar from "@/components/AdminSidebar";
import MobileAutoRedirect from "@/components/admin-mobile/MobileAutoRedirect";
import AdminPasskeyEnrollmentPrompt from "@/components/admin/AdminPasskeyEnrollmentPrompt";
import { getAdminSession } from "@/lib/admin-auth";
import { getTenantBranding } from "@/lib/branding";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { buildThemeCssVars, getThemeColors } from "@/lib/color";
import { FEATURE_KEYS, hasTenantFeature } from "@/lib/features";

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

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSession();
  if (!session) redirect('/admin/login');
  
  const [settings, logoSetting] = await Promise.all([
    prisma.systemSetting.findFirst({ where: { id: 1 } }),
    prisma.setting.findFirst({ where: { key: 'club_logo' } })
  ]);

  const featureStates = await Promise.all(FEATURE_KEYS.map(async key => [key, await hasTenantFeature(key)] as const));
  const enabledFeatures = featureStates.filter(([, enabled]) => enabled).map(([key]) => key);
  
  const theme = settings?.theme || 'light';
  const themeData = getThemeColors(theme, settings?.primaryColor, settings?.secondaryColor);
  const themeClass = themeData.themeClass;
  const cssVars = buildThemeCssVars(theme, settings?.primaryColor, settings?.secondaryColor);
  const clubLogo = logoSetting?.value || settings?.splashLogo || '';
  const clubName = settings?.topbarName || settings?.clubName || 'Club de Pádel';
  const sportEmoji = settings?.sportEmoji && settings.sportEmoji !== '?' ? settings.sportEmoji : '🎾';

  return (
    <div
      data-theme={themeData.themeName}
      className={`${themeClass} flex flex-col md:flex-row min-h-screen bg-[var(--background,#f8fafc)] text-[var(--foreground,#0f172a)] transition-colors duration-300`}
      style={cssVars as React.CSSProperties}
    >
      <MobileAutoRedirect />
      <AdminPasskeyEnrollmentPrompt clubName={clubName} />
      <AdminSidebar 
        enabledFeatures={enabledFeatures} 
        clubName={clubName}
        clubLogo={clubLogo}
        sportEmoji={sportEmoji}
      />

      <main className="flex-1 flex flex-col min-h-0 md:h-screen md:overflow-hidden">
        <div className="flex-1 overflow-visible md:overflow-y-auto p-4 md:p-8 w-full max-w-[100vw]">
          {children}
        </div>
      </main>
    </div>
  );
}
