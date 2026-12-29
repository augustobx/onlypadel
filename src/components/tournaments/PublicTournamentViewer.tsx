'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowLeft,
  Award,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Gift,
  HelpCircle,
  Info,
  LayoutGrid,
  MapPin,
  Medal,
  MessageCircle,
  Radio,
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import TournamentBracket from '@/components/TournamentBracket';
import TournamentChampionHero from '@/components/TournamentChampionHero';
import { getTournamentChampions } from '@/lib/tournaments/champions';
import { compareStandings } from '@/lib/tournaments/rules';
import type { TournamentView } from '@/lib/tournaments/types';
import { EMPTY_TOURNAMENT_META } from '@/lib/tournaments/meta';

interface PublicTournamentViewerProps {
  tournament: TournamentView;
  branding: {
    clubName: string;
    clubLogo: string;
    clubAddress: string;
    primaryColor: string;
    primaryForeground: string;
    secondaryColor: string;
    whatsappPhone: string;
  };
}

const FORMAT_LABELS: Record<string, string> = {
  KNOCKOUT: 'Eliminación Directa',
  ROUND_ROBIN: 'Zonas (Round Robin)',
  MIXED: 'Zonas + Llaves',
};

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: 'Próximamente', cls: 'bg-slate-700 text-slate-100' },
  REGISTRATION: { label: 'Inscripciones Abiertas', cls: 'bg-emerald-500 text-slate-950' },
  REGISTRATION_CLOSED: { label: 'Inscripciones Cerradas', cls: 'bg-amber-500 text-slate-950' },
  ONGOING: { label: 'EN VIVO', cls: 'bg-rose-600 text-white animate-pulse' },
  COMPLETED: { label: 'Finalizado', cls: 'bg-blue-600 text-white' },
};

function isDummyTeam(team?: { player1?: { phone?: string | null } | null } | null): boolean {
  return team?.player1?.phone === 'DUMMY_PLAZA';
}

