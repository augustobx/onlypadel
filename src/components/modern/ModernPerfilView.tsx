import Link from 'next/link';
import Image from 'next/image';
import {
  BadgeCheck,
  CalendarDays,
  ChevronRight,
  FileText,
  GraduationCap,
  LogOut,
  Phone,
  Settings,
  Swords,
  Ticket,
  Trophy,
} from 'lucide-react';
import { logoutUser } from '@/actions/user-auth';
import ProfileCommunitySection from '@/components/community/ProfileCommunitySection';
import { DAY_NAMES_ES } from '@/lib/classes/schedule';
import type { TenantBranding } from '@/lib/branding';
import type { PreferredPosition } from '@prisma/client';

interface ModernPerfilViewProps {
  branding: TenantBranding;
  session: {
    id: string;
    name?: string | null;
    lastName?: string | null;
    dni?: string | null;
    phone?: string | null;
  };
  userProfile: {
    avatarUrl?: string | null;
    bio?: string | null;
    preferredPosition?: PreferredPosition | null;
    lookingForPartner?: boolean;
    availableDays?: any;
    availableTimeSlot?: string | null;
  } | null;
  officialCategoryName: string | null;
  categoryColor: string;
  activeBookingsCount: number;
  playedBookingsCount: number;
  teamsCount: number;
  accountBalance: number | null;
  upcomingBookings: {
    id: string;
    courtName: string;
    startTime: Date;
    endTime: Date;
    status: string;
  }[];
  classEnrollments: any[];
  upcomingMatches: any[];
  isCommunityEnabled: boolean;
}

