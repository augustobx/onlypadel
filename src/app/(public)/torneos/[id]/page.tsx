import { getTournamentDetails } from "@/actions/public-tournaments";
import Link from "next/link";
import { ArrowLeft, Users, Calendar, Trophy, Clock, LayoutGrid, Radio, MapPin, Zap } from "lucide-react";
import TournamentBracket from "@/components/TournamentBracket";
import AutoRefresh from "@/components/AutoRefresh";
import TournamentChampionHero from "@/components/TournamentChampionHero";
import { getTournamentChampions } from "@/lib/tournaments/champions";
import { compareStandings } from "@/lib/tournaments/rules";

export default async function PublicTournamentDetail(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const response = await getTournamentDetails(params.id);
  const tournament = response.success && response.data ? response.data : null;

  if (!tournament) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-gradient-to-br from-slate-900 to-slate-950">
        <Trophy className="w-16 h-16 text-slate-700 mb-6" />
        <h1 className="text-2xl font-bold text-slate-300">Torneo no encontrado</h1>
        <Link href="/torneos" className="mt-4 text-blue-400 hover:text-blue-300 transition-colors">← Volver a Torneos</Link>
      </div>
    );
  }

  const formatLabels: Record<string, string> = {
    'KNOCKOUT': 'Eliminación Directa',
    'ROUND_ROBIN': 'Zonas (Round Robin)',
    'MIXED': 'Mixto',
  };

  const statusColors: Record<string, string> = {
    'DRAFT': 'bg-slate-500',
    'REGISTRATION': 'bg-emerald-500',
    'REGISTRATION_CLOSED': 'bg-amber-500',
    'ONGOING': 'bg-red-500',
    'COMPLETED': 'bg-blue-500',
  };

  const isRealMatch = (m: { team1?: { player1?: { phone?: string | null } | null } | null; team2?: { player1?: { phone?: string | null } | null } | null }) =>
    m.team1?.player1?.phone !== 'DUMMY_PLAZA' && m.team2?.player1?.phone !== 'DUMMY_PLAZA';

  // Partidos en vivo (IN_PROGRESS)
  const liveMatches = (tournament.categories || []).flatMap(cat => 
    (cat.matches || [])
      .filter(m => m.status === 'IN_PROGRESS' && isRealMatch(m))
      .map(m => ({ ...m, categoryName: cat.name, isZonesPublished: cat.isZonesPublished }))
  );

  // Próximos partidos programados (SCHEDULED con horario, solo zonas publicadas o llaves reales)
  const upcomingMatches = (tournament.categories || []).flatMap(cat => 
    (cat.matches || [])
      .filter(m => m.status === 'SCHEDULED' && m.startTime && m.team1Id && m.team2Id && isRealMatch(m) && (!m.groupId || cat.isZonesPublished))
      .map(m => ({ ...m, categoryName: cat.name, isZonesPublished: cat.isZonesPublished }))
  ).sort((a, b) => new Date(a.startTime!).getTime() - new Date(b.startTime!).getTime());

  // Campeones del torneo si concluyó alguna final o categoría
  const champions = getTournamentChampions(tournament as any);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-white">
      {/* Auto-refresco en vivo cada 15 segundos */}
      <AutoRefresh intervalMs={15000} />

      {/* HERO */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-600/20 via-purple-600/10 to-emerald-600/20 blur-3xl"></div>
        <div className="relative max-w-5xl mx-auto px-4 pt-6 pb-10 md:pt-10 md:pb-16">
          <Link href="/torneos" className="inline-flex items-center gap-2 text-slate-400 hover:text-white mb-8 transition-colors text-sm">
            <ArrowLeft className="w-4 h-4" /> Volver a Torneos
          </Link>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <span className={`${statusColors[tournament.status] || 'bg-slate-500'} text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider`}>
                  {tournament.status === 'REGISTRATION' ? '📋 Inscripciones Abiertas' :
                   tournament.status === 'REGISTRATION_CLOSED' ? '🔒 Inscripciones Cerradas' :
                   tournament.status === 'ONGOING' ? '🔴 En Juego' :
                   tournament.status === 'COMPLETED' ? '✅ Finalizado' : '📝 Próximamente'}
                </span>
                <span className="text-slate-500 text-xs font-medium uppercase">{formatLabels[tournament.format] || tournament.format}</span>
              </div>
              <h1 className="text-4xl md:text-5xl font-black tracking-tight mb-4">{tournament.name}</h1>
              <div className="flex flex-wrap gap-4 text-sm text-slate-400">
                <span className="flex items-center gap-1"><Calendar className="w-4 h-4" /> {new Date(tournament.startDate).toLocaleDateString('es-AR')} — {new Date(tournament.endDate).toLocaleDateString('es-AR')}</span>
                <span className="flex items-center gap-1"><Users className="w-4 h-4" /> Inscripción: ${tournament.entryFee.toString()}</span>
              </div>
            </div>

            {tournament.status === 'REGISTRATION' && tournament.categories.length > 0 && (() => {
              const realTeamsCount = tournament.categories.reduce((acc, cat) => 
                acc + (cat.teams?.filter(t => t.player1?.phone !== 'DUMMY_PLAZA').length || 0), 0
              );
              const isFull = tournament.maxTeams ? realTeamsCount >= tournament.maxTeams : false;
              
              return (
                <div className="flex flex-col items-end gap-2">
                  <Link 
                    href={isFull ? '#' : `/torneos/${tournament.id}/registro`} 
                    className={`font-bold py-4 px-8 rounded-2xl transition-all shadow-lg text-center flex items-center justify-center gap-2 ${
                      isFull 
                        ? 'bg-slate-700 text-slate-400 cursor-not-allowed' 
                        : 'bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white shadow-emerald-500/30 active:scale-95'
                    }`}
                  >
                    <Users className="w-5 h-5" /> 
                    {isFull ? 'Cupos Agotados' : 'Inscribir Pareja'}
                  </Link>
                  {tournament.maxTeams && (
                    <span className={`text-sm font-medium ${isFull ? 'text-red-400' : 'text-emerald-400'}`}>
                      {realTeamsCount} / {tournament.maxTeams} cupos ocupados
                    </span>
                  )}
                </div>
              );
            })()}

            {tournament.status === 'ONGOING' && (
              <div className="bg-red-500/15 text-red-400 font-bold py-3 px-6 rounded-2xl border border-red-500/20 flex items-center gap-2">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                </span>
                TORNEO EN JUEGO
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECCIÓN CAMPEÓN DEL TORNEO (HERO DE HONOR PARA PWA) */}
      {champions.length > 0 && (
        <div className="max-w-5xl mx-auto px-4 pt-2">
          <TournamentChampionHero champions={champions} tournamentName={tournament.name} />
        </div>
      )}

      {/* SECCIÓN EN VIVO / TIEMPO REAL */}
      {(liveMatches.length > 0 || (tournament.status === 'ONGOING' && upcomingMatches.length > 0)) && (
        <div className="max-w-5xl mx-auto px-4 pb-8 space-y-6">
          {/* PARTIDOS EN CANCHA AHORA */}
          {liveMatches.length > 0 && (
            <div className="bg-gradient-to-r from-red-950/40 via-red-900/30 to-slate-900 border border-red-500/30 rounded-3xl p-6 shadow-xl backdrop-blur-md">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className="relative flex h-3.5 w-3.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-red-500"></span>
                  </span>
                  <h2 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                    🎾 En Cancha Ahora — En Vivo
                  </h2>
                </div>
                <span className="text-xs text-red-300 font-mono font-bold animate-pulse">
                  ACTUALIZACIÓN EN TIEMPO REAL
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {liveMatches.map((m: any) => (
                  <div key={m.id} className="bg-slate-900/90 border border-red-500/40 rounded-2xl p-4 space-y-3 shadow-lg">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-red-400 bg-red-500/10 border border-red-500/20 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {m.court?.name || 'Cancha Asignada'}
                      </span>
                      <span className="text-slate-400 font-bold">{m.categoryName} • {m.roundName || 'Partido'}</span>
                    </div>

                    <div className="flex items-center justify-between font-black text-sm text-slate-100">
                      <div className="truncate max-w-[40%]">{m.team1?.name || '?'}</div>
                      <div className="px-3 py-1 bg-red-500/20 border border-red-500/30 rounded-xl font-mono text-sm text-red-300 font-black">
                        {m.scoreTeam1 ? m.scoreTeam1 : 'EN JUEGO'}
                      </div>
                      <div className="truncate max-w-[40%] text-right">{m.team2?.name || '?'}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PRÓXIMOS TURNOS / PARTIDOS */}
          {upcomingMatches.length > 0 && (
            <div className="bg-slate-800/40 border border-slate-700/50 rounded-3xl p-6 backdrop-blur-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-sm text-slate-300 flex items-center gap-2 uppercase tracking-wider">
                  <Clock className="w-4 h-4 text-emerald-400" /> Próximos Partidos Programados
                </h3>
                <span className="text-xs text-slate-500">Orden cronológico</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {upcomingMatches.slice(0, 6).map((m: any) => (
                  <div key={m.id} className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between text-slate-400">
                      <span className="font-bold text-emerald-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(m.startTime).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} hs
                      </span>
                      <span className="text-[10px] text-slate-400">{m.court?.name || 'Cancha'}</span>
                    </div>
                    <div className="font-bold text-slate-200 truncate">
                      {m.team1?.name || '?'} vs {m.team2?.name || '?'}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {m.categoryName} • {m.roundName || 'Fecha'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* CATEGORIAS */}
      <div className="max-w-5xl mx-auto px-4 pb-12 space-y-12">
        {tournament.categories.length === 0 ? (
          <div className="text-center py-16 bg-slate-800/30 rounded-3xl border border-slate-700/50">
            <Trophy className="w-12 h-12 text-slate-700 mx-auto mb-4" />
            <p className="text-slate-500 text-lg">Las categorías se publicarán próximamente.</p>
          </div>
        ) : (
          tournament.categories.map((category) => (
            <div key={category.id} className="space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-700/50 pb-3">
                <Trophy className="w-6 h-6 text-yellow-500" />
                <h2 className="text-2xl font-bold">{category.name}</h2>
                {(() => {
                  const realCount = (category.teams || []).filter(t => t.player1?.phone !== 'DUMMY_PLAZA').length;
                  const totalSlots = (category.teams || []).length;
                  return (
                    <span className="text-xs text-slate-400 bg-slate-800 px-3 py-1 rounded-full">
                      {realCount} {totalSlots > realCount ? `de ${totalSlots} parejas confirmadas` : 'parejas'}
                    </span>
                  );
                })()}
              </div>

              {/* TABLAS DE ZONAS */}
              {category.groups.length > 0 && (
                category.isZonesPublished ? (
                  <div id="zonas-section" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 scroll-mt-6">
                    {category.groups.map((g) => {
                      // Partidos del grupo
                      const groupMatches = category.matches
                        ?.filter((m) => m.groupId === g.id)
                        ?.sort((a, b) => {
                          if (a.startTime && b.startTime) return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
                          return a.matchOrder - b.matchOrder;
                        }) || [];

                      return (
                        <div key={g.id} className="bg-slate-800/50 rounded-2xl p-5 border border-slate-700/50 backdrop-blur-sm">
                          <h3 className="font-bold text-lg mb-4 text-center text-yellow-400">{g.name}</h3>
                          
                          {/* Tabla de posiciones */}
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="text-slate-500 border-b border-slate-700/50">
                                <th className="text-left pb-2">Pareja</th>
                                <th className="pb-2 text-center">Pts</th>
                                <th className="pb-2 text-center">PJ</th>
                                <th className="pb-2 text-center">SG</th>
                                <th className="pb-2 text-center">SP</th>
                              </tr>
                            </thead>
                            <tbody>
                              {[...g.teams]
                                .filter((gt) => gt.team?.player1?.phone !== 'DUMMY_PLAZA')
                                .sort(compareStandings)
                                .map((gt) => (
                                <tr key={gt.id} className="border-b border-slate-800/50">
                                  <td className="py-3 font-medium">{gt.team?.name}</td>
                                  <td className="py-3 text-center font-bold text-emerald-400">{gt.points}</td>
                                  <td className="py-3 text-center text-slate-400">{gt.matchesPlayed}</td>
                                  <td className="py-3 text-center text-slate-400">{gt.setsWon}</td>
                                  <td className="py-3 text-center text-slate-400">{gt.setsLost}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>

                          {/* Partidos del grupo */}
                          {groupMatches.length > 0 && (
                            <div id="partidos-section" className="mt-4 pt-3 border-t border-slate-700/30 space-y-1.5 scroll-mt-6">
                              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Fixture</p>
                              {groupMatches.map((m) => (
                                <div key={m.id} className={`flex items-center text-xs rounded-lg px-2 py-1.5 ${
                                  m.status === 'COMPLETED' ? 'bg-emerald-900/10' :
                                  m.status === 'IN_PROGRESS' ? 'bg-red-900/15' :
                                  'bg-slate-900/30'
                                }`}>
                                  {m.startTime && (
                                    <span className="text-slate-500 font-mono shrink-0 flex items-center gap-1 mr-2">
                                      <Clock className="w-2.5 h-2.5 text-emerald-400" />
                                      {new Date(m.startTime).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                                      {m.court?.name && (
                                        <span className="text-[10px] text-slate-400 bg-slate-800/80 px-1.5 py-0.2 rounded font-sans">
                                          {m.court.name}
                                        </span>
                                      )}
                                    </span>
                                  )}
                                  <span className={`flex-1 truncate ${m.winnerId === m.team1Id && m.winnerId ? 'font-bold text-emerald-400' : 'text-slate-300'}`}>
                                    {m.team1?.name || '?'}
                                  </span>
                                  <span className="text-slate-600 mx-1 shrink-0">vs</span>
                                  <span className={`flex-1 truncate text-right ${m.winnerId === m.team2Id && m.winnerId ? 'font-bold text-emerald-400' : 'text-slate-300'}`}>
                                    {m.team2?.name || '?'}
                                  </span>
                                  {m.status === 'COMPLETED' && m.scoreTeam1 && (
                                    <span className="ml-2 font-mono text-emerald-400 font-bold shrink-0">{m.scoreTeam1}</span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div id="zonas-section" className="bg-slate-800/40 rounded-2xl p-8 border border-slate-700/50 text-center scroll-mt-6">
                    <div className="w-12 h-12 bg-amber-500/10 rounded-2xl flex items-center justify-center mx-auto mb-3">
                      <LayoutGrid className="w-6 h-6 text-amber-400" />
                    </div>
                    <h3 className="font-bold text-lg text-slate-200">Zonas en Confección</h3>
                    <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                      El club se encuentra organizando las zonas y horarios para esta categoría. El fixture oficial se publicará a la brevedad.
                    </p>
                  </div>
                )
              )}

              {/* CUADRO DE ELIMINACIÓN */}
              {category.matches.length > 0 ? (
                <div id="cuadro-section" className="overflow-x-auto pb-4 -mx-4 px-4 scroll-mt-6">
                  <TournamentBracket matches={category.matches} format={category.format || tournament.format} />
                </div>
              ) : (
                <div id="cuadro-section" className="bg-slate-800/30 rounded-2xl p-10 text-center text-slate-500 border border-slate-700/30 scroll-mt-6">
                  Las llaves se publicarán una vez se cierren las inscripciones.
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
