'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, Play, CheckCircle2, RotateCcw, Trophy, Users, LayoutGrid,
  PlayCircle, MonitorPlay, Loader2, MapPin, Clock, Check, ExternalLink
} from 'lucide-react';
import {
  setMatchInProgress,
  updateMatchScore,
  resetMatchResult,
  generateKnockoutFromZones,
} from '@/actions/tournament-engine';
import { updateTournamentStatus } from '@/actions/tournaments';
import {
  compareStandings,
  findTiedSet,
  formatSetColumns,
  mirrorScore,
  resolveTiedSetScore,
  validateScore,
} from '@/lib/tournaments/rules';
import type { TournamentMatchView, TournamentView } from '@/lib/tournaments/types';
import PublishTournamentCommunityModal from '@/components/PublishTournamentCommunityModal';

function teamLabel(team?: {
  name?: string | null;
  player1?: { name?: string | null; lastName?: string | null } | null;
  player2?: { name?: string | null; lastName?: string | null } | null;
} | null) {
  if (!team) return 'A definir';
  if (team.name) return team.name;
  const p1 = `${team.player1?.name || ''} ${team.player1?.lastName || ''}`.trim();
  const p2 = `${team.player2?.name || ''} ${team.player2?.lastName || ''}`.trim();
  return [p1, p2].filter(Boolean).join(' / ') || 'Pareja';
}