export default function ModernPerfilView({
  branding,
  session,
  userProfile,
  officialCategoryName,
  categoryColor,
  activeBookingsCount,
  playedBookingsCount,
  teamsCount,
  accountBalance,
  upcomingBookings,
  classEnrollments,
  upcomingMatches,
  isCommunityEnabled,
}: ModernPerfilViewProps) {
  const fullName = `${session.name || ''} ${session.lastName || ''}`.trim() || 'Jugador';
  const initials = `${session.name?.[0] || ''}${session.lastName?.[0] || ''}`.toUpperCase() || 'JP';

  return (
    <div className="space-y-4">
      {/* PLAYER CARD DEPORTIVA */}
      <div
        className="relative rounded-[2rem] p-5 text-white overflow-hidden shadow-xl border border-white/15"
        style={{
          background: `radial-gradient(circle at 90% 10%, ${branding.primaryColor}60 0%, transparent 55%), linear-gradient(145deg, #0b1326 0%, #050914 100%)`,
        }}
      >
        <div className="relative z-10 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center text-xl font-black overflow-hidden shrink-0 shadow-lg ring-2 ring-white/25"
                style={{
                  backgroundColor: branding.primaryColor,
                  color: branding.primaryForeground,
                }}
              >
                {userProfile?.avatarUrl ? (
                  <Image
                    src={userProfile.avatarUrl}
                    alt={fullName}
                    width={64}
                    height={64}
                    unoptimized
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-widest text-white/65">
                  {branding.clubName} · Player Card
                </p>
                <h1 className="font-display text-xl font-extrabold leading-tight truncate">
                  {fullName}
                </h1>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  {officialCategoryName && (
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase"
                      style={{ backgroundColor: categoryColor, color: '#ffffff' }}
                    >
                      <BadgeCheck className="w-3 h-3" /> Cat. {officialCategoryName}
                    </span>
                  )}
                  {userProfile?.preferredPosition && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/12 text-white/90">
                      {userProfile.preferredPosition}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <Link
              href="/perfil/configuracion"
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0"
              title="Configuración y Face ID"
            >
              <Settings className="w-4 h-4" />
            </Link>
          </div>

          {/* 3 KPIs deportivos */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10">
            <div className="rounded-2xl bg-white/8 p-2.5 text-center">
              <span className="font-num text-lg font-extrabold block leading-none">{activeBookingsCount}</span>
              <span className="text-[10px] font-bold text-white/65">Activos</span>
            </div>
            <div className="rounded-2xl bg-white/8 p-2.5 text-center">
              <span className="font-num text-lg font-extrabold block leading-none">{playedBookingsCount}</span>
              <span className="text-[10px] font-bold text-white/65">Jugados</span>
            </div>
            <div className="rounded-2xl bg-white/8 p-2.5 text-center">
              <span className="font-num text-lg font-extrabold block leading-none">{teamsCount}</span>
              <span className="text-[10px] font-bold text-white/65">Torneos</span>
            </div>
          </div>

          {session.phone && (
            <p className="text-[11px] font-semibold text-white/65 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5" /> {session.phone}
              {session.dni ? ` · DNI ${session.dni}` : ''}
            </p>
          )}
        </div>
      </div>

      {/* WALLET CARD: CUENTA CORRIENTE */}
      {accountBalance !== null && (
        <Link
          href="/cuenta-corriente"
          className="block pro-glass-card rounded-3xl p-4 active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                  accountBalance < 0
                    ? 'bg-rose-500/15 text-rose-500'
                    : 'bg-emerald-500/15 text-emerald-500'
                }`}
              >
                <FileText className="w-5 h-5" />
              </span>
              <div>
                <p className="text-xs font-black">Cuenta Corriente</p>
                <p className="text-[11px] text-muted-foreground font-medium">
                  {accountBalance < 0
                    ? `Saldo pendiente en ${branding.clubName}`
                    : accountBalance === 0
                      ? 'Tu cuenta está al día'
                      : 'Tenés saldo a favor'}
                </p>
              </div>
            </div>
            <div className="text-right flex items-center gap-1.5">
              <span
                className={`font-num text-base font-extrabold ${
                  accountBalance < 0
                    ? 'text-rose-500'
                    : accountBalance > 0
                      ? 'text-emerald-500'
                      : 'text-foreground'
                }`}
              >
                ${Math.abs(accountBalance).toLocaleString('es-AR')}
              </span>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </div>
          </div>
        </Link>
      )}

      {/* PRÓXIMOS TURNOS */}
      <div className="pro-glass-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-extrabold flex items-center gap-1.5">
            <Ticket className="w-4 h-4 text-[var(--color-primary)]" /> Próximos Turnos
          </h2>
          <Link href="/mis-turnos" className="text-xs font-black text-[var(--color-primary)]">
            Ver todos →
          </Link>
        </div>

        {upcomingBookings.length === 0 ? (
          <p className="text-xs text-muted-foreground py-2">
            No tenés turnos agendados todavía.
          </p>
        ) : (
          <div className="space-y-2">
            {upcomingBookings.slice(0, 3).map((b) => {
              const d = new Date(b.startTime);
              return (
                <div key={b.id} className="p-3 rounded-2xl bg-muted/50 border border-border/70 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-black">{b.courtName}</p>
                    <p className="text-[11px] font-semibold text-muted-foreground capitalize">
                      {d.toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'short', day: 'numeric', month: 'short' })}
                    </p>
                  </div>
                  <span className="font-num text-sm font-extrabold text-[var(--color-primary)]">
                    {d.toLocaleTimeString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hour12: false })} hs
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MIS CLASES ACTIVAS */}
      {classEnrollments.length > 0 && (
        <div className="pro-glass-card rounded-3xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-extrabold flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-cyan-500" /> Mis Clases
            </h2>
            <Link href="/clases" className="text-xs font-black text-[var(--color-primary)]">
              Ver clases →
            </Link>
          </div>
          {classEnrollments.map((enr: any) => (
            <div key={enr.id} className="p-3 rounded-2xl bg-muted/50 border border-border/70 flex items-center justify-between text-xs">
              <div>
                <p className="font-black">{enr.clubClass.title}</p>
                <p className="text-[11px] text-muted-foreground">
                  {DAY_NAMES_ES[enr.clubClass.dayOfWeek]} · {enr.clubClass.court.name}
                </p>
              </div>
              <span className="font-num font-extrabold text-cyan-500">{enr.clubClass.startTime}</span>
            </div>
          ))}
        </div>
      )}

      {/* PRÓXIMOS PARTIDOS DE TORNEO */}
      {upcomingMatches.length > 0 && (
        <div className="pro-glass-card rounded-3xl p-4 space-y-2.5">
          <h2 className="font-display text-sm font-extrabold flex items-center gap-1.5">
            <Swords className="w-4 h-4 text-amber-500" /> Próximos Partidos
          </h2>
          {upcomingMatches.slice(0, 3).map((m: any) => (
            <Link
              key={m.id}
              href={`/torneos/${m.category.tournament.id}`}
              className="block p-3 rounded-2xl bg-muted/50 border border-border/70 text-xs"
            >
              <p className="text-[10px] font-black uppercase text-amber-500">
                {m.category.tournament.name} · {m.category.name}
              </p>
              <p className="font-black mt-0.5">
                {m.team1?.name || 'Pareja 1'} vs {m.team2?.name || 'Pareja 2'}
              </p>
            </Link>
          ))}
        </div>
      )}

      {/* PERFIL COMUNIDAD (SI ACTIVO) */}
      {isCommunityEnabled && userProfile && (
        <ProfileCommunitySection
          userId={session.id}
          initialAvatarUrl={userProfile.avatarUrl ?? null}
          initialBio={userProfile.bio ?? null}
          initialPosition={userProfile.preferredPosition ?? null}
          initialLookingForPartner={Boolean(userProfile.lookingForPartner)}
          initialDays={Array.isArray(userProfile.availableDays) ? (userProfile.availableDays as string[]) : []}
          initialTimeSlot={userProfile.availableTimeSlot ?? null}
          upcomingBookings={upcomingBookings}
        />
      )}

      {/* ACCESOS FINALES */}
      <div className="space-y-2 pt-1">
        <Link
          href="/perfil/configuracion"
          className="w-full pro-glass-card rounded-2xl p-3.5 text-xs font-black flex items-center justify-between"
        >
          <span className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-[var(--color-primary)]" /> Seguridad, Face ID & Notificaciones
          </span>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </Link>

        <form action={logoutUser}>
          <button
            type="submit"
            className="w-full py-3.5 px-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs font-black flex items-center justify-between"
          >
            <span className="flex items-center gap-2">
              <LogOut className="w-4 h-4" /> Cerrar Sesión
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
