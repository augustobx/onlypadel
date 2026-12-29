'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  Calendar,
  ChevronRight,
  MapPin,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import type { TournamentMeta } from '@/lib/tournaments/meta';

export interface PublicTournamentCardItem {
  id: string;
  name: string;
  status: string;
  format: string;
  startDate: string | Date;
  endDate: string | Date;
  entryFee: number;
  maxTeams: number | null;
  registeredTeamsCount: number;
  totalSlotsCount: number;
  categories: { id: string; name: string }[];
  meta: TournamentMeta;
}

interface PublicTournamentsListProps {
  tournaments: PublicTournamentCardItem[];
  clubName: string;
  clubAddress?: string;
  primaryColor: string;
  primaryForeground: string;
  secondaryColor: string;
  isModern?: boolean;
}

const STATUS_META: Record<
  string,
  { label: string; badgeCls: string; filterKey: 'registration' | 'ongoing' | 'completed' | 'other' }
> = {
  ONGOING: {
    label: 'EN VIVO',
    badgeCls: 'bg-rose-600 text-white shadow-lg shadow-rose-600/30 animate-pulse',
    filterKey: 'ongoing',
  },
  REGISTRATION: {
    label: 'Inscripciones Abiertas',
    badgeCls: 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/25',
    filterKey: 'registration',
  },
  REGISTRATION_CLOSED: {
    label: 'Inscripciones Cerradas',
    badgeCls: 'bg-amber-500 text-slate-950',
    filterKey: 'other',
  },
  COMPLETED: {
    label: 'Finalizado',
    badgeCls: 'bg-blue-600 text-white',
    filterKey: 'completed',
  },
  DRAFT: {
    label: 'Próximamente',
    badgeCls: 'bg-slate-700 text-slate-100',
    filterKey: 'other',
  },
};

const FORMAT_LABELS: Record<string, string> = {
  MIXED: 'Zonas + Llaves',
  ROUND_ROBIN: 'Todos contra Todos',
  KNOCKOUT: 'Eliminación Directa',
};