export default function MobileTournamentDetail({ tournament }: { tournament: TournamentView }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'mesa' | 'zonas' | 'llaves' | 'equipos'>('mesa');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    tournament.categories?.[0]?.id || 'ALL'
  );
  const [scoreInputs, setScoreInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [selectedRound, setSelectedRound] = useState<number | null>(null);

  const categories = tournament.categories || [];

  const filteredCategories = useMemo(() => {
    if (selectedCategoryId === 'ALL') return categories;
    return categories.filter((c) => c.id === selectedCategoryId);
  }, [categories, selectedCategoryId]);

  const allMatches: (TournamentMatchView & { categoryName: string })[] = useMemo(() => {
    return filteredCategories.flatMap((cat) =>
      (cat.matches || []).map((m) => ({ ...m, categoryName: cat.name }))
    );
  }, [filteredCategories]);

  const liveOrPending = useMemo(
    () =>
      allMatches
        .filter(
          (m) =>
            m.status !== 'COMPLETED' &&
            m.status !== 'CANCELLED' &&
            m.team1Id &&
            m.team2Id &&
            m.team1?.player1?.phone !== 'DUMMY_PLAZA' &&
            m.team2?.player1?.phone !== 'DUMMY_PLAZA'
        )
        .sort((a, b) => {
          if (a.status === 'IN_PROGRESS' && b.status !== 'IN_PROGRESS') return -1;
          if (b.status === 'IN_PROGRESS' && a.status !== 'IN_PROGRESS') return 1;
          const tA = a.startTime ? new Date(a.startTime).getTime() : Number.MAX_SAFE_INTEGER;
          const tB = b.startTime ? new Date(b.startTime).getTime() : Number.MAX_SAFE_INTEGER;
          return tA - tB;
        }),
    [allMatches]
  );

  const completedMatches = useMemo(
    () => allMatches.filter((m) => m.status === 'COMPLETED' && m.scoreTeam1 !== 'BYE'),
    [allMatches]
  );

  const knockoutMatches = useMemo(
    () => allMatches.filter((m) => !m.groupId),
    [allMatches]
  );

  const knockoutRounds = useMemo(() => {
    const map = new Map<number, { round: number; name: string; matches: typeof knockoutMatches }>();
    for (const m of knockoutMatches) {
      if (!map.has(m.round)) {
        map.set(m.round, {
          round: m.round,
          name: m.roundName || `Ronda ${m.round}`,
          matches: [],
        });
      }
      map.get(m.round)!.matches.push(m);
    }
    return Array.from(map.values()).sort((a, b) => a.round - b.round);
  }, [knockoutMatches]);

  const activeRoundObj =
    knockoutRounds.find((r) => r.round === selectedRound) || knockoutRounds[0] || null;

  const handleStartMatch = async (matchId: string) => {
    setBusyId(matchId);
    setFeedback(null);
    const res = await setMatchInProgress(matchId);
    setBusyId(null);
    if (res.success) {
      setFeedback({ type: 'ok', text: 'Partido iniciado en vivo.' });
      router.refresh();
    } else {
      setFeedback({ type: 'err', text: res.error || 'No se pudo iniciar.' });
    }
  };

  const handleSaveScore = async (match: TournamentMatchView) => {
    let raw = (scoreInputs[match.id] || '').trim();
    if (!raw) {
      setFeedback({ type: 'err', text: 'Ingresá el resultado desde la perspectiva de Pareja 1 (ej: 6-4 6-3).' });
      return;
    }
    if (!match.team1Id || !match.team2Id) return;

    // Detectar set empatado (ej: 6-6) y resolver tiebreak directamente desde el celular
    const tiedSet = findTiedSet(raw);
    let s2 = mirrorScore(raw);
    if (tiedSet) {
      const tbInput = window.prompt(
        `Set empatado ${tiedSet.ownGames}-${tiedSet.rivalGames}. Ingresá el tiebreak para ${teamLabel(match.team1)} vs ${teamLabel(match.team2)} (ej: 7-5 o 5-7):`,
        '7-5'
      );
      if (!tbInput) return;
      const tbMatch = tbInput.trim().match(/^(\d+)\s*[-–\/]\s*(\d+)$/);
      if (!tbMatch || Number(tbMatch[1]) === Number(tbMatch[2])) {
        setFeedback({ type: 'err', text: 'Tiebreak inválido. Ingresá dos números distintos, ej: 7-5.' });
        return;
      }
      const resolved = resolveTiedSetScore(
        raw,
        tiedSet.setIndex,
        Number(tbMatch[1]),
        Number(tbMatch[2]),
        tiedSet.ownGames >= 7 ? '8-7' : '7-6'
      );
      raw = resolved.scoreTeam1;
      s2 = resolved.scoreTeam2;
    }

    const validation = validateScore(raw, s2);
    if (!validation.valid || (validation.winner !== 1 && validation.winner !== 2)) {
      setFeedback({ type: 'err', text: 'Marcador inválido o empate sin ganador. Ejemplo: 6-4 6-3' });
      return;
    }

    const winnerId = validation.winner === 1 ? match.team1Id : match.team2Id;
    setBusyId(match.id);
    setFeedback(null);
    const res = await updateMatchScore(match.id, raw, s2, winnerId);
    setBusyId(null);
    if (res.success) {
      setFeedback({ type: 'ok', text: 'Resultado guardado correctamente.' });
      setScoreInputs((prev) => ({ ...prev, [match.id]: '' }));
      router.refresh();
    } else {
      setFeedback({ type: 'err', text: res.error || 'No se pudo guardar el resultado.' });
    }
  };

  const handleGenerateKnockout = async (categoryId: string) => {
    if (!window.confirm('¿Armar llaves eliminatorias con los clasificados de las zonas?')) return;
    setBusyId(`ko_${categoryId}`);
    setFeedback(null);
    const res = await generateKnockoutFromZones(categoryId);
    setBusyId(null);
    setFeedback(
      res.success
        ? { type: 'ok', text: res.message || 'Cuadro eliminatorio generado.' }
        : { type: 'err', text: res.error || 'No se pudo generar el cuadro.' }
    );
    router.refresh();
  };

  const handleResetMatch = async (matchId: string) => {
    if (!window.confirm('¿Reabrir este partido y borrar el resultado?')) return;
    setBusyId(matchId);
    setFeedback(null);
    const res = await resetMatchResult(matchId);
    setBusyId(null);
    if (res.success) {
      setFeedback({ type: 'ok', text: 'Resultado revertido.' });
      router.refresh();
    } else {
      setFeedback({ type: 'err', text: res.error || 'No se pudo revertir.' });
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    setBusyId('status');
    const res = await updateTournamentStatus(tournament.id, newStatus);
    setBusyId(null);
    setFeedback(
      res.success
        ? { type: 'ok', text: 'Estado del torneo actualizado.' }
        : { type: 'err', text: res.error || 'Error al actualizar estado.' }
    );
    router.refresh();
  };

  return (
    <div className="space-y-3.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link href="/admin/m/torneos" className="p-2 rounded-xl bg-card border border-border shrink-0">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-base font-black truncate">{tournament.name}</h1>
            <p className="text-[11px] font-semibold text-muted-foreground">
              {categories.length} {categories.length === 1 ? 'categoría' : 'categorías'} · {liveOrPending.length} pendientes
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <PublishTournamentCommunityModal tournament={tournament} iconOnly />
          <Link href="/tv" target="_blank" className="p-2 rounded-xl bg-card border border-border text-blue-500">
            <MonitorPlay className="w-4 h-4" />
          </Link>
          <Link
            href={`/admin/torneos/${tournament.id}`}
            className="p-2 rounded-xl bg-card border border-border text-muted-foreground"
            title="Abrir gestión completa PC"
          >
            <ExternalLink className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={`p-3 rounded-2xl text-xs font-bold flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="ml-2 font-black">
            ✕
          </button>
        </div>
      )}

      {/* Selector de Categoría */}
      {categories.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('ALL')}
            className={`px-3 py-1.5 rounded-full text-xs font-black shrink-0 border ${
              selectedCategoryId === 'ALL'
                ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                : 'bg-card border-border text-muted-foreground'
            }`}
          >
            Todas
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-black shrink-0 border ${
                selectedCategoryId === cat.id
                  ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                  : 'bg-card border-border text-muted-foreground'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      )}

      {/* 4 Tabs */}
      <div className="grid grid-cols-4 p-1 rounded-2xl bg-muted/70 border border-border gap-1">
        {([
          { id: 'mesa', label: 'Mesa', icon: PlayCircle },
          { id: 'zonas', label: 'Zonas', icon: LayoutGrid },
          { id: 'llaves', label: 'Llaves', icon: Trophy },
          { id: 'equipos', label: 'Info', icon: Users },
        ] as const).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`py-2 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 ${
                active ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: MESA EN VIVO */}
      {activeTab === 'mesa' && (
        <div className="space-y-3">
          {liveOrPending.length === 0 ? (
            <div className="py-10 text-center rounded-3xl bg-card border border-dashed border-border text-xs font-semibold text-muted-foreground">
              No hay partidos pendientes por jugar.
            </div>
          ) : (
            liveOrPending.map((m) => {
              const isLive = m.status === 'IN_PROGRESS';
              const isBusy = busyId === m.id;
              return (
                <div
                  key={m.id}
                  className={`p-4 rounded-2xl bg-card border space-y-3 ${
                    isLive ? 'border-emerald-500 ring-1 ring-emerald-500/30' : 'border-border'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-black uppercase">
                    <span className="text-muted-foreground truncate">
                      {m.categoryName} · {m.group?.name || m.roundName || `Ronda ${m.round}`}
                    </span>
                    {isLive ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white animate-pulse">
                        EN JUEGO
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        Pendiente
                      </span>
                    )}
                  </div>

                  {/* Parejas */}
                  <div className="space-y-1.5 bg-muted/40 rounded-xl p-3">
                    <div className="flex items-center justify-between text-xs font-black">
                      <span className="truncate">1. {teamLabel(m.team1)}</span>
                    </div>
                    <div className="h-px bg-border/60" />
                    <div className="flex items-center justify-between text-xs font-black">
                      <span className="truncate">2. {teamLabel(m.team2)}</span>
                    </div>
                  </div>

                  {/* Cancha y Horario */}
                  {(m.court?.name || m.startTime) && (
                    <div className="flex items-center gap-3 text-[11px] font-semibold text-muted-foreground">
                      {m.court?.name && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" /> {m.court.name}
                        </span>
                      )}
                      {m.startTime && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {new Date(m.startTime).toLocaleTimeString('es-AR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          hs
                        </span>
                      )}
                    </div>
                  )}

                  {/* Carga rápida de marcador */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={scoreInputs[m.id] || ''}
                      onChange={(e) =>
                        setScoreInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      placeholder="Score P1 (ej: 6-4 6-3)"
                      className="flex-1 h-10 px-3 rounded-xl bg-muted/50 border border-border text-xs font-bold outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                    />
                    {!isLive && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStartMatch(m.id)}
                        className="px-3 h-10 rounded-xl bg-blue-600 text-white text-xs font-black flex items-center gap-1 shrink-0 active:scale-95"
                        title="Marcar en juego"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSaveScore(m)}
                      className="px-3.5 h-10 rounded-xl text-xs font-black flex items-center gap-1 shrink-0 active:scale-95"
                      style={{
                        backgroundColor: 'var(--color-primary)',
                        color: 'var(--color-primary-foreground)',
                      }}
                    >
                      {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-4 h-4" />}
                      Guardar
                    </button>
                  </div>
                </div>
              );
            })
          )}

          {/* Completados recientes */}
          {completedMatches.length > 0 && (
            <div className="space-y-2 pt-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                Finalizados ({completedMatches.length})
              </p>
              {completedMatches.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-2xl bg-card border border-border flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-muted-foreground">
                      {m.categoryName} · {m.group?.name || m.roundName || `Ronda ${m.round}`}
                    </p>
                    <p className="text-xs font-black truncate">
                      {teamLabel(m.team1)} vs {teamLabel(m.team2)}
                    </p>
                    <p className="text-xs font-mono font-black text-emerald-600 dark:text-emerald-400">
                      {m.scoreTeam1}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => handleResetMatch(m.id)}
                    className="p-2 rounded-xl bg-muted text-muted-foreground hover:text-rose-500 shrink-0"
                    title="Reabrir resultado"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ZONAS */}
      {activeTab === 'zonas' && (
        <div className="space-y-3">
          {filteredCategories.every((c) => !c.groups || c.groups.length === 0) ? (
            <div className="py-10 text-center rounded-3xl bg-card border border-dashed border-border text-xs font-semibold text-muted-foreground">
              Todavía no hay zonas generadas en esta categoría.
            </div>
          ) : (
            filteredCategories.map((cat) =>
              (cat.groups || []).map((grp) => {
                const sorted = [...(grp.teams || [])]
                  .filter((p) => p.team?.player1?.phone !== 'DUMMY_PLAZA')
                  .sort(compareStandings);
                return (
                  <div key={grp.id} className="rounded-2xl bg-card border border-border overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-muted/50 border-b border-border flex items-center justify-between">
                      <span className="text-xs font-black">
                        {cat.name} · {grp.name}
                      </span>
                      <span className="text-[10px] font-bold text-muted-foreground">
                        {sorted.length} parejas
                      </span>
                    </div>
                    <div className="divide-y divide-border/60">
                      {sorted.map((row, idx) => (
                        <div key={row.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                                idx < 2
                                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-muted text-muted-foreground'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <span className="font-bold truncate">{teamLabel(row.team)}</span>
                          </div>
                          <div className="flex items-center gap-2.5 font-mono text-[11px] shrink-0">
                            <span className="font-black text-[var(--color-primary)]">{row.points}pts</span>
                            <span className="text-muted-foreground">
                              {row.matchesWon}G-{row.matchesLost}P
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )
          )}
        </div>
      )}

      {/* TAB 3: LLAVES */}
      {activeTab === 'llaves' && (
        <div className="space-y-3">
          {knockoutRounds.length === 0 ? (
            <div className="py-8 px-4 text-center rounded-3xl bg-card border border-dashed border-border space-y-3">
              <p className="text-xs font-semibold text-muted-foreground">
                Todavía no hay cuadro eliminatorio generado.
              </p>
              {filteredCategories
                .filter((cat) => (cat.groups?.length || 0) > 0)
                .map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    disabled={busyId === `ko_${cat.id}`}
                    onClick={() => handleGenerateKnockout(cat.id)}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-black active:scale-95"
                    style={{
                      backgroundColor: 'var(--color-primary)',
                      color: 'var(--color-primary-foreground)',
                    }}
                  >
                    {busyId === `ko_${cat.id}` ? 'Generando...' : `Armar Llaves de ${cat.name} desde Zonas`}
                  </button>
                ))}
            </div>
          ) : (
            <>
              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {knockoutRounds.map((r) => {
                  const isSel = activeRoundObj?.round === r.round;
                  return (
                    <button
                      key={r.round}
                      type="button"
                      onClick={() => setSelectedRound(r.round)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-black shrink-0 border ${
                        isSel
                          ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                          : 'bg-card border-border text-muted-foreground'
                      }`}
                    >
                      {r.name}
                    </button>
                  );
                })}
              </div>

              {activeRoundObj && (
                <div className="space-y-2.5">
                  {activeRoundObj.matches
                    .filter((m) => m.scoreTeam1 !== 'BYE' && m.scoreTeam2 !== 'BYE')
                    .map((m) => {
                      const cols = formatSetColumns(m.scoreTeam1, m.scoreTeam2);
                      return (
                    <div key={m.id} className="p-3.5 rounded-2xl bg-card border border-border space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-bold text-muted-foreground">
                        <span>{m.categoryName}</span>
                        <span>{m.status === 'COMPLETED' ? 'Finalizado' : m.status === 'IN_PROGRESS' ? 'En juego' : 'Programado'}</span>
                      </div>
                      <div className="space-y-1">
                        <div
                          className={`flex items-center justify-between text-xs p-2 rounded-xl ${
                            m.winnerId && m.winnerId === m.team1Id
                              ? 'bg-emerald-500/15 font-black text-emerald-700 dark:text-emerald-300'
                              : 'bg-muted/40 font-bold'
                          }`}
                        >
                          <span className="truncate">{teamLabel(m.team1)}</span>
                          {m.scoreTeam1 && <span className="font-mono ml-2 shrink-0 tracking-wider">{cols.team1}</span>}
                        </div>
                        <div
                          className={`flex items-center justify-between text-xs p-2 rounded-xl ${
                            m.winnerId && m.winnerId === m.team2Id
                              ? 'bg-emerald-500/15 font-black text-emerald-700 dark:text-emerald-300'
                              : 'bg-muted/40 font-bold'
                          }`}
                        >
                          <span className="truncate">{teamLabel(m.team2)}</span>
                          {m.scoreTeam2 && <span className="font-mono ml-2 shrink-0 tracking-wider">{cols.team2}</span>}
                        </div>
                      </div>
                    </div>
                      );
                    })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: INFO & EQUIPOS */}
      {activeTab === 'equipos' && (
        <div className="space-y-3">
          {/* Cambiar estado rápido */}
          <div className="p-4 rounded-2xl bg-card border border-border space-y-2.5">
            <p className="text-xs font-black">Estado del Torneo</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'REGISTRATION', label: '📋 Inscripciones' },
                { id: 'REGISTRATION_CLOSED', label: '🔒 Cerradas' },
                { id: 'ONGOING', label: '🔴 En Curso' },
                { id: 'COMPLETED', label: '✅ Finalizado' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  disabled={busyId === 'status'}
                  onClick={() => handleStatusChange(st.id)}
                  className={`py-2.5 px-2 rounded-xl text-xs font-black border ${
                    tournament.status === st.id
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                      : 'bg-muted/40 border-border'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Parejas */}
          {filteredCategories.map((cat) => {
            const realTeams = (cat.teams || []).filter((t) => t.player1?.phone !== 'DUMMY_PLAZA');
            const freeSlots = (cat.teams || []).length - realTeams.length;
            return (
            <div key={cat.id} className="rounded-2xl bg-card border border-border overflow-hidden">
              <div className="px-3.5 py-2.5 bg-muted/50 border-b border-border flex items-center justify-between">
                <span className="text-xs font-black">{cat.name}</span>
                <span className="text-[11px] font-bold text-muted-foreground">
                  {realTeams.length} confirmadas{freeSlots > 0 ? ` · ${freeSlots} libres` : ''}
                </span>
              </div>
              <div className="divide-y divide-border/60">
                {realTeams.map((t) => (
                  <div key={t.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold truncate">{teamLabel(t)}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                        t.isPaid
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {t.isPaid ? 'Pago OK' : 'Pendiente'}
                    </span>
                  </div>
                ))}
                {realTeams.length === 0 && (
                  <p className="p-4 text-center text-xs text-muted-foreground">Sin parejas inscriptas.</p>
                )}
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
