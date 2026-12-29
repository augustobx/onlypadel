export const dynamic = 'force-dynamic';

import { getPublicCourts, getMySessionBookings } from "@/actions/public-bookings";
import { getSettings } from "@/actions/settings";
import { getPublicTournaments } from "@/actions/public-tournaments";
import BookingFlow from "@/components/BookingFlow";
import BookingFlowChat from "@/components/BookingFlowChat";
import PublicNavbar from "@/components/PublicNavbar";
import BrandBackground from "@/components/BrandBackground";
import ModernPublicShell from "@/components/modern/ModernPublicShell";
import ModernBookingExperience from "@/components/modern/ModernBookingExperience";
import Link from "next/link";
import { Trophy, ChevronRight } from "lucide-react";
import { cookies } from "next/headers";
import UserWelcomeSplash from "@/components/UserWelcomeSplash";
import { getUserSession } from "@/actions/user-auth";
import { buildThemeCssVars, getThemeColors } from "@/lib/color";
import { getTenantBranding } from "@/lib/branding";
import { isPlatformRequest, resolveTenantContext, TenantResolutionError } from "@/lib/tenant-context";
import { notFound, redirect } from "next/navigation";
import { getLatestCommunityPosts } from "@/actions/community-feed";
import { getUnreadMessagesCount } from "@/actions/community-chat";
import CommunityFeedTicker from "@/components/community/CommunityFeedTicker";
import { hasTenantFeature } from "@/lib/features";