export default function PublicTournamentViewer({
  tournament,
  branding,
}: PublicTournamentViewerProps) {
  const meta = tournament.meta || EMPTY_TOURNAMENT_META;
  const categories = tournament.categories || [];
  const champions = useMemo(() => getTournamentChampions(tournament), [tournament]);

  const hasAnyZones = categories.some((c) => (c.groups?.length || 0) > 0);
  const hasAnyBracket = categories.some((c) => (c.matches || []).some((m) => !m.groupId));

  const [activeTab, setActiveTab] = useState<'overview' | 'zones' | 'bracket' | 'teams'>('overview');
  const [selectedCatId, setSelectedCatId] = useState<string>(categories[0]?.id || '');
  const [copiedShare, setCopiedShare] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(true);

  const selectedCategory =
    categories.find((c) => c.id === selectedCatId) || categories[0] || null;

  const isRealMatch = (m: {
    team1?: { player1?: { phone?: string | null } | null } | null;
    team2?: { player1?: { phone?: string | null } | null } | null;
  }) => !isDummyTeam(m.team1) && !isDummyTeam(m.team2);

  const liveMatches = useMemo(
    () =>
      categories.flatMap((cat) =>
        (cat.matches || [])
          .filter((m) => m.status === 'IN_PROGRESS' && isRealMatch(m))
          .map((m) => ({ ...m, categoryName: cat.name }))
      ),
    [categories]
  );

  const upcomingMatches = useMemo(
    () =>
      categories
        .flatMap((cat) =>
          (cat.matches || [])
            .filter(
              (m) =>
                m.status === 'SCHEDULED' &&
                m.startTime &&
                m.team1Id &&
                m.team2Id &&
                isRealMatch(m) &&
                (!m.groupId || cat.isZonesPublished)
            )
            .map((m) => ({ ...m, categoryName: cat.name }))
        )
        .sort((a, b) => new Date(a.startTime!).getTime() - new Date(b.startTime!).getTime()),
    [categories]
  );

  const realTeamsCount = useMemo(
    () =>
      categories.reduce(
        (acc, cat) => acc + (cat.teams || []).filter((t) => !isDummyTeam(t)).length,
        0
      ),
    [categories]
  );

  const totalSlotsCount = useMemo(
    () => categories.reduce((acc, cat) => acc + (cat.teams || []).length, 0),
    [categories]
  );

  const capacity = tournament.maxTeams || (totalSlotsCount > 0 ? totalSlotsCount : null);
  const spotsLeft = capacity ? Math.max(0, capacity - realTeamsCount) : null;
  const fillPct = capacity ? Math.min(100, Math.round((realTeamsCount / capacity) * 100)) : null;
  const isFull = tournament.maxTeams ? realTeamsCount >= tournament.maxTeams : false;

  const locationText = meta.location || branding.clubAddress || branding.clubName;
  const contactDigits = (meta.contactPhone || branding.whatsappPhone || '').replace(/\D/g, '');
  const sponsorList = useMemo(
    () =>
      (meta.sponsors || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [meta.sponsors]
  );

  const hasPrizes = Boolean(meta.prizeFirst || meta.prizeSecond || meta.prizeExtra);
  const statusInfo = STATUS_BADGE[tournament.status] || STATUS_BADGE.DRAFT;
  const entryFeeNum = Number(tournament.entryFee || 0);
  const depositNum = Number(tournament.depositAmount || 0);

  const handleShare = async () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
    const shareText = `🏆 ${tournament.name} en ${branding.clubName}${meta.prizeFirst ? ` · Premio: ${meta.prizeFirst}` : ''}\nMirá horarios, zonas e inscripciones acá:`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: tournament.name, text: shareText, url: shareUrl });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {}
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-white pb-28 sm:pb-14">
      {/* ========================================================= */}
      {/* HERO CINEMATOGRÁFICO CON PORTADA                          */}
      {/* ========================================================= */}
      <div className="relative w-full min-h-[300px] sm:min-h-[360px] flex flex-col justify-between overflow-hidden">
        {meta.coverImage ? (
          <Image
            src={meta.coverImage}
            alt={tournament.name}
            fill
            unoptimized
            priority
            className="object-cover"
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at 85% 15%, ${branding.primaryColor}50, transparent 55%), radial-gradient(circle at 12% 85%, ${branding.secondaryColor}40, transparent 55%), linear-gradient(135deg, #060b18 0%, #0f172a 60%, #070b14 100%)`,
            }}
          >
            <div className="absolute inset-6 rounded-3xl border border-white/10 pointer-events-none" />
            <div className="absolute inset-x-6 top-1/2 h-px bg-white/10 pointer-events-none" />
          </div>
        )}

        {/* Overlay para legibilidad */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#070b14] via-[#070b14]/65 to-[#070b14]/45" />

        {/* Barra superior flotante */}
        <div className="relative z-10 max-w-5xl w-full mx-auto px-4 pt-4 sm:pt-6 flex items-center justify-between gap-2">
          <Link
            href="/torneos"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/15 text-xs font-bold text-white transition-all"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Torneos
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/15 text-xs font-bold text-white transition-all active:scale-95"
            >
              {copiedShare ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" /> Copiado
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" /> Compartir
                </>
              )}
            </button>
            <a
              href="/manual-onlypadel.html#jugadores-torneos"
              target="_blank"
              rel="noopener noreferrer"
              title="Manual de torneos OnlyPadel"
              className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/90"
            >
              <HelpCircle className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Contenido principal del Hero */}
        <div className="relative z-10 max-w-5xl w-full mx-auto px-4 pb-8 pt-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider ${statusInfo.cls}`}>
                  {tournament.status === 'ONGOING' && <Radio className="w-3.5 h-3.5" />}
                  {statusInfo.label}
                </span>
                <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-white/10 backdrop-blur-md border border-white/15 text-slate-200">
                  {FORMAT_LABELS[tournament.format] || tournament.format}
                </span>
                {meta.prizeFirst && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-black bg-amber-400/20 border border-amber-400/40 text-amber-300 backdrop-blur-md">
                    🏆 {meta.prizeFirst}
                  </span>
                )}
              </div>

              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-[1.08] drop-shadow-md">
                {tournament.name}
              </h1>

              {meta.subtitle && (
                <p className="text-sm sm:text-base text-slate-200/90 font-semibold">
                  {meta.subtitle}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-slate-300 font-semibold pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-sky-400 shrink-0" />
                  {locationText}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                  {new Date(tournament.startDate).toLocaleDateString('es-AR')} –{' '}
                  {new Date(tournament.endDate).toLocaleDateString('es-AR')}
                </span>
              </div>
            </div>

            {/* CTA Escritorio */}
            <div className="hidden sm:flex flex-col items-end gap-2 shrink-0">
              {tournament.status === 'REGISTRATION' && categories.length > 0 && (
                <Link
                  href={isFull ? '#' : `/torneos/${tournament.id}/registro`}
                  className={`font-black py-3.5 px-7 rounded-2xl transition-all shadow-xl flex items-center gap-2 text-sm ${
                    isFull ? 'bg-slate-700 text-slate-400 cursor-not-allowed' : 'active:scale-95 hover:opacity-95'
                  }`}
                  style={
                    isFull
                      ? undefined
                      : { backgroundColor: branding.primaryColor, color: branding.primaryForeground }
                  }
                >
                  <Users className="w-4 h-4" />
                  {isFull ? 'Cupos Agotados' : 'Inscribir Pareja'}
                </Link>
              )}
              {capacity && (
                <span className={`text-xs font-bold ${isFull ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {realTeamsCount} / {capacity} parejas inscriptas
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* QUICK STATS BAR                                           */}
      {/* ========================================================= */}
      <div className="max-w-5xl mx-auto px-4 -mt-3 relative z-10">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 backdrop-blur-md">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Inscripción
            </span>
            <p className="text-lg font-black font-mono mt-0.5" style={{ color: branding.primaryColor }}>
              {entryFeeNum > 0 ? `$${entryFeeNum.toLocaleString('es-AR')}` : 'Gratis'}
            </p>
            {tournament.requireDeposit && depositNum > 0 && (
              <span className="text-[10px] font-semibold text-amber-400">
                Seña MP: ${depositNum.toLocaleString('es-AR')}
              </span>
            )}
          </div>

          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 backdrop-blur-md">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Categorías
            </span>
            <p className="text-lg font-black text-white mt-0.5">{categories.length}</p>
            <span className="text-[10px] font-semibold text-slate-400 truncate block">
              {categories.map((c) => c.name).slice(0, 2).join(' · ') || 'A confirmar'}
            </span>
          </div>

          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 backdrop-blur-md">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Parejas / Cupo
            </span>
            <p className="text-lg font-black text-white mt-0.5">
              {realTeamsCount}
              {capacity ? <span className="text-slate-500 text-sm"> / {capacity}</span> : ''}
            </p>
            {fillPct !== null && (
              <div className="h-1.5 rounded-full bg-slate-800 mt-1.5 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${fillPct}%`, backgroundColor: branding.primaryColor }}
                />
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 backdrop-blur-md">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              {meta.registrationDeadline ? 'Cierre Inscripción' : 'Modalidad'}
            </span>
            <p className="text-xs sm:text-sm font-black text-white mt-1 line-clamp-2">
              {meta.registrationDeadline || FORMAT_LABELS[tournament.format] || tournament.format}
            </p>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* CUADRO DE CAMPEONES                                       */}
      {/* ========================================================= */}
      {champions.length > 0 && (
        <div className="max-w-5xl mx-auto px-4 pt-6">
          <TournamentChampionHero champions={champions} tournamentName={tournament.name} />
        </div>
      )}

      {/* ========================================================= */}
      {/* SUB-NAVEGACIÓN STICKY POR PESTAÑAS                        */}
      {/* ========================================================= */}
      <div className="sticky top-0 z-30 mt-6 bg-[#070b14]/90 backdrop-blur-xl border-y border-slate-800/80">
        <div className="max-w-5xl mx-auto px-4 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {([
            { id: 'overview', label: 'Resumen e Info', icon: Info },
            { id: 'zones', label: `Zonas${hasAnyZones ? '' : ''}`, icon: LayoutGrid },
            { id: 'bracket', label: 'Cuadro / Llaves', icon: Trophy },
            { id: 'teams', label: `Parejas (${realTeamsCount})`, icon: Users },
          ] as const).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-black shrink-0 transition-all ${
                  active ? 'shadow-md' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
                style={
                  active
                    ? { backgroundColor: branding.primaryColor, color: branding.primaryForeground }
                    : undefined
                }
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================= */}
      {/* CONTENIDO DE CADA PESTAÑA                                 */}
      {/* ========================================================= */}
      <div className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
        {/* TAB 1: RESUMEN */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* EN VIVO */}
            {liveMatches.length > 0 && (
              <div className="bg-gradient-to-r from-rose-950/50 via-rose-900/30 to-slate-900 border border-rose-500/40 rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="relative flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500" />
                    </span>
                    <h2 className="text-base sm:text-lg font-black text-white">En Cancha Ahora</h2>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-rose-300">
                    EN VIVO
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {liveMatches.map((m) => (
                    <div key={m.id} className="bg-slate-950/80 border border-rose-500/30 rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-rose-400 flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> {m.court?.name || 'En cancha'}
                        </span>
                        <span className="text-slate-400 font-bold">
                          {m.categoryName} · {m.roundName || 'Partido'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 font-black text-sm">
                        <span className="truncate flex-1">{m.team1?.name || 'TBD'}</span>
                        <span className="px-3 py-1 rounded-xl bg-rose-500/20 border border-rose-500/30 font-mono text-xs text-rose-300 shrink-0">
                          {m.scoreTeam1 || 'EN JUEGO'}
                        </span>
                        <span className="truncate flex-1 text-right">{m.team2?.name || 'TBD'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* DESCRIPCIÓN */}
            {meta.description && (
              <div className="rounded-3xl bg-slate-900/70 border border-slate-800 p-5 sm:p-6 space-y-2">
                <h2 className="text-sm font-black uppercase tracking-wider text-slate-400">
                  Sobre el Torneo
                </h2>
                <p className="text-sm sm:text-base text-slate-200 leading-relaxed whitespace-pre-line">
                  {meta.description}
                </p>
              </div>
            )}

            {/* PODIO DE PREMIOS */}
            {hasPrizes && (
              <div className="space-y-3">
                <h2 className="text-base sm:text-lg font-black flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-400" /> Premios y Beneficios
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {meta.prizeFirst && (
                    <div className="rounded-3xl p-5 bg-gradient-to-br from-amber-500/20 via-slate-900 to-slate-950 border border-amber-400/40 space-y-2">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                        <Trophy className="w-3 h-3" /> 1° Puesto · Campeones
                      </div>
                      <p className="text-base sm:text-lg font-black text-amber-200 leading-snug">
                        {meta.prizeFirst}
                      </p>
                    </div>
                  )}
                  {meta.prizeSecond && (
                    <div className="rounded-3xl p-5 bg-gradient-to-br from-slate-400/15 via-slate-900 to-slate-950 border border-slate-500/40 space-y-2">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-300 text-slate-950 text-[10px] font-black uppercase">
                        <Medal className="w-3 h-3" /> 2° Puesto · Subcampeones
                      </div>
                      <p className="text-base sm:text-lg font-black text-slate-100 leading-snug">
                        {meta.prizeSecond}
                      </p>
                    </div>
                  )}
                  {meta.prizeExtra && (
                    <div className="rounded-3xl p-5 bg-gradient-to-br from-emerald-500/15 via-slate-900 to-slate-950 border border-emerald-500/35 space-y-2">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black uppercase">
                        <Gift className="w-3 h-3" /> Kit &amp; Sorteos
                      </div>
                      <p className="text-sm sm:text-base font-bold text-emerald-100 leading-snug">
                        {meta.prizeExtra}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* CATEGORÍAS DEL TORNEO */}
            {categories.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-base sm:text-lg font-black flex items-center gap-2">
                  <Award className="w-5 h-5 text-emerald-400" /> Categorías Habilitadas
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {categories.map((cat) => {
                    const real = (cat.teams || []).filter((t) => !isDummyTeam(t)).length;
                    const slots = (cat.teams || []).length;
                    const free = Math.max(0, slots - real);
                    return (
                      <div
                        key={cat.id}
                        className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-black text-base text-white">{cat.name}</h3>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                              {cat.categoryType === 'SUMA'
                                ? `Suma ${cat.targetSum || 15}`
                                : cat.categoryType === 'LIBRE'
                                ? 'Libre'
                                : 'Categoría Única'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-1">
                            {real} {real === 1 ? 'pareja confirmada' : 'parejas confirmadas'}
                            {free > 0 && (
                              <span className="text-emerald-400 font-bold"> · {free} plazas libres</span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {cat.groups?.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCatId(cat.id);
                                setActiveTab('zones');
                              }}
                              className="flex-1 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition-colors"
                            >
                              Ver Zonas
                            </button>
                          )}
                          {tournament.status === 'REGISTRATION' && !isFull && (
                            <Link
                              href={`/torneos/${tournament.id}/registro`}
                              className="flex-1 py-2 px-3 rounded-xl text-xs font-black text-center transition-opacity hover:opacity-90"
                              style={{
                                backgroundColor: branding.primaryColor,
                                color: branding.primaryForeground,
                              }}
                            >
                              Inscribirse
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* PRÓXIMOS PARTIDOS */}
            {upcomingMatches.length > 0 && (
              <div className="rounded-3xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
                <h2 className="text-sm font-black uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-400" /> Próximos Partidos
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {upcomingMatches.slice(0, 6).map((m) => (
                    <div key={m.id} className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="font-bold text-emerald-400">
                          {new Date(m.startTime!).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} hs
                        </span>
                        <span className="text-[10px]">{m.court?.name || 'Cancha'}</span>
                      </div>
                      <p className="font-bold text-slate-100 truncate">
                        {m.team1?.name || 'TBD'} vs {m.team2?.name || 'TBD'}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {m.categoryName} · {m.roundName || 'Fecha'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* REGLAMENTO Y FORMATO (ACORDEÓN) */}
            {(meta.matchFormat || meta.rules) && (
              <div className="rounded-3xl bg-slate-900/70 border border-slate-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setRulesOpen((prev) => !prev)}
                  className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-800/40 transition-colors"
                >
                  <span className="font-black text-sm sm:text-base flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-sky-400" /> Formato de Juego y Reglamento
                  </span>
                  <ChevronDown className={`w-5 h-5 text-slate-400 transition-transform ${rulesOpen ? 'rotate-180' : ''}`} />
                </button>
                {rulesOpen && (
                  <div className="px-5 pb-5 pt-1 space-y-3 border-t border-slate-800/80 text-sm text-slate-300">
                    {meta.matchFormat && (
                      <div>
                        <p className="text-[11px] font-black uppercase tracking-wider text-emerald-400 mb-1">
                          Formato de Partidos
                        </p>
                        <p className="leading-relaxed">{meta.matchFormat}</p>
                      </div>
                    )}
                    {meta.rules && (
                      <div>
                        <p className="text-[11px] font-black uppercase tracking-wider text-sky-400 mb-1">
                          Reglamento y Condiciones
                        </p>
                        <p className="leading-relaxed whitespace-pre-line">{meta.rules}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* SPONSORS + WHATSAPP */}
            {(sponsorList.length > 0 || contactDigits) && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 rounded-3xl bg-slate-900/70 border border-slate-800 p-5">
                {sponsorList.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Auspician este torneo
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {sponsorList.map((sp) => (
                        <span
                          key={sp}
                          className="px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200"
                        >
                          {sp}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-400">
                    ¿Tenés dudas sobre categorías, horarios o inscripciones?
                  </div>
                )}

                {contactDigits && (
                  <a
                    href={`https://wa.me/${contactDigits}?text=${encodeURIComponent(`Hola! Quiero consultar por el torneo "${tournament.name}".`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#25D366] hover:bg-[#1ebd5a] text-slate-950 font-black text-xs sm:text-sm shrink-0 transition-all active:scale-95"
                  >
                    <MessageCircle className="w-4 h-4" /> Consultar por WhatsApp
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* SELECTOR DE CATEGORÍA PARA ZONAS / CUADRO / PAREJAS */}
        {activeTab !== 'overview' && categories.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {categories.map((cat) => {
              const active = selectedCategory?.id === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCatId(cat.id)}
                  className={`px-4 py-2 rounded-full text-xs font-black shrink-0 border transition-all ${
                    active
                      ? 'border-transparent shadow-sm'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                  style={
                    active
                      ? { backgroundColor: branding.primaryColor, color: branding.primaryForeground }
                      : undefined
                  }
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        )}

        {/* TAB 2: ZONAS */}
        {activeTab === 'zones' && (
          <div id="zonas-section" className="space-y-5">
            {!selectedCategory || (selectedCategory.groups?.length || 0) === 0 ? (
              <div className="rounded-3xl bg-slate-900/60 border border-slate-800 p-10 text-center text-slate-400 text-sm">
                Todavía no hay zonas generadas para esta categoría.
              </div>
            ) : !selectedCategory.isZonesPublished ? (
              <div className="rounded-3xl bg-slate-900/60 border border-slate-800 p-10 text-center space-y-2">
                <LayoutGrid className="w-10 h-10 text-amber-400 mx-auto" />
                <h3 className="text-lg font-black text-white">Zonas en Confección</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  El club está terminando de organizar los grupos y horarios. El fixture oficial se publicará a la brevedad.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {selectedCategory.groups.map((g) => {
                  const sortedTeams = [...(g.teams || [])]
                    .filter((gt) => !isDummyTeam(gt.team))
                    .sort(compareStandings);
                  const groupMatches = (selectedCategory.matches || [])
                    .filter((m) => m.groupId === g.id && isRealMatch(m))
                    .sort((a, b) => {
                      if (a.startTime && b.startTime) {
                        return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
                      }
                      return a.matchOrder - b.matchOrder;
                    });

                  return (
                    <div key={g.id} className="rounded-3xl bg-slate-900/80 border border-slate-800 p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                        <h3 className="text-lg font-black text-amber-400">{g.name}</h3>
                        <span className="text-[11px] font-bold text-slate-400">
                          {sortedTeams.length} parejas
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-xs sm:text-sm">
                          <thead>
                            <tr className="text-slate-500 border-b border-slate-800 text-[11px] uppercase">
                              <th className="text-left pb-2">#</th>
                              <th className="text-left pb-2">Pareja</th>
                              <th className="pb-2 text-center">Pts</th>
                              <th className="pb-2 text-center">PJ</th>
                              <th className="pb-2 text-center">PG</th>
                              <th className="pb-2 text-center">Sets</th>
                              <th className="pb-2 text-center">Dif G</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/60">
                            {sortedTeams.map((gt, idx) => {
                              const gameDiff = gt.gamesWon - gt.gamesLost;
                              return (
                                <tr key={gt.id} className={idx < 2 ? 'bg-emerald-500/5' : ''}>
                                  <td className="py-2.5 pr-2 font-mono font-black">
                                    <span
                                      className={`inline-flex w-5 h-5 rounded-full items-center justify-center text-[10px] ${
                                        idx < 2 ? 'bg-emerald-500/20 text-emerald-400' : 'text-slate-500'
                                      }`}
                                    >
                                      {idx + 1}
                                    </span>
                                  </td>
                                  <td className="py-2.5 font-bold text-slate-100">{gt.team?.name}</td>
                                  <td className="py-2.5 text-center font-mono font-black text-emerald-400">
                                    {gt.points}
                                  </td>
                                  <td className="py-2.5 text-center font-mono text-slate-400">
                                    {gt.matchesPlayed}
                                  </td>
                                  <td className="py-2.5 text-center font-mono text-slate-300">
                                    {gt.matchesWon}
                                  </td>
                                  <td className="py-2.5 text-center font-mono text-slate-400">
                                    {gt.setsWon}-{gt.setsLost}
                                  </td>
                                  <td className="py-2.5 text-center font-mono text-slate-400">
                                    {gameDiff > 0 ? `+${gameDiff}` : gameDiff}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {groupMatches.length > 0 && (
                        <div className="pt-3 border-t border-slate-800/80 space-y-2">
                          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                            Fixture de {g.name}
                          </p>
                          {groupMatches.map((m) => (
                            <div
                              key={m.id}
                              className={`flex items-center gap-2 text-xs rounded-xl px-3 py-2 border ${
                                m.status === 'IN_PROGRESS'
                                  ? 'bg-rose-950/30 border-rose-500/30'
                                  : m.status === 'COMPLETED'
                                  ? 'bg-emerald-950/20 border-emerald-500/20'
                                  : 'bg-slate-950/60 border-slate-800/80'
                              }`}
                            >
                              {m.startTime && (
                                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                  {new Date(m.startTime).toLocaleTimeString('es-AR', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                  {m.court?.name ? ` · ${m.court.name}` : ''}
                                </span>
                              )}
                              <span
                                className={`flex-1 truncate ${
                                  m.winnerId && m.winnerId === m.team1Id
                                    ? 'font-black text-emerald-400'
                                    : 'text-slate-200'
                                }`}
                              >
                                {m.team1?.name || 'TBD'}
                              </span>
                              <span className="text-slate-600 text-[10px]">vs</span>
                              <span
                                className={`flex-1 truncate text-right ${
                                  m.winnerId && m.winnerId === m.team2Id
                                    ? 'font-black text-emerald-400'
                                    : 'text-slate-200'
                                }`}
                              >
                                {m.team2?.name || 'TBD'}
                              </span>
                              {m.status === 'COMPLETED' && m.scoreTeam1 && (
                                <span className="font-mono font-black text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-lg shrink-0">
                                  {m.scoreTeam1}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CUADRO / LLAVES */}
        {activeTab === 'bracket' && (
          <div id="cuadro-section">
            {!selectedCategory || !hasAnyBracket || !(selectedCategory.matches || []).some((m) => !m.groupId) ? (
              <div className="rounded-3xl bg-slate-900/60 border border-slate-800 p-10 text-center space-y-2">
                <Trophy className="w-10 h-10 text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-300">
                  Las llaves eliminatorias todavía no fueron generadas para esta categoría.
                </p>
                <p className="text-xs text-slate-500">
                  Se publicarán automáticamente al finalizar la fase de zonas o cerrar las inscripciones.
                </p>
              </div>
            ) : (
              <div className="rounded-3xl bg-slate-900/60 border border-slate-800 p-5 overflow-x-auto">
                <TournamentBracket
                  matches={selectedCategory.matches}
                  format={selectedCategory.format || tournament.format}
                />
              </div>
            )}
          </div>
        )}

        {/* TAB 4: PAREJAS INSCRIPTAS */}
        {activeTab === 'teams' && (
          <div className="space-y-4">
            {!selectedCategory ? (
              <div className="rounded-3xl bg-slate-900/60 border border-slate-800 p-10 text-center text-slate-400 text-sm">
                Sin categorías cargadas todavía.
              </div>
            ) : (() => {
              const confirmed = (selectedCategory.teams || []).filter((t) => !isDummyTeam(t));
              const freeSlots = Math.max(0, (selectedCategory.teams || []).length - confirmed.length);
              return (
                <div className="rounded-3xl bg-slate-900/70 border border-slate-800 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <h3 className="text-base font-black text-white">
                      {selectedCategory.name} · Parejas Inscriptas
                    </h3>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 font-bold">
                        {confirmed.length} confirmadas
                      </span>
                      {freeSlots > 0 && (
                        <span className="px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 font-bold">
                          {freeSlots} plazas libres
                        </span>
                      )}
                    </div>
                  </div>

                  {confirmed.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-6">
                      Todavía no hay parejas inscriptas en esta categoría. ¡Sé el primero!
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {confirmed.map((team, idx) => (
                        <div
                          key={team.id}
                          className="rounded-2xl bg-slate-950/70 border border-slate-800 px-4 py-3 flex items-center gap-3"
                        >
                          <span className="w-7 h-7 rounded-xl bg-slate-800 text-slate-300 font-mono text-xs font-black flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">
                              {team.name || 'Pareja inscripta'}
                            </p>
                            {selectedCategory.isZonesPublished &&
                              (team.player1?.name || team.player2?.name) && (
                                <p className="text-[11px] text-slate-400 truncate">
                                  {[team.player1?.name, team.player2?.name].filter(Boolean).join(' · ')}
                                </p>
                              )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* BARRA INFERIOR STICKY EN CELULAR (CTA INSCRIPCIÓN)        */}
      {/* ========================================================= */}
      {tournament.status === 'REGISTRATION' && categories.length > 0 && (
        <div className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 backdrop-blur-xl border-t border-slate-800 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3 shadow-2xl">
          <div className="min-w-0">
            <p className="text-base font-black font-mono leading-none" style={{ color: branding.primaryColor }}>
              {entryFeeNum > 0 ? `$${entryFeeNum.toLocaleString('es-AR')}` : 'Gratis'}
            </p>
            <p className="text-[11px] font-bold text-slate-400 mt-0.5 truncate">
              {spotsLeft !== null
                ? spotsLeft === 0
                  ? 'Sin cupos'
                  : `${spotsLeft} ${spotsLeft === 1 ? 'lugar libre' : 'lugares libres'}`
                : 'Inscripciones abiertas'}
            </p>
          </div>
          <Link
            href={isFull ? '#' : `/torneos/${tournament.id}/registro`}
            className={`px-5 py-3 rounded-2xl font-black text-xs flex items-center gap-1.5 shadow-lg shrink-0 ${
              isFull ? 'bg-slate-700 text-slate-400 cursor-not-allowed' : 'active:scale-95'
            }`}
            style={
              isFull
                ? undefined
                : { backgroundColor: branding.primaryColor, color: branding.primaryForeground }
            }
          >
            <Users className="w-4 h-4" />
            {isFull ? 'Cupos Agotados' : 'Inscribir Pareja'}
          </Link>
        </div>
      )}
    </div>
  );
}
