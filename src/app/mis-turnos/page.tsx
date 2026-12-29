import { getSettings } from "@/actions/settings";
import { getMySessionBookings } from "@/actions/public-bookings";
import { getUserSession } from "@/actions/user-auth";
import { getTenantBranding } from "@/lib/branding";
import { buildThemeCssVars, getThemeColors } from "@/lib/color";
import PublicNavbar from "@/components/PublicNavbar";
import MisTurnosClient from "./MisTurnosClient";
import ModernPublicShell from "@/components/modern/ModernPublicShell";
import ModernMisTurnos from "@/components/modern/ModernMisTurnos";

export const dynamic = 'force-dynamic';

export default async function MisTurnosPage() {
  const [settings, branding, session] = await Promise.all([
    getSettings(),
    getTenantBranding(),
    getUserSession(),
  ]);

  const themeData = getThemeColors(branding.theme, branding.primaryColor, branding.secondaryColor);
  const cssVars = buildThemeCssVars(branding.theme, branding.primaryColor, branding.secondaryColor);

  if (branding.appStyle === 'modern') {
    const myBookings = await getMySessionBookings();
    return (
      <div data-theme={themeData.themeName} className={themeData.themeClass} style={cssVars as React.CSSProperties}>
        <ModernPublicShell
          branding={branding}
          features={{
            tournamentsEnabled: settings?.tournamentsEnabled,
            rankingsEnabled: settings?.rankingsEnabled,
            classesEnabled: settings?.classesEnabled,
            usersModuleEnabled: settings?.usersModuleEnabled,
            playerCategoriesEnabled: settings?.playerCategoriesEnabled,
            communityEnabled: settings?.communityEnabled,
            currentAccountEnabled: settings?.currentAccountEnabled,
            whatsappReservations: settings?.whatsappReservations,
            contactPhone: settings?.contactPhone,
            apiPhone: settings?.apiPhone,
          }}
          session={session}
        >
          <ModernMisTurnos
            clubName={branding.clubName}
            primaryColor={branding.primaryColor}
            primaryForeground={branding.primaryForeground}
            authenticated={myBookings.authenticated}
            userPhone={session?.phone}
            clientCancellations={settings?.clientCancellations !== false}
            initialBookings={myBookings.data}
          />
        </ModernPublicShell>
      </div>
    );
  }

  return (
    <div
      data-theme={themeData.themeName}
      className={`${themeData.themeClass} min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col md:items-center md:py-8`}
      style={cssVars as React.CSSProperties}
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 min-h-screen md:min-h-0 md:rounded-[2.5rem] md:shadow-2xl md:border md:border-slate-200 dark:border-slate-800 relative overflow-hidden flex flex-col">
        <PublicNavbar sysSettings={settings} />
        <MisTurnosClient />
      </div>
    </div>
  );
}