export default async function HomePage() {
  if (await isPlatformRequest()) {
    return (
      <main className="min-h-screen bg-slate-950 text-white grid place-items-center p-6">
        <div className="max-w-3xl text-center">
          <p className="text-emerald-400 font-black tracking-[0.3em] text-sm">ONLYPADEL</p>
          <h1 className="text-5xl md:text-7xl font-black mt-5">Tu club, completamente online.</h1>
          <p className="text-slate-400 text-lg md:text-xl mt-6">Reservas, socios, torneos, rankings y operación diaria en una plataforma SaaS segura para cada club.</p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link href="/superadmin/login" className="inline-block rounded-2xl bg-emerald-500 px-7 py-4 font-black text-slate-950">Acceso de plataforma</Link>
            <a href="/manual-onlypadel.html" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-6 py-4 font-bold text-slate-200 transition-colors">
              <span>?</span> Manual y Funcionalidades
            </a>
          </div>
        </div>
      </main>
    );
  }

  try {
    await resolveTenantContext();
  } catch (error) {
    if (error instanceof TenantResolutionError && error.message === 'TENANT_SUSPENDED') redirect('/suspendido');
    notFound();
  }

  const [pubReq, courtsRes, settings, branding, session] = await Promise.all([
    getPublicTournaments(),
    getPublicCourts(),
    getSettings(),
    getTenantBranding(),
    getUserSession(),
  ]);

  const activeTournament = pubReq.data?.find((t) => t.status !== 'COMPLETED');
  const courts = courtsRes?.success && courtsRes?.data ? courtsRes.data : [];

  const theme = branding.theme;
  const themeData = getThemeColors(theme, branding.primaryColor, branding.secondaryColor);
  const cssVars = buildThemeCssVars(theme, branding.primaryColor, branding.secondaryColor);
  const appLayout = settings?.appLayout || 'classic';

  const isReservationsEnabled = settings?.reservationsEnabled ?? true;
  const isWhatsappReservations = settings?.whatsappReservations ?? true;
  const usersModuleEnabled = settings?.usersModuleEnabled ?? false;

  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());

  const isCommunityActive = settings?.communityEnabled && (await hasTenantFeature('community').catch(() => false));
  let unreadMessages = 0;
  let latestCommunityPosts: any[] = [];
  if (isCommunityActive) {
    if (session?.id) {
      unreadMessages = await getUnreadMessagesCount(session.id);
    }
    latestCommunityPosts = await getLatestCommunityPosts(3);
  }

  if (usersModuleEnabled) {
    const cookieStore = await cookies();
    const hasSession = !!session;
    const hasSkipped = cookieStore.get("onlypadel_skip_registration");

    if (!hasSession && !hasSkipped) {
      return (
        <div
          data-theme={theme}
          className={themeData.themeClass}
          style={cssVars as React.CSSProperties}
        >
          <UserWelcomeSplash
            registrationRequired={settings?.requireLoginToBook ?? false}
            branding={branding}
          />
        </div>
      );
    }
  }

  if (!isReservationsEnabled) {
    const phoneToUse = settings?.apiPhone || settings?.contactPhone || "";
    const phone = phoneToUse.replace(/\D/g, '');
    const waLink = `https://wa.me/${phone}?text=Hola,%20quiero%20reservar%20un%20turno.`;

    return (
      <div
        data-theme={theme}
        className={`relative min-h-screen flex flex-col items-center justify-center p-4 ${themeData.themeClass} bg-[var(--background,#f8fafc)]`}
        style={cssVars as React.CSSProperties}
      >
        <BrandBackground
          imageUrl={branding.appBgImage}
          blurPx={branding.appBgBlur}
          overlayPercent={branding.appBgOverlay}
          fixed
        />
        <div className="relative z-10 max-w-md w-full rounded-3xl shadow-2xl p-8 text-center border border-[var(--border,#e2e8f0)] bg-[var(--card,#ffffff)] text-[var(--card-foreground,#0f172a)]">
          <h1 className="text-2xl font-black mb-2">Reservas Pausadas</h1>
          <p className="mb-8 font-medium text-[var(--muted-foreground,#64748b)]">
            El sistema automático de turnos de <strong>{branding.clubName}</strong> se encuentra desactivado momentáneamente.
          </p>

          {isWhatsappReservations && phone && (
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="block w-full">
              <button className="w-full bg-[#25D366] hover:bg-[#1ebd5a] text-white font-bold py-4 px-6 rounded-2xl transition-all active:scale-95 flex items-center justify-center gap-3">
                Reservar por WhatsApp
              </button>
            </a>
          )}
        </div>
      </div>
    );
  }

  // EXPERIENCIA MODERNA PRO SPORT 2026 (opcional por club, conserva Clásico Original intacto)
  if (branding.appStyle === 'modern' && appLayout !== 'chat') {
    const myBookingsRes = session ? await getMySessionBookings() : null;
    const nextBooking =
      myBookingsRes?.data
        ?.filter((b) => !b.isPast && b.status !== 'CANCELLED')
        .sort((a, b) => a.startIso.localeCompare(b.startIso))[0] || null;

    return (
      <div
        data-theme={theme}
        className={themeData.themeClass}
        style={cssVars as React.CSSProperties}
      >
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
          unreadMessages={unreadMessages}
        >
          <ModernBookingExperience
            courts={courts}
            branding={branding}
            sysSettings={settings}
            session={session}
            today={today}
            nextBooking={nextBooking}
            activeTournament={
              activeTournament
                ? { id: activeTournament.id, name: activeTournament.name, status: activeTournament.status }
                : null
            }
          />
        </ModernPublicShell>
      </div>
    );
  }

  return (
    <div
      data-theme={theme}
      className={`${themeData.themeClass} relative min-h-dvh bg-[var(--background,#f8fafc)] text-[var(--foreground,#0f172a)] flex flex-col md:h-dvh md:items-center md:overflow-hidden md:py-8 transition-colors duration-300`}
      style={cssVars as React.CSSProperties}
    >
      <BrandBackground
        imageUrl={branding.appBgImage}
        blurPx={branding.appBgBlur}
        overlayPercent={branding.appBgOverlay}
        fixed
      />
      <div className="relative z-10 flex min-h-dvh w-full max-w-md flex-col overflow-hidden bg-[var(--card,#ffffff)]/95 backdrop-blur-md text-[var(--card-foreground,#0f172a)] md:h-[calc(100dvh-4rem)] md:max-h-[820px] md:min-h-0 md:rounded-[2.5rem] md:border md:border-[var(--border,#e2e8f0)] md:shadow-2xl transition-colors duration-300">
        <PublicNavbar sysSettings={settings} unreadMessages={unreadMessages} />
        {settings?.tournamentsEnabled && activeTournament && (
          <div className="bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 px-4 py-2 text-white shadow-sm z-30 shrink-0 border-b border-amber-600/30">
            <Link href={`/torneos/${activeTournament.id}`} className="flex items-center justify-between gap-2 hover:opacity-95 transition-opacity">
              <div className="flex items-center gap-2 min-w-0">
                <Trophy className="w-4 h-4 text-yellow-100 animate-bounce shrink-0" />
                <span className="text-xs font-black tracking-wide truncate">
                  {activeTournament.status === 'ONGOING' ? '¡Torneo en Juego!' : '¡Torneo Disponible!'} {activeTournament.name}
                </span>
              </div>
              <span className="bg-black/20 hover:bg-black/30 text-white px-2.5 py-0.5 rounded-full text-[10px] font-black shrink-0 flex items-center gap-1 transition-colors">
                Ver <ChevronRight className="w-3 h-3" />
              </span>
            </Link>
          </div>
        )}
        <CommunityFeedTicker posts={latestCommunityPosts} isCommunityActive={!!isCommunityActive} />
        {appLayout === 'chat' ? (
          <BookingFlowChat courts={courts} sysSettings={settings} session={session} today={today} />
        ) : (
          <BookingFlow courts={courts} sysSettings={settings} session={session} today={today} />
        )}
      </div>
    </div>
  );
}