export default function PublicTournamentsList({
  tournaments,
  clubName,
  clubAddress,
  primaryColor,
  primaryForeground,
  secondaryColor,
  isModern = false,
}: PublicTournamentsListProps) {
  const [filter, setFilter] = useState<'all' | 'registration' | 'ongoing' | 'completed'>('all');

  const counts = useMemo(() => {
    return {
      all: tournaments.length,
      registration: tournaments.filter((t) => t.status === 'REGISTRATION').length,
      ongoing: tournaments.filter((t) => t.status === 'ONGOING').length,
      completed: tournaments.filter((t) => t.status === 'COMPLETED').length,
    };
  }, [tournaments]);

  const filtered = useMemo(() => {
    if (filter === 'all') return tournaments;
    return tournaments.filter((t) => (STATUS_META[t.status]?.filterKey || 'other') === filter);
  }, [tournaments, filter]);

  const cardBg = isModern
    ? 'pro-glass-card border border-border/80'
    : 'bg-slate-900/80 border border-slate-800 hover:border-slate-700';

  return (
    <div className="space-y-5">
      {/* Filtros rápidos */}
      {tournaments.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {([
            { id: 'all', label: `Todos (${counts.all})` },
            { id: 'registration', label: `Inscripción (${counts.registration})` },
            { id: 'ongoing', label: `En Juego (${counts.ongoing})` },
            { id: 'completed', label: `Finalizados (${counts.completed})` },
          ] as const).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-black shrink-0 border transition-all ${
                  active
                    ? 'border-transparent shadow-sm'
                    : isModern
                    ? 'bg-card border-border text-muted-foreground hover:text-foreground'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
                style={active ? { backgroundColor: primaryColor, color: primaryForeground } : undefined}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {filtered.length === 0 ? (
        <div
          className={`rounded-3xl py-16 px-6 text-center space-y-2 ${
            isModern ? 'pro-glass-card' : 'bg-slate-900/60 border border-slate-800'
          }`}
        >
          <Trophy className="w-12 h-12 mx-auto opacity-30" />
          <h2 className="text-lg font-black">No hay torneos en esta categoría</h2>
          <p className={`text-xs ${isModern ? 'text-muted-foreground' : 'text-slate-400'}`}>
            Próximamente anunciaremos nuevas competencias en {clubName}.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((t) => {
            const st = STATUS_META[t.status] || STATUS_META.DRAFT;
            const capacity = t.maxTeams || (t.totalSlotsCount > 0 ? t.totalSlotsCount : null);
            const fillPct = capacity ? Math.min(100, Math.round((t.registeredTeamsCount / capacity) * 100)) : null;
            const spotsLeft = capacity ? Math.max(0, capacity - t.registeredTeamsCount) : null;
            const locationText = t.meta.location || clubAddress || clubName;
            const hasCover = Boolean(t.meta.coverImage);

            return (
              <Link
                key={t.id}
                href={`/torneos/${t.id}`}
                className={`group rounded-3xl overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-300 flex flex-col active:scale-[0.99] ${cardBg}`}
              >
                {/* PORTADA / BANNER */}
                <div className="relative h-44 sm:h-48 w-full overflow-hidden bg-slate-950">
                  {hasCover ? (
                    <Image
                      src={t.meta.coverImage}
                      alt={t.name}
                      fill
                      unoptimized
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div
                      className="absolute inset-0"
                      style={{
                        background: `radial-gradient(circle at 85% 20%, ${primaryColor}55, transparent 55%), radial-gradient(circle at 15% 85%, ${secondaryColor}44, transparent 55%), linear-gradient(135deg, #060b18 0%, #0f172a 100%)`,
                      }}
                    >
                      {/* Líneas sutiles de cancha */}
                      <div className="absolute inset-4 rounded-2xl border border-white/10 pointer-events-none" />
                      <div className="absolute inset-x-4 top-1/2 h-px bg-white/10 pointer-events-none" />
                      <Trophy className="w-24 h-24 text-white/10 absolute right-4 bottom-2 -rotate-12" />
                    </div>
                  )}

                  {/* Gradiente oscuro para legibilidad */}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-slate-950/20" />

                  {/* Badges superiores */}
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${st.badgeCls}`}>
                      {t.status === 'ONGOING' && <Sparkles className="w-3 h-3" />}
                      {st.label}
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-black/55 backdrop-blur-md text-white/90 border border-white/15">
                      {FORMAT_LABELS[t.format] || t.format}
                    </span>
                  </div>

                  {/* Título sobre la parte baja de la portada */}
                  <div className="absolute bottom-3 left-4 right-4">
                    {t.meta.prizeFirst && (
                      <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 backdrop-blur-md text-amber-300 text-[10px] font-black mb-1.5 max-w-full truncate">
                        <span>🏆</span>
                        <span className="truncate">{t.meta.prizeFirst}</span>
                      </div>
                    )}
                    <h2 className="text-xl font-black text-white leading-tight line-clamp-2 drop-shadow-sm">
                      {t.name}
                    </h2>
                    {t.meta.subtitle && (
                      <p className="text-xs text-slate-300 font-medium truncate mt-0.5">
                        {t.meta.subtitle}
                      </p>
                    )}
                  </div>
                </div>

                {/* CUERPO DE INFO */}
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
                  <div className="space-y-2.5">
                    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold ${isModern ? 'text-muted-foreground' : 'text-slate-300'}`}>
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        {format(new Date(t.startDate), 'd MMM', { locale: es })} –{' '}
                        {format(new Date(t.endDate), 'd MMM yyyy', { locale: es })}
                      </span>
                      <span className="inline-flex items-center gap-1.5 truncate max-w-[200px]">
                        <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span className="truncate">{locationText}</span>
                      </span>
                    </div>

                    {/* Chips de categorías */}
                    {t.categories.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {t.categories.slice(0, 5).map((cat) => (
                          <span
                            key={cat.id}
                            className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold border ${
                              isModern
                                ? 'bg-muted/60 border-border text-foreground'
                                : 'bg-slate-800/80 border-slate-700 text-slate-200'
                            }`}
                          >
                            {cat.name}
                          </span>
                        ))}
                        {t.categories.length > 5 && (
                          <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold text-slate-400">
                            +{t.categories.length - 5}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Barra de ocupación */}
                    {capacity && fillPct !== null && (
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className={isModern ? 'text-muted-foreground' : 'text-slate-400'}>
                            <Users className="w-3 h-3 inline mr-1" />
                            {t.registeredTeamsCount} / {capacity} parejas
                          </span>
                          <span className={spotsLeft === 0 ? 'text-rose-400' : 'text-emerald-400'}>
                            {spotsLeft === 0
                              ? 'Cupo completo'
                              : `${spotsLeft} ${spotsLeft === 1 ? 'lugar libre' : 'lugares libres'}`}
                          </span>
                        </div>
                        <div className={`h-1.5 rounded-full overflow-hidden ${isModern ? 'bg-muted' : 'bg-slate-800'}`}>
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${fillPct}%`,
                              backgroundColor: spotsLeft === 0 ? '#f43f5e' : primaryColor,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Footer precio + CTA */}
                  <div className={`pt-3 border-t flex items-center justify-between gap-2 ${isModern ? 'border-border/70' : 'border-slate-800'}`}>
                    <div>
                      <span className={`text-[10px] font-bold uppercase block ${isModern ? 'text-muted-foreground' : 'text-slate-500'}`}>
                        Inscripción por pareja
                      </span>
                      <span className="text-lg font-black font-mono" style={{ color: primaryColor }}>
                        {t.entryFee > 0 ? `$${t.entryFee.toLocaleString('es-AR')}` : 'Gratis'}
                      </span>
                    </div>

                    <span
                      className="inline-flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-black shadow-sm group-hover:translate-x-0.5 transition-transform"
                      style={{ backgroundColor: primaryColor, color: primaryForeground }}
                    >
                      {t.status === 'REGISTRATION' ? 'Ver e Inscribirse' : 'Ver Torneo'}
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
