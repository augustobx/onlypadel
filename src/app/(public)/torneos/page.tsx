import { getPublicTournaments } from "@/actions/public-tournaments";
import { getSettings } from "@/actions/settings";
import { getUserSession } from "@/actions/user-auth";
import { getTenantBranding } from "@/lib/branding";
import { buildThemeCssVars, getThemeColors } from "@/lib/color";
import ModernPublicShell from "@/components/modern/ModernPublicShell";
import PublicTournamentsList, {
  type PublicTournamentCardItem,
} from "@/components/tournaments/PublicTournamentsList";
import Link from "next/link";
import { Trophy, ArrowLeft, HelpCircle } from "lucide-react";

export const dynamic = 'force-dynamic';

export default async function TorneosPublicPage() {
  const [response, settings, branding, session] = await Promise.all([
    getPublicTournaments(),
    getSettings(),
    getTenantBranding(),
    getUserSession(),
  ]);
  const rawTournaments = response.success && response.data ? response.data : [];

  const tournaments: PublicTournamentCardItem[] = rawTournaments.map((t) => ({
    id: t.id,
    name: t.name,
    status: t.status,
    format: t.format,
    startDate: t.startDate.toISOString(),
    endDate: t.endDate.toISOString(),
    entryFee: Number(t.entryFee || 0),
    maxTeams: t.maxTeams ?? null,
    registeredTeamsCount: t.registeredTeamsCount || 0,
    totalSlotsCount: t.totalSlotsCount || 0,
    categories: (t.categories || []).map((c) => ({ id: c.id, name: c.name })),
    meta: t.meta,
  }));

  if (branding.appStyle === 'modern') {
    const themeData = getThemeColors(branding.theme, branding.primaryColor, branding.secondaryColor);
    const cssVars = buildThemeCssVars(branding.theme, branding.primaryColor, branding.secondaryColor);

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
          maxWidthClass="max-w-4xl"
        >
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2">
                <Trophy className="w-6 h-6 text-amber-500" /> Torneos Oficiales
              </h1>
              <p className="text-xs sm:text-sm font-medium text-muted-foreground">
                Competencias, cuadros en vivo e inscripciones en {branding.clubName}
              </p>
            </div>

            <PublicTournamentsList
              tournaments={tournaments}
              clubName={branding.clubName}
              clubAddress={branding.clubAddress}
              primaryColor={branding.primaryColor}
              primaryForeground={branding.primaryForeground}
              secondaryColor={branding.secondaryColor}
              isModern
            />
          </div>
        </ModernPublicShell>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070b14] text-white p-4 md:p-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2 text-slate-400 hover:text-white transition-colors text-sm font-bold">
            <ArrowLeft className="w-4 h-4" /> Volver al inicio
          </Link>
          <a
            href="/manual-onlypadel.html#jugadores-torneos"
            target="_blank"
            rel="noopener noreferrer"
            title="Manual de torneos OnlyPadel"
            className="w-9 h-9 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-800 flex items-center justify-center text-slate-300"
          >
            <HelpCircle className="w-4 h-4" />
          </a>
        </div>

        <div className="flex items-center gap-4">
          <div
            className="p-3.5 rounded-2xl shadow-lg"
            style={{ backgroundColor: `${branding.primaryColor}22`, border: `1px solid ${branding.primaryColor}44` }}
          >
            <Trophy className="w-9 h-9" style={{ color: branding.primaryColor }} />
          </div>
          <div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight">Torneos</h1>
            <p className="text-slate-400 text-xs sm:text-sm font-medium">
              Competencias oficiales, fixture y resultados en vivo en {branding.clubName}
            </p>
          </div>
        </div>

        <PublicTournamentsList
          tournaments={tournaments}
          clubName={branding.clubName}
          clubAddress={branding.clubAddress}
          primaryColor={branding.primaryColor}
          primaryForeground={branding.primaryForeground}
          secondaryColor={branding.secondaryColor}
        />
      </div>
    </div>
  );
}
