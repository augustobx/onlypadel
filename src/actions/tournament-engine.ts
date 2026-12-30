'use server';

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin-auth';
import type { TournamentFormat } from '@prisma/client';
import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { compareStandings, createFirstRoundSlots, createSeededKnockoutSlots, distributeTeamsToZones, parseScore, validateScore, mirrorScore, type ZoneDistributionMode } from '@/lib/tournaments/rules';
import { validatePairCategory, normalizeCategory, CATEGORY_RANKS } from '@/lib/tournaments/category-rules';
import { normalizePhoneForWhatsApp } from '@/lib/whatsapp/notifications';
import { AUTO_DEFAULT_PASSWORD } from '@/lib/default-password';
import { Prisma } from '@prisma/client';

// ============================================================
// HELPERS
// ============================================================

function revalidateTournamentPaths() {
  revalidatePath('/admin/torneos', 'layout');
  revalidatePath('/admin/m/torneos', 'layout');
  revalidatePath('/torneos', 'layout');
  revalidatePath('/tv');
}

function parseArgentinaDateTime(value: string): Date {
  const trimmed = value.trim();
  const hasTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed);
  return new Date(hasTz ? trimmed : `${trimmed}-03:00`);
}

function getRoundNames(totalRounds: number): { [key: number]: string } {
  const roundNames: { [key: number]: string } = {};
  if (totalRounds === 1) { roundNames[1] = 'Final'; }
  else if (totalRounds === 2) { roundNames[1] = 'Semifinal'; roundNames[2] = 'Final'; }
  else if (totalRounds === 3) { roundNames[1] = 'Cuartos de Final'; roundNames[2] = 'Semifinal'; roundNames[3] = 'Final'; }
  else {
    for (let r = 1; r <= totalRounds; r++) {
      if (r === totalRounds) roundNames[r] = 'Final';
      else if (r === totalRounds - 1) roundNames[r] = 'Semifinal';
      else if (r === totalRounds - 2) roundNames[r] = 'Cuartos de Final';
      else roundNames[r] = `Ronda ${r}`;
    }
  }
  return roundNames;
}

function validateMatchScore(scoreTeam1: string, scoreTeam2: string, winnerId: string, team1Id: string, team2Id: string) {
  const result = validateScore(scoreTeam1, scoreTeam2);
  const { team1: s1, team2: s2 } = result;
  if (!result.valid) throw new Error('INVALID_SCORE');
  if (winnerId !== team1Id && winnerId !== team2Id) throw new Error('INVALID_WINNER');
  const expectedWinner = result.winner === 1 ? team1Id : result.winner === 2 ? team2Id : null;
  if (!expectedWinner || expectedWinner !== winnerId) throw new Error('WINNER_SCORE_MISMATCH');
  return { s1, s2 };
}

type TournamentDb = Pick<typeof prisma,
  'tournamentGroupTeam' | 'tournamentMatch' | 'court' | 'booking' | 'fixedBooking'
>;

async function recomputeGroupStandings(tx: TournamentDb, groupId: string) {
  const placements = await tx.tournamentGroupTeam.findMany({ where: { groupId } });
  const stats = new Map(placements.map((placement) => [placement.teamId, {
    points: 0, matchesPlayed: 0, matchesWon: 0, matchesLost: 0,
    setsWon: 0, setsLost: 0, gamesWon: 0, gamesLost: 0,
  }]));
  const matches = await tx.tournamentMatch.findMany({
    where: { groupId, status: 'COMPLETED', winnerId: { not: null } },
  });

  for (const match of matches) {
    if (!match.team1Id || !match.team2Id || !match.winnerId) continue;
    const team1 = stats.get(match.team1Id);
    const team2 = stats.get(match.team2Id);
    if (!team1 || !team2) continue;
    const s1 = parseScore(match.scoreTeam1 || '');
    const s2 = parseScore(match.scoreTeam2 || '');
    team1.matchesPlayed++; team2.matchesPlayed++;
    team1.setsWon += s1.sets; team1.setsLost += s2.sets;
    team2.setsWon += s2.sets; team2.setsLost += s1.sets;
    team1.gamesWon += s1.games; team1.gamesLost += s2.games;
    team2.gamesWon += s2.games; team2.gamesLost += s1.games;
    if (match.winnerId === match.team1Id) {
      team1.matchesWon++; team1.points += 3; team2.matchesLost++;
    } else {
      team2.matchesWon++; team2.points += 3; team1.matchesLost++;
    }
  }

  await Promise.all([...stats.entries()].map(([teamId, data]) =>
    tx.tournamentGroupTeam.updateMany({ where: { groupId, teamId }, data })
  ));
}

async function getFeederSlot(tx: TournamentDb, matchId: string, nextMatchId: string) {
  const feeders = await tx.tournamentMatch.findMany({
    where: { nextMatchId },
    orderBy: [{ round: 'asc' }, { matchOrder: 'asc' }],
    select: { id: true },
  });
  return feeders.findIndex((feeder) => feeder.id === matchId) === 0 ? 'team1Id' : 'team2Id';
}

const DEFAULT_MATCH_DURATION_MINUTES = 90;

function minutesOfDay(value: Date) {
  return value.getHours() * 60 + value.getMinutes();
}

async function assertCourtAvailable(
  tx: TournamentDb,
  courtId: string,
  startTime: Date,
  excludeMatchId?: string,
  durationMinutes: number = DEFAULT_MATCH_DURATION_MINUTES,
) {
  if (!courtId) throw new Error('COURT_NOT_AVAILABLE');
  if (Number.isNaN(startTime.getTime())) throw new Error('INVALID_START_TIME');

  const safeDuration = Math.max(15, durationMinutes);
  const windowStart = new Date(startTime.getTime() - safeDuration * 60_000);
  const endTime = new Date(startTime.getTime() + safeDuration * 60_000);

  const court = await tx.court.findFirst({ where: { id: courtId, isActive: true } });
  if (!court) throw new Error('COURT_NOT_AVAILABLE');

  // Verificar colisión con otros partidos de torneo en la misma cancha
  const conflictingMatch = await tx.tournamentMatch.findFirst({
    where: {
      courtId,
      status: { not: 'CANCELLED' },
      ...(excludeMatchId ? { id: { not: excludeMatchId } } : {}),
      startTime: {
        gt: windowStart,
        lt: endTime,
      },
    },
    select: { id: true },
  });
  if (conflictingMatch) throw new Error('COURT_CONFLICT_TOURNAMENT');

  // El torneo tiene prioridad absoluta: cancelamos y liberamos turnos regulares en conflicto
  await tx.booking.updateMany({
    where: { 
      courtId, 
      status: { not: 'CANCELLED' }, 
      startTime: { lt: endTime }, 
      endTime: { gt: startTime } 
    },
    data: { status: 'CANCELLED', slotKey: null },
  });
}

function courtError(error: unknown) {
  if (!(error instanceof Error)) return null;
  if (error.message === 'COURT_CONFLICT_TOURNAMENT' || error.message === 'COURT_CONFLICT') return 'La cancha ya tiene otro partido de torneo programado en ese horario';
  if (error.message === 'OUTSIDE_BUSINESS_HOURS') return 'El partido queda fuera del horario habilitado de la cancha';
  if (error.message === 'COURT_NOT_AVAILABLE') return 'La cancha no existe o está inactiva';
  if (error.message === 'INVALID_START_TIME') return 'La fecha u hora no es válida';
  return null;
}

function shuffled<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function buildKnockout(
  tx: TournamentDb,
  categoryId: string,
  teams: { id: string }[],
  customFirstRoundSlots?: ([{ id: string } | null, { id: string } | null])[],
) {
  if (teams.length < 2) throw new Error('NOT_ENOUGH_TEAMS');
  const firstRoundSlots = customFirstRoundSlots ?? createFirstRoundSlots(teams);
  const bracketSize = firstRoundSlots.length * 2;
  const totalRounds = Math.log2(bracketSize);
  const roundNames = getRoundNames(totalRounds);

  const rounds: string[][] = [];
  const firstRound: string[] = [];
  for (let index = 0; index < firstRoundSlots.length; index++) {
    const [team1, team2] = firstRoundSlots[index];
    const byeWinner = team1 && !team2 ? team1 : team2 && !team1 ? team2 : null;
    const match = await tx.tournamentMatch.create({
      data: {
        categoryId,
        round: 1,
        matchOrder: index + 1,
        roundName: roundNames[1],
        team1Id: team1?.id || null,
        team2Id: team2?.id || null,
        winnerId: byeWinner?.id || null,
        status: byeWinner ? 'COMPLETED' : 'SCHEDULED',
        scoreTeam1: byeWinner ? (team1 ? 'BYE' : '-') : null,
        scoreTeam2: byeWinner ? (team2 ? 'BYE' : '-') : null,
      },
    });
    firstRound.push(match.id);
  }
  rounds.push(firstRound);

  for (let round = 2; round <= totalRounds; round++) {
    const previous = rounds[round - 2];
    const current: string[] = [];
    for (let index = 0; index < previous.length / 2; index++) {
      const feeder1Id = previous[index * 2];
      const feeder2Id = previous[index * 2 + 1];
      const feeders = await tx.tournamentMatch.findMany({
        where: { id: { in: [feeder1Id, feeder2Id] } },
        orderBy: { matchOrder: 'asc' },
      });
      const match = await tx.tournamentMatch.create({
        data: {
          categoryId,
          round,
          matchOrder: index + 1,
          roundName: roundNames[round],
          team1Id: feeders[0]?.winnerId || null,
          team2Id: feeders[1]?.winnerId || null,
        },
      });
      await tx.tournamentMatch.updateMany({
        where: { id: { in: [feeder1Id, feeder2Id] } },
        data: { nextMatchId: match.id },
      });
      current.push(match.id);
    }
    rounds.push(current);
  }

  return { bracketSize, byes: bracketSize - teams.length };
}

// ============================================================
// CREAR CATEGORÍA
// ============================================================
export async function createCategory(
  tournamentId: string,
  name: string,
  level: number | null,
  format: TournamentFormat,
  options?: {
    categoryType?: 'CATEGORIA_UNICA' | 'SUMA' | 'LIBRE';
    baseCategory?: string | null;
    targetSum?: number | null;
  }
) {
  try {
    await requireAdmin();
    const cleanName = name.trim();
    if (!cleanName) return { success: false, error: 'El nombre de la categoría es obligatorio' };

    // Inferir modalidad automáticamente si no se especificó
    let categoryType = options?.categoryType;
    let baseCategory = options?.baseCategory ?? null;
    let targetSum = options?.targetSum ?? null;

    if (!categoryType) {
      const sumMatch = cleanName.match(/^suma\s*(\d+)/i);
      const normalized = normalizeCategory(cleanName);
      if (sumMatch) {
        categoryType = 'SUMA';
        targetSum = Number(sumMatch[1]) || 15;
      } else if (CATEGORY_RANKS[normalized]) {
        categoryType = 'CATEGORIA_UNICA';
        baseCategory = normalized;
      } else {
        categoryType = 'LIBRE';
      }
    }

    await prisma.tournamentCategory.create({
      data: {
        tournamentId,
        name: cleanName,
        level,
        format,
        categoryType,
        baseCategory: categoryType === 'CATEGORIA_UNICA' ? baseCategory : null,
        targetSum: categoryType === 'SUMA' ? (targetSum || 15) : null,
      }
    });
    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error(error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { success: false, error: `Ya existe una categoría llamada "${name.trim()}" en este torneo.` };
    }
    return { success: false, error: 'Error al crear categoría' };
  }
}

// ============================================================
// RENOMBRAR CATEGORÍA (#9)
// ============================================================
export async function renameCategory(categoryId: string, newName: string) {
  try {
    await requireAdmin();
    if (!newName.trim()) return { success: false, error: 'El nombre no puede estar vacío' };
    
    const cat = await prisma.tournamentCategory.update({
      where: { id: categoryId },
      data: { name: newName.trim() }
    });
    revalidatePath(`/admin/torneos/${cat.tournamentId}`);
    revalidatePath('/torneos');
    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false, error: 'Error al renombrar categoría' };
  }
}

// ============================================================
// ELIMINAR CATEGORÍA
// ============================================================
export async function deleteCategory(categoryId: string) {
  try {
    await requireAdmin();
    const cat = await prisma.tournamentCategory.findUnique({ where: { id: categoryId } });
    await prisma.tournamentCategory.delete({ where: { id: categoryId } });
    if (cat) {
      revalidatePath(`/admin/torneos/${cat.tournamentId}`);
      revalidatePath('/torneos');
    }
    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false, error: 'Error al eliminar categoría' };
  }
}

// ============================================================
// ELIMINAR EQUIPO (FIX #6 — revalidatePath)
// ============================================================
export async function deleteTeam(teamId: string) {
  try {
    await requireAdmin();
    const team = await prisma.tournamentTeam.findUnique({
      where: { id: teamId },
      include: {
        category: true,
        player1: true,
        groupPlacements: { include: { group: true } },
      }
    });
    if (!team) return { success: false, error: 'Equipo no encontrado' };

    // Bloquear eliminación si la pareja ya tiene partidos en juego o finalizados
    const playedMatchCount = await prisma.tournamentMatch.count({
      where: {
        OR: [{ team1Id: teamId }, { team2Id: teamId }],
        status: { in: ['IN_PROGRESS', 'COMPLETED'] },
      },
    });
    if (playedMatchCount > 0) {
      return {
        success: false,
        error: 'No se puede eliminar una pareja que ya tiene partidos en juego o finalizados. Revertí los resultados primero.',
      };
    }

    // Si el equipo está en una zona con partidos generados, podemos liberar la plaza (volver a Plaza Libre)
    // para preservar el cronograma, canchas y fixture del torneo
    const matchCount = await prisma.tournamentMatch.count({
      where: { OR: [{ team1Id: teamId }, { team2Id: teamId }] }
    });

    if (team.groupPlacements && team.groupPlacements.length > 0 && matchCount > 0 && team.player1?.phone !== 'DUMMY_PLAZA') {
      let dummyUser = await prisma.user.findFirst({ where: { phone: 'DUMMY_PLAZA' } });
      if (!dummyUser) {
        dummyUser = await prisma.user.create({
          data: {
            name: 'Plaza Libre',
            phone: 'DUMMY_PLAZA',
            role: 'PLAYER',
          }
        });
      }

      const group = team.groupPlacements[0].group;
      const groupLetter = group ? group.name.replace('Zona ', '').trim() : 'A';

      await prisma.$transaction(async (tx) => {
        await tx.tournamentTeam.update({
          where: { id: teamId },
          data: {
            name: `Plaza libre ${groupLetter}`,
            player1Id: dummyUser.id,
            player2Id: null,
            phone1: null,
            phone2: null,
            isPaid: false,
          }
        });
        await tx.tournamentGroupTeam.updateMany({
          where: { teamId },
          data: {
            points: 0,
            matchesPlayed: 0,
            matchesWon: 0,
            matchesLost: 0,
            setsWon: 0,
            setsLost: 0,
            gamesWon: 0,
            gamesLost: 0,
            rank: null,
          },
        });
      });

      revalidateTournamentPaths();
      return { success: true };
    }

    await prisma.$transaction(async (tx) => {
      // 1. Grupos donde estaba este equipo
      const placements = await tx.tournamentGroupTeam.findMany({
        where: { teamId },
        select: { groupId: true }
      });
      const groupIds = placements.map(p => p.groupId);

      // 2. Eliminar de grupos
      await tx.tournamentGroupTeam.deleteMany({
        where: { teamId }
      });

      // 3. Eliminar partidos donde el equipo participaba
      await tx.tournamentMatch.deleteMany({
        where: {
          OR: [
            { team1Id: teamId },
            { team2Id: teamId }
          ]
        }
      });

      // 4. Regenerar partidos para los grupos afectados con los equipos restantes
      for (const gId of groupIds) {
        const remainingPlacements = await tx.tournamentGroupTeam.findMany({
          where: { groupId: gId },
          include: { team: true }
        });

        await tx.tournamentMatch.deleteMany({
          where: { groupId: gId }
        });

        const teams = remainingPlacements.map(gp => gp.team);
        const t: ({ id: string } | null)[] = [...teams];
        if (t.length % 2 !== 0) t.push(null);

        const matches: { t1: { id: string }; t2: { id: string }; round: number }[] = [];
        const n = t.length;
        for (let round = 0; round < n - 1; round++) {
          for (let i = 0; i < n / 2; i++) {
            const t1 = t[i];
            const t2 = t[n - 1 - i];
            if (t1 && t2) {
              matches.push({ t1, t2, round: round + 1 });
            }
          }
          t.splice(1, 0, t.pop()!);
        }

        let matchIndex = 0;
        for (const m of matches) {
          await tx.tournamentMatch.create({
            data: {
              categoryId: team.categoryId,
              groupId: gId,
              round: m.round,
              matchOrder: matchIndex + 1,
              team1Id: m.t1.id,
              team2Id: m.t2.id,
              roundName: `Zona - Fecha ${m.round}`,
              status: 'SCHEDULED'
            }
          });
          matchIndex++;
        }
      }

      // 5. Eliminar el equipo
      await tx.tournamentTeam.delete({ where: { id: teamId } });
    });

    revalidateTournamentPaths();
    revalidatePath(`/admin/torneos/${team.category.tournamentId}`);
    revalidatePath('/torneos');
    return { success: true };
  } catch (error) {
    console.error('deleteTeam error:', error);
    return { success: false, error: 'Error al eliminar equipo' };
  }
}

// ============================================================
// TOGGLE EQUIPO PAGADO (#8)
// ============================================================
export async function toggleTeamPaid(teamId: string) {
  try {
    await requireAdmin();
    const team = await prisma.tournamentTeam.findUnique({
      where: { id: teamId },
      include: { category: true }
    });
    if (!team) return { success: false, error: 'Equipo no encontrado' };
    
    await prisma.tournamentTeam.update({
      where: { id: teamId },
      data: { isPaid: !team.isPaid }
    });
    revalidatePath(`/admin/torneos/${team.category.tournamentId}`);
    return { success: true, isPaid: !team.isPaid };
  } catch (error) {
    console.error(error);
    return { success: false, error: 'Error al cambiar estado de pago' };
  }
}

// ============================================================
// GENERADOR COMPLETO DE CUADRO ELIMINACIÓN DIRECTA
// ============================================================
export async function generateKnockoutBracket(categoryId: string) {
  try {
    await requireAdmin();
    const category = await prisma.tournamentCategory.findUnique({
      where: { id: categoryId },
      include: { teams: { include: { player1: true } }, matches: true }
    });

    if (!category) return { success: false, error: 'Categoría no encontrada.' };
    const teams = category.teams.filter((team) => team.player1.phone !== 'DUMMY_PLAZA');
    if (teams.length < 2) return { success: false, error: 'Se necesitan al menos 2 parejas confirmadas.' };
    const result = await prisma.$transaction(async (tx) => {
      await tx.tournamentMatch.deleteMany({ where: { categoryId, groupId: null } });
      return buildKnockout(tx, categoryId, shuffled(teams));
    });

    revalidateTournamentPaths();
    return { success: true, message: `Cuadro de ${result.bracketSize} generado con ${teams.length} parejas (${result.byes} pases libres).` };
  } catch (error) {
    console.error(error);
    return { success: false, error: 'Error generando llaves' };
  }
}

// ============================================================
// MESA DE CONTROL: ACTUALIZAR RESULTADO (FIX #1 — stats de zona)
// ============================================================
export async function updateMatchScore(matchId: string, scoreTeam1: string, scoreTeam2: string, winnerId: string) {
  try {
    await requireAdmin();
    await prisma.$transaction(async (tx) => {
      const match = await tx.tournamentMatch.findUnique({ where: { id: matchId } });
      if (!match || !match.team1Id || !match.team2Id) throw new Error('MATCH_NOT_READY');
      if (match.status === 'COMPLETED') throw new Error('MATCH_ALREADY_COMPLETED');

      let s1 = (scoreTeam1 || '').trim();
      let s2 = (scoreTeam2 || '').trim();
      if (s1 && !s2) s2 = mirrorScore(s1);
      if (s2 && !s1) s1 = mirrorScore(s2);

      let wId = (winnerId || '').trim();
      const evalScore = validateScore(s1, s2);
      if (!wId && evalScore.valid && evalScore.winner > 0) {
        wId = evalScore.winner === 1 ? match.team1Id : match.team2Id;
      }

      validateMatchScore(s1, s2, wId, match.team1Id, match.team2Id);

      await tx.tournamentMatch.update({
        where: { id: matchId },
        data: { scoreTeam1: s1, scoreTeam2: s2, winnerId: wId, status: 'COMPLETED' },
      });

      if (match.groupId) await recomputeGroupStandings(tx, match.groupId);
      if (match.nextMatchId) {
        const nextMatch = await tx.tournamentMatch.findUnique({ where: { id: match.nextMatchId } });
        if (nextMatch) {
          if (nextMatch.status !== 'SCHEDULED') throw new Error('DOWNSTREAM_ALREADY_STARTED');
          const slot = await getFeederSlot(tx, match.id, match.nextMatchId);
          if (nextMatch[slot] && nextMatch[slot] !== wId) throw new Error('DOWNSTREAM_SLOT_OCCUPIED');
          await tx.tournamentMatch.update({ where: { id: match.nextMatchId }, data: { [slot]: wId } });
        }
      }
    });

    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error(error);
    if (error instanceof Error) {
      if (error.message === 'INVALID_SCORE') return { success: false, error: 'El marcador debe tener sets espejados, por ejemplo 6-4 / 7-5 y 4-6 / 5-7' };
      if (error.message === 'INVALID_WINNER' || error.message === 'WINNER_SCORE_MISMATCH') return { success: false, error: 'El ganador no coincide con el marcador' };
      if (error.message === 'MATCH_ALREADY_COMPLETED') return { success: false, error: 'El partido ya está completado. Revertí el resultado antes de corregirlo.' };
      if (error.message === 'DOWNSTREAM_ALREADY_STARTED') return { success: false, error: 'La ronda siguiente ya comenzó y no puede modificarse automáticamente' };
      if (error.message === 'DOWNSTREAM_SLOT_OCCUPIED') return { success: false, error: 'El cruce siguiente fue modificado manualmente. Liberá esa plaza antes de guardar.' };
      if (error.message === 'MATCH_NOT_READY') return { success: false, error: 'El partido todavía no tiene las dos parejas definidas' };
    }
    return { success: false, error: 'Error al actualizar resultado' };
  }
}

// ============================================================
// RESETEAR RESULTADO DE PARTIDO (#12)
// ============================================================
export async function resetMatchResult(matchId: string) {
  try {
    await requireAdmin();
    await prisma.$transaction(async (tx) => {
      const match = await tx.tournamentMatch.findUnique({ where: { id: matchId } });
      if (!match) throw new Error('MATCH_NOT_FOUND');
      if (match.status !== 'COMPLETED') throw new Error('MATCH_NOT_COMPLETED');
      if (match.nextMatchId) {
        const nextMatch = await tx.tournamentMatch.findUnique({ where: { id: match.nextMatchId } });
        if (nextMatch && (nextMatch.status !== 'SCHEDULED' || nextMatch.winnerId)) throw new Error('DOWNSTREAM_ALREADY_STARTED');
        const slot = await getFeederSlot(tx, match.id, match.nextMatchId);
        await tx.tournamentMatch.update({ where: { id: match.nextMatchId }, data: { [slot]: null } });
      }
      await tx.tournamentMatch.update({
        where: { id: matchId },
        data: { scoreTeam1: null, scoreTeam2: null, winnerId: null, status: 'SCHEDULED' },
      });
      if (match.groupId) await recomputeGroupStandings(tx, match.groupId);
    });

    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error(error);
    if (error instanceof Error && error.message === 'DOWNSTREAM_ALREADY_STARTED') {
      return { success: false, error: 'No se puede revertir porque la ronda siguiente ya comenzó' };
    }
    return { success: false, error: 'Error al resetear resultado' };
  }
}

// ============================================================
// MARCAR PARTIDO COMO EN PROGRESO
// ============================================================
export async function setMatchInProgress(matchId: string) {
  try {
    await requireAdmin();
    const match = await prisma.tournamentMatch.findUnique({ where: { id: matchId } });
    if (!match?.team1Id || !match.team2Id || match.status !== 'SCHEDULED') {
      return { success: false, error: 'El partido no está listo para comenzar' };
    }
    await prisma.tournamentMatch.update({
      where: { id: match.id },
      data: { status: 'IN_PROGRESS' }
    });
    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false, error: 'Error al actualizar estado' };
  }
}

// ============================================================
// ASIGNAR CANCHA Y HORARIO A PARTIDO (#13)
// ============================================================
export async function updateMatchAssignment(matchId: string, data: { courtId?: string | null; startTime?: string | null }) {
  try {
    await requireAdmin();
    await prisma.$transaction(async (tx) => {
      const current = await tx.tournamentMatch.findUnique({ where: { id: matchId } });
      if (!current) throw new Error('MATCH_NOT_FOUND');
      const courtId = data.courtId === undefined ? current.courtId : data.courtId || null;
      const startTime = data.startTime === undefined ? current.startTime : data.startTime ? parseArgentinaDateTime(data.startTime) : null;
      if ((courtId && !startTime) || (!courtId && startTime)) throw new Error('INCOMPLETE_ASSIGNMENT');
      if (courtId && startTime) await assertCourtAvailable(tx, courtId, startTime, matchId, 45);
      await tx.tournamentMatch.update({ where: { id: matchId }, data: { courtId, startTime } });
    }, { isolationLevel: 'Serializable' });
    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error(error);
    const message = courtError(error);
    if (message) return { success: false, error: message };
    if (error instanceof Error && error.message === 'INCOMPLETE_ASSIGNMENT') {
      return { success: false, error: 'Seleccioná cancha y horario juntos' };
    }
    return { success: false, error: 'Error al asignar cancha/horario' };
  }
}

export async function autoScheduleKnockout(categoryId: string) {
  try {
    await requireAdmin();
    const category = await prisma.tournamentCategory.findUnique({
      where: { id: categoryId },
      include: { tournament: true, matches: { where: { groupId: null }, orderBy: [{ round: 'asc' }, { matchOrder: 'asc' }] } },
    });
    if (!category || !category.matches.length) return { success: false, error: 'Primero generá el cuadro eliminatorio' };
    if (category.matches.some((match) => match.status === 'IN_PROGRESS')) {
      return { success: false, error: 'No se puede reprogramar mientras haya partidos en juego' };
    }

    const courts = await prisma.court.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
    if (!courts.length) return { success: false, error: 'No hay canchas activas' };
    const tournamentEnd = new Date(category.tournament.endDate);
    tournamentEnd.setDate(tournamentEnd.getDate() + 1);

    let scheduledCount = 0;
    await prisma.$transaction(async (tx) => {
      await tx.tournamentMatch.updateMany({
        where: { categoryId, groupId: null, status: 'SCHEDULED' },
        data: { courtId: null, startTime: null },
      });
      const rounds = [...new Set(category.matches.map((match) => match.round))].sort((a, b) => a - b);
      let roundStart = new Date(category.tournament.startDate);
      roundStart.setHours(8, 0, 0, 0);

      for (const round of rounds) {
        const matches = category.matches.filter((match) => match.round === round && match.status !== 'COMPLETED');
        let latestStart = new Date(roundStart);
        for (const match of matches) {
          let candidate = new Date(roundStart);
          let assigned = false;
          for (let attempt = 0; attempt < 960 && candidate < tournamentEnd && !assigned; attempt++) {
            for (const court of courts) {
              try {
                await assertCourtAvailable(tx, court.id, candidate, match.id);
                await tx.tournamentMatch.update({
                  where: { id: match.id },
                  data: { courtId: court.id, startTime: candidate },
                });
                latestStart = candidate > latestStart ? new Date(candidate) : latestStart;
                scheduledCount++;
                assigned = true;
                break;
              } catch (error) {
                if (!courtError(error)) throw error;
              }
            }
            if (!assigned) candidate = new Date(candidate.getTime() + 30 * 60_000);
          }
          if (!assigned) throw new Error('NO_SCHEDULE_SOLUTION');
        }
        // A new round starts after match duration plus a full match of rest.
        roundStart = new Date(latestStart.getTime() + DEFAULT_MATCH_DURATION_MINUTES * 2 * 60_000);
      }
    }, { isolationLevel: 'Serializable', timeout: 30_000 });

    revalidateTournamentPaths();
    return { success: true, message: `${scheduledCount} partidos programados sin conflictos.` };
  } catch (error) {
    console.error(error);
    if (error instanceof Error && error.message === 'NO_SCHEDULE_SOLUTION') {
      return { success: false, error: 'No existe una combinación libre dentro de las fechas del torneo. Ampliá las fechas o liberá canchas.' };
    }
    return { success: false, error: 'No se pudo generar el cronograma automático' };
  }
}

// ============================================================
// GENERAR ZONAS Y PLAZAS CON HORARIOS
// ============================================================
export async function generateZonesAndSchedule(categoryId: string, config: {
  numZones: number;
  teamsPerZone: number;
  distributionMode?: ZoneDistributionMode;
  zonesConfig: {
    name: string;
    startTime: string; // ISO string
    intervalMinutes: number;
    courtId: string | null;
  }[];
}) {
  try {
    await requireAdmin();
    if (!Number.isInteger(config.numZones) || config.numZones < 1 || config.numZones > 16) throw new Error('INVALID_ZONE_CONFIG');
    if (!Number.isInteger(config.teamsPerZone) || config.teamsPerZone < 2 || config.teamsPerZone > 12) throw new Error('INVALID_ZONE_CONFIG');
    if (config.zonesConfig.length !== config.numZones) throw new Error('INVALID_ZONE_CONFIG');
    if (new Set(config.zonesConfig.map((zone) => zone.name.trim().toLocaleLowerCase())).size !== config.numZones) {
      throw new Error('DUPLICATE_ZONE_NAMES');
    }

    const category = await prisma.tournamentCategory.findUnique({
      where: { id: categoryId },
      include: { teams: { include: { player1: true }, orderBy: { createdAt: 'asc' } } },
    });
    if (!category) throw new Error('CATEGORY_NOT_FOUND');

    // 1. Obtener o crear Dummy User para Plazas
    let dummyUser = await prisma.user.findFirst({ where: { phone: 'DUMMY_PLAZA' } });
    if (!dummyUser) {
      dummyUser = await prisma.user.create({
        data: {
          name: 'Plaza Libre',
          phone: 'DUMMY_PLAZA',
          role: 'PLAYER'
        }
      });
    }
    const dId = dummyUser.id;

    const distributionMode: ZoneDistributionMode = config.distributionMode || 'BALANCED';
    const realTeams = category.teams.filter((team) => team.player1.phone !== 'DUMMY_PLAZA');
    if (distributionMode !== 'MANUAL' && realTeams.length > config.numZones * config.teamsPerZone) {
      throw new Error('NOT_ENOUGH_SLOTS');
    }

    await prisma.$transaction(async (tx) => {
      await tx.tournamentGroup.deleteMany({ where: { categoryId } });
      await tx.tournamentMatch.deleteMany({ where: { categoryId } });
      await tx.tournamentTeam.deleteMany({ where: { categoryId, player1Id: dId } });

      const zoneTeams = distributeTeamsToZones(realTeams, config.numZones, distributionMode, shuffled);

      for (let z = 0; z < config.numZones; z++) {
        const zoneConf = config.zonesConfig[z];
        if (!zoneConf.name.trim() || !zoneConf.courtId || zoneConf.intervalMinutes < 15) {
          throw new Error('INVALID_ZONE_CONFIG');
        }
        const zoneStart = parseArgentinaDateTime(zoneConf.startTime);
        if (Number.isNaN(zoneStart.getTime())) throw new Error('INVALID_START_TIME');
        const group = await tx.tournamentGroup.create({
          data: { categoryId, name: zoneConf.name.trim() }
        });

        const createdTeams: { id: string }[] = zoneTeams[z].map((team) => ({ id: team.id }));
        while (createdTeams.length < config.teamsPerZone) {
          const p = createdTeams.length + 1;
          const team = await tx.tournamentTeam.create({
            data: { categoryId, name: `Plaza libre ${zoneConf.name}-${p}`, player1Id: dId }
          });
          createdTeams.push(team);
        }
        await tx.tournamentGroupTeam.createMany({
          data: createdTeams.map((team) => ({ groupId: group.id, teamId: team.id })),
        });

        const t: ({ id: string } | null)[] = [...createdTeams];
        if (t.length % 2 !== 0) {
          t.push(null);
        }

        const matches: { t1: { id: string }; t2: { id: string }; round: number }[] = [];
        const n = t.length;
        for (let round = 0; round < n - 1; round++) {
          for (let i = 0; i < n / 2; i++) {
          const t1 = t[i];
          const t2 = t[n - 1 - i];
            if (t1 && t2) {
              matches.push({ t1, t2, round: round + 1 });
            }
          }
          t.splice(1, 0, t.pop()!);
        }

        let matchIndex = 0;
        for (const m of matches) {
          const matchStart = new Date(zoneStart);
          matchStart.setMinutes(matchStart.getMinutes() + matchIndex * zoneConf.intervalMinutes);
          await assertCourtAvailable(tx, zoneConf.courtId, matchStart, undefined, zoneConf.intervalMinutes);
          await tx.tournamentMatch.create({
            data: {
              categoryId,
              groupId: group.id,
              round: m.round,
              matchOrder: matchIndex + 1,
              team1Id: m.t1.id,
              team2Id: m.t2.id,
              roundName: `Zona - Fecha ${m.round}`,
              startTime: matchStart,
              courtId: zoneConf.courtId,
            }
          });
          matchIndex++;
        }
      }
    });

    revalidateTournamentPaths();
    return { success: true };
  } catch (error: unknown) {
    console.error('Error in generateZonesAndSchedule:', error);
    const message = courtError(error);
    if (message) return { success: false, error: message };
    if (error instanceof Error && error.message === 'NOT_ENOUGH_SLOTS') return { success: false, error: 'La capacidad de las zonas es menor que las parejas ya inscriptas' };
    if (error instanceof Error && error.message === 'DUPLICATE_ZONE_NAMES') return { success: false, error: 'Los nombres de las zonas no pueden repetirse' };
    if (error instanceof Error && error.message === 'INVALID_ZONE_CONFIG') return { success: false, error: 'Revisá cantidad de zonas, plazas, cancha e intervalo de minutos' };
    return { success: false, error: 'Error al generar zonas y fixture' };
  }
}

// ============================================================
// GENERADOR DE CUADRO INTELIGENTE DESDE ZONAS (FIX #5 — BYEs)
// ============================================================
export async function generateKnockoutFromZones(categoryId: string) {
  try {
    await requireAdmin();
    const category = await prisma.tournamentCategory.findUnique({
      where: { id: categoryId },
      include: {
        matches: {
          include: {
            team1: { include: { player1: true } },
            team2: { include: { player1: true } },
          },
        },
        groups: {
          orderBy: { name: 'asc' },
          include: {
            teams: { include: { team: { include: { player1: true } } } }
          }
        }
      }
    });

    if (!category) return { success: false, error: 'Categoría no encontrada.' };
    if (!category.groups.length) return { success: false, error: 'Primero tenés que generar las zonas.' };

    // Validar que no haya partidos de llaves ya en juego
    const knockoutMatches = category.matches.filter((m) => !m.groupId);
    if (knockoutMatches.some((m) => m.status === 'IN_PROGRESS')) {
      return { success: false, error: 'No se puede regenerar el cuadro mientras haya partidos eliminatorios en juego.' };
    }

    // Requerir únicamente los partidos reales de zona (ignorar plazas libres no ocupadas o cancelados)
    const realGroupMatches = category.matches.filter(
      (match) =>
        match.groupId &&
        match.status !== 'CANCELLED' &&
        match.team1?.player1?.phone !== 'DUMMY_PLAZA' &&
        match.team2?.player1?.phone !== 'DUMMY_PLAZA'
    );
    if (!realGroupMatches.length || realGroupMatches.some((match) => match.status !== 'COMPLETED')) {
      return { success: false, error: 'Todos los partidos de zona deben estar completados.' };
    }

    // Verificar si hay empates de puntos no resueltos en las zonas
    for (const group of category.groups) {
      const realPlacements = group.teams.filter(
        (placement) => placement.team.player1.phone !== 'DUMMY_PLAZA'
      );
      if (realPlacements.length >= 2) {
        const hasManualRanks = realPlacements.filter(p => p.rank != null).length >= 2;
        if (!hasManualRanks) {
          const sorted = [...realPlacements].sort(compareStandings);
          const p1 = sorted[0]?.points ?? 0;
          const p2 = sorted[1]?.points ?? 0;
          const p3 = sorted[2]?.points ?? -1;

          if (sorted.length >= 3 && p1 === p2 && p2 === p3) {
            return {
              success: false,
              error: `La ${group.name} tiene un triple empate de puntos (${p1} pts). Definí los clasificados en la Mesa de Control antes de armar el cuadro.`
            };
          }
          if (sorted.length >= 3 && p2 === p3 && p1 > p2) {
            return {
              success: false,
              error: `La ${group.name} tiene un empate en el 2° puesto (${p2} pts). Definí el 2° clasificado en la Mesa de Control antes de armar el cuadro.`
            };
          }
        }
      }
    }

    const rankedGroups = category.groups.map((group) => ({
      groupId: group.id,
      placements: group.teams
        .filter((placement) => placement.team.player1.phone !== 'DUMMY_PLAZA')
        .sort(compareStandings),
    }));
    if (rankedGroups.some((g) => g.placements.length < 2)) {
      return { success: false, error: 'Cada zona necesita al menos dos parejas confirmadas.' };
    }

    const firsts = rankedGroups.map((g) => ({ id: g.placements[0].team.id, groupId: g.groupId }));
    const seconds = rankedGroups.map((g) => ({ id: g.placements[1].team.id, groupId: g.groupId }));
    const seededSlots = createSeededKnockoutSlots(firsts, seconds);
    const qualifiedTeams = [...firsts, ...seconds];

    const result = await prisma.$transaction(async (tx) => {
      await tx.tournamentMatch.deleteMany({ where: { categoryId, groupId: null } });
      return buildKnockout(tx, categoryId, qualifiedTeams, seededSlots);
    });

    revalidateTournamentPaths();
    return { success: true, message: `Cuadro de ${result.bracketSize} generado desde las posiciones de zona.` };
  } catch (error) {
    console.error('generateKnockoutFromZones error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Error generando llaves desde zonas' };
  }
}

// ============================================================
// ASIGNACIÓN MANUAL DE EQUIPO EN EL CUADRO
// ============================================================
export async function updateMatchTeam(matchId: string, slot: 'team1Id' | 'team2Id', teamId: string | null) {
  try {
    await requireAdmin();
    await prisma.$transaction(async (tx) => {
      const match = await tx.tournamentMatch.findUnique({ where: { id: matchId } });
      if (!match || match.status !== 'SCHEDULED' || match.winnerId) throw new Error('MATCH_LOCKED');
      if (teamId) {
        const otherSideId = slot === 'team1Id' ? match.team2Id : match.team1Id;
        if (otherSideId && otherSideId === teamId) throw new Error('SAME_TEAM_CONFLICT');
        const team = await tx.tournamentTeam.findFirst({
          where: { id: teamId, categoryId: match.categoryId, player1: { phone: { not: 'DUMMY_PLAZA' } } },
        });
        if (!team) throw new Error('INVALID_TEAM');
      }
      await tx.tournamentMatch.update({ where: { id: matchId }, data: { [slot]: teamId } });
    });
    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error(error);
    if (error instanceof Error && error.message === 'MATCH_LOCKED') return { success: false, error: 'El partido ya está bloqueado por su estado o resultado' };
    if (error instanceof Error && error.message === 'SAME_TEAM_CONFLICT') return { success: false, error: 'Una pareja no puede enfrentarse contra sí misma' };
    return { success: false, error: 'Error al cambiar equipo' };
  }
}

// ============================================================
// PUBLICAR / OCULTAR ZONAS EN LA APP
// ============================================================
export async function togglePublishZones(categoryId: string, isPublished: boolean) {
  try {
    await requireAdmin();
    await prisma.tournamentCategory.update({
      where: { id: categoryId },
      data: { isZonesPublished: isPublished }
    });
    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error('togglePublishZones error:', error);
    return { success: false, error: 'Error al cambiar estado de publicación de zonas.' };
  }
}

// ============================================================
// RENOMBRAR ZONA
// ============================================================
export async function renameTournamentGroup(groupId: string, name: string) {
  try {
    await requireAdmin();
    const cleanName = name.trim();
    if (!cleanName) return { success: false, error: 'El nombre no puede estar vacío.' };

    await prisma.tournamentGroup.update({
      where: { id: groupId },
      data: { name: cleanName }
    });
    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error('renameTournamentGroup error:', error);
    return { success: false, error: 'Error al renombrar la zona.' };
  }
}

// ============================================================
// MOVER PAREJA DE ZONA
// ============================================================
export async function moveTeamToGroup(categoryId: string, placementId: string, targetGroupId: string) {
  try {
    await requireAdmin();
    await prisma.$transaction(async (tx) => {
      const placement = await tx.tournamentGroupTeam.findUnique({
        where: { id: placementId },
        include: { group: true }
      });
      if (!placement) throw new Error('PLACEMENT_NOT_FOUND');
      if (placement.groupId === targetGroupId) return;

      const fromGroupId = placement.groupId;

      // Proteger partidos ya jugados o en juego en las zonas afectadas
      const playedMatches = await tx.tournamentMatch.count({
        where: {
          groupId: { in: [fromGroupId, targetGroupId] },
          status: { in: ['IN_PROGRESS', 'COMPLETED'] },
        },
      });
      if (playedMatches > 0) throw new Error('GROUP_HAS_PLAYED_MATCHES');

      // Verificar si ya existía algún registro en targetGroupId para este teamId
      const targetPlacements = await tx.tournamentGroupTeam.findMany({
        where: { groupId: targetGroupId, teamId: placement.teamId }
      });
      if (targetPlacements.length > 0) {
        await tx.tournamentGroupTeam.delete({ where: { id: placementId } });
      } else {
        await tx.tournamentGroupTeam.update({
          where: { id: placementId },
          data: { groupId: targetGroupId }
        });
      }

      // Regenerar partidos para los dos grupos afectados preservando horarios/canchas
      for (const gId of [fromGroupId, targetGroupId]) {
        const groupPlacements = await tx.tournamentGroupTeam.findMany({
          where: { groupId: gId },
          include: { team: true }
        });
        const existingMatches = await tx.tournamentMatch.findMany({
          where: { groupId: gId },
          orderBy: { matchOrder: 'asc' },
        });

        // Eliminar partidos antiguos del grupo
        await tx.tournamentMatch.deleteMany({
          where: { groupId: gId }
        });

        const teams = groupPlacements.map(gp => gp.team);
        const t: ({ id: string } | null)[] = [...teams];
        if (t.length % 2 !== 0) t.push(null);

        const matches: { t1: { id: string }; t2: { id: string }; round: number }[] = [];
        const n = t.length;
        for (let round = 0; round < n - 1; round++) {
          for (let i = 0; i < n / 2; i++) {
            const t1 = t[i];
            const t2 = t[n - 1 - i];
            if (t1 && t2) {
              matches.push({ t1, t2, round: round + 1 });
            }
          }
          t.splice(1, 0, t.pop()!);
        }

        let matchIndex = 0;
        for (const m of matches) {
          const prevMatch = existingMatches[matchIndex];
          await tx.tournamentMatch.create({
            data: {
              categoryId,
              groupId: gId,
              round: m.round,
              matchOrder: matchIndex + 1,
              team1Id: m.t1.id,
              team2Id: m.t2.id,
              roundName: `Zona - Fecha ${m.round}`,
              startTime: prevMatch?.startTime || null,
              courtId: prevMatch?.courtId || null,
              status: 'SCHEDULED'
            }
          });
          matchIndex++;
        }
      }
    });

    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error('moveTeamToGroup error:', error);
    if (error instanceof Error && error.message === 'GROUP_HAS_PLAYED_MATCHES') {
      return { success: false, error: 'No se pueden mover parejas entre zonas que ya tienen partidos en juego o finalizados.' };
    }
    return { success: false, error: 'Error al mover la pareja de zona.' };
  }
}

// ============================================================
// ACTUALIZAR HORARIO Y CANCHA DE PARTIDO
// ============================================================
export async function updateMatchTimeAndCourt(matchId: string, startTime: string | null, courtId: string | null) {
  try {
    await requireAdmin();
    await prisma.$transaction(async (tx) => {
      const match = await tx.tournamentMatch.findUnique({ where: { id: matchId } });
      if (!match) throw new Error('MATCH_NOT_FOUND');

      let parsedDate: Date | null = null;
      if (startTime && startTime.trim() !== '') {
        parsedDate = parseArgentinaDateTime(startTime);
        if (Number.isNaN(parsedDate.getTime())) throw new Error('INVALID_START_TIME');
        if (courtId) {
          await assertCourtAvailable(tx, courtId, parsedDate, matchId, 45);
        }
      }

      await tx.tournamentMatch.update({
        where: { id: matchId },
        data: {
          startTime: parsedDate,
          courtId: courtId || null
        }
      });
    });

    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error('updateMatchTimeAndCourt error:', error);
    const message = courtError(error);
    if (message) return { success: false, error: message };
    return { success: false, error: 'Error al actualizar el horario del partido.' };
  }
}

// ============================================================
// REORDENAR PAREJAS DENTRO DE LA MISMA ZONA
// ============================================================
export async function reorderTeamsInGroup(categoryId: string, groupId: string, orderedPlacementIds: string[]) {
  try {
    await requireAdmin();
    await prisma.$transaction(async (tx) => {
      const playedMatches = await tx.tournamentMatch.count({
        where: { groupId, status: { in: ['IN_PROGRESS', 'COMPLETED'] } },
      });
      if (playedMatches > 0) throw new Error('GROUP_HAS_PLAYED_MATCHES');

      // 1. Obtener los placements actuales
      const currentPlacements = await tx.tournamentGroupTeam.findMany({
        where: { groupId },
        include: { team: true }
      });

      const placementMap = new Map(currentPlacements.map(p => [p.id, p]));
      const orderedTeams: typeof currentPlacements[0]['team'][] = [];

      for (const id of orderedPlacementIds) {
        const p = placementMap.get(id);
        if (p) orderedTeams.push(p.team);
      }

      // Si no coinciden todos los equipos, no continuar
      if (orderedTeams.length !== currentPlacements.length) {
        throw new Error('MISMATCH_TEAMS');
      }

      // Recrear placements en el nuevo orden para que se guarden en esa secuencia
      await tx.tournamentGroupTeam.deleteMany({ where: { groupId } });
      for (const t of orderedTeams) {
        await tx.tournamentGroupTeam.create({
          data: {
            groupId,
            teamId: t.id
          }
        });
      }

      // Preservar horarios y canchas existentes de los partidos si los hubiera
      const existingMatches = await tx.tournamentMatch.findMany({
        where: { groupId },
        orderBy: { matchOrder: 'asc' }
      });

      // Eliminar partidos viejos del grupo
      await tx.tournamentMatch.deleteMany({ where: { groupId } });

      const tArr: ({ id: string } | null)[] = [...orderedTeams];
      if (tArr.length % 2 !== 0) tArr.push(null);

      const matches: { t1: { id: string }; t2: { id: string }; round: number }[] = [];
      const n = tArr.length;
      for (let round = 0; round < n - 1; round++) {
        for (let i = 0; i < n / 2; i++) {
          const t1 = tArr[i];
          const t2 = tArr[n - 1 - i];
          if (t1 && t2) {
            matches.push({ t1, t2, round: round + 1 });
          }
        }
        tArr.splice(1, 0, tArr.pop()!);
      }

      let matchIndex = 0;
      for (const m of matches) {
        const prevMatch = existingMatches[matchIndex];
        await tx.tournamentMatch.create({
          data: {
            categoryId,
            groupId,
            round: m.round,
            matchOrder: matchIndex + 1,
            team1Id: m.t1.id,
            team2Id: m.t2.id,
            roundName: `Zona - Fecha ${m.round}`,
            startTime: prevMatch?.startTime || null,
            courtId: prevMatch?.courtId || null,
            status: 'SCHEDULED'
          }
        });
        matchIndex++;
      }
    });

    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error('reorderTeamsInGroup error:', error);
    if (error instanceof Error && error.message === 'GROUP_HAS_PLAYED_MATCHES') {
      return { success: false, error: 'No se puede reordenar una zona que ya tiene partidos en juego o finalizados.' };
    }
    return { success: false, error: 'Error al reordenar las parejas en la zona.' };
  }
}

// ============================================================
// SINCRONIZAR / ACTUALIZAR ZONAS CON PAREJAS INSCRIPTAS
// ============================================================
export async function syncCategoryZonesWithTeams(categoryId: string, options?: { shuffle?: boolean }) {
  try {
    await requireAdmin();
    await prisma.$transaction(async (tx) => {
      const category = await tx.tournamentCategory.findUnique({
        where: { id: categoryId },
        include: {
          teams: { include: { player1: true } },
          groups: {
            include: {
              teams: { include: { team: { include: { player1: true } } } }
            }
          }
        }
      });

      if (!category || category.groups.length === 0) return;

      // 1. Equipos reales actualmente registrados
      const realRegisteredTeams = category.teams.filter(t => t.player1.phone !== 'DUMMY_PLAZA');
      const registeredTeamIds = new Set(realRegisteredTeams.map(t => t.id));

      // 2. Limpiar en zonas parejas que hayan sido eliminadas
      for (const group of category.groups) {
        for (const placement of group.teams) {
          if (placement.team.player1.phone !== 'DUMMY_PLAZA' && !registeredTeamIds.has(placement.teamId)) {
            await tx.tournamentGroupTeam.delete({ where: { id: placement.id } });
            await tx.tournamentMatch.deleteMany({
              where: {
                groupId: group.id,
                OR: [{ team1Id: placement.teamId }, { team2Id: placement.teamId }]
              }
            });
          }
        }
      }

      // 2b. Garantizar unicidad: Si alguna pareja quedó en más de un grupo, mantener solo la primera aparición
      const seenGroupTeams = new Set<string>();
      for (const group of category.groups) {
        for (const placement of group.teams) {
          if (placement.team.player1.phone !== 'DUMMY_PLAZA') {
            if (seenGroupTeams.has(placement.teamId)) {
              await tx.tournamentGroupTeam.delete({ where: { id: placement.id } });
              await tx.tournamentMatch.deleteMany({
                where: {
                  groupId: group.id,
                  OR: [{ team1Id: placement.teamId }, { team2Id: placement.teamId }]
                }
              });
            } else {
              seenGroupTeams.add(placement.teamId);
            }
          }
        }
      }

      // 3. Encontrar parejas reales que no están asignadas a ninguna zona
      const assignedTeamIds = new Set<string>();
      const currentPlacements = await tx.tournamentGroupTeam.findMany({
        where: { group: { categoryId } },
        include: { team: { include: { player1: true } } }
      });
      currentPlacements.forEach(p => {
        if (p.team.player1.phone !== 'DUMMY_PLAZA') assignedTeamIds.add(p.teamId);
      });

      const rawUnassigned = realRegisteredTeams.filter(t => !assignedTeamIds.has(t.id));
      const unassignedRealTeams = options?.shuffle ? shuffled(rawUnassigned) : rawUnassigned;

      // 4. Asignar parejas pendientes (repartiendo parejo entre las zonas con plazas libres)
      const allGroups = await tx.tournamentGroup.findMany({
        where: { categoryId },
        orderBy: { name: 'asc' },
        select: { id: true },
      });
      let rrCursor = 0;

      for (const team of unassignedRealTeams) {
        // Buscar una "Plaza Libre" disponible priorizando el reparto balanceado entre zonas
        let freeSlot = null;
        if (allGroups.length > 0) {
          for (let attempt = 0; attempt < allGroups.length; attempt++) {
            const candidateGroupId = allGroups[(rrCursor + attempt) % allGroups.length].id;
            const slot = await tx.tournamentGroupTeam.findFirst({
              where: {
                groupId: candidateGroupId,
                team: { player1: { phone: 'DUMMY_PLAZA' } }
              },
              include: { team: true }
            });
            if (slot) {
              freeSlot = slot;
              rrCursor = (rrCursor + attempt + 1) % allGroups.length;
              break;
            }
          }
        }

        if (freeSlot) {
          const dummyTeamId = freeSlot.teamId;
          await tx.tournamentGroupTeam.update({
            where: { id: freeSlot.id },
            data: { teamId: team.id }
          });
          await tx.tournamentMatch.updateMany({
            where: { groupId: freeSlot.groupId, team1Id: dummyTeamId },
            data: { team1Id: team.id }
          });
          await tx.tournamentMatch.updateMany({
            where: { groupId: freeSlot.groupId, team2Id: dummyTeamId },
            data: { team2Id: team.id }
          });
          await tx.tournamentTeam.delete({ where: { id: dummyTeamId } }).catch(() => {});
        } else {
          // Agregar al grupo con menos participantes
          const groups = await tx.tournamentGroup.findMany({
            where: { categoryId },
            include: { teams: true }
          });
          if (groups.length > 0) {
            groups.sort((a, b) => a.teams.length - b.teams.length);
            const targetGroup = groups[0];
            await tx.tournamentGroupTeam.create({
              data: {
                groupId: targetGroup.id,
                teamId: team.id
              }
            });

            // Reconstruir partidos de ese grupo
            const updatedPlacements = await tx.tournamentGroupTeam.findMany({
              where: { groupId: targetGroup.id },
              include: { team: true }
            });
            const existingMatches = await tx.tournamentMatch.findMany({
              where: { groupId: targetGroup.id },
              orderBy: { matchOrder: 'asc' }
            });
            await tx.tournamentMatch.deleteMany({ where: { groupId: targetGroup.id } });

            const teams = updatedPlacements.map(gp => gp.team);
            const tArr: ({ id: string } | null)[] = [...teams];
            if (tArr.length % 2 !== 0) tArr.push(null);
            const n = tArr.length;
            const matches: { t1: { id: string }; t2: { id: string }; round: number }[] = [];
            for (let round = 0; round < n - 1; round++) {
              for (let i = 0; i < n / 2; i++) {
                const t1 = tArr[i];
                const t2 = tArr[n - 1 - i];
                if (t1 && t2) matches.push({ t1, t2, round: round + 1 });
              }
              tArr.splice(1, 0, tArr.pop()!);
            }
            let matchIndex = 0;
            for (const m of matches) {
              const prev = existingMatches[matchIndex];
              await tx.tournamentMatch.create({
                data: {
                  categoryId,
                  groupId: targetGroup.id,
                  round: m.round,
                  matchOrder: matchIndex + 1,
                  team1Id: m.t1.id,
                  team2Id: m.t2.id,
                  roundName: `Zona - Fecha ${m.round}`,
                  startTime: prev?.startTime || null,
                  courtId: prev?.courtId || null,
                  status: 'SCHEDULED'
                }
              });
              matchIndex++;
            }
          }
        }
      }
    });

    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error('syncCategoryZonesWithTeams error:', error);
    return { success: false, error: 'Error al sincronizar zonas con parejas inscriptas' };
  }
}

// ============================================================
// ASIGNAR PAREJA DIRECTAMENTE A UNA ZONA ESPECÍFICA
// ============================================================
export async function addTeamToSpecificGroup(categoryId: string, groupId: string, teamId: string) {
  try {
    await requireAdmin();
    await prisma.$transaction(async (tx) => {
      // 1. Grupos anteriores donde estaba asignado este equipo en la categoría
      const previousPlacements = await tx.tournamentGroupTeam.findMany({
        where: { group: { categoryId }, teamId }
      });
      const previousGroupIds = previousPlacements
        .map(p => p.groupId)
        .filter(gId => gId !== groupId);

      // Si ya está asignado ÚNICAMENTE a este grupo, no hacer nada
      if (previousPlacements.some(p => p.groupId === groupId) && previousGroupIds.length === 0) {
        return;
      }

      // Proteger zonas con partidos ya jugados o en curso
      const allAffectedGroupIds = Array.from(new Set([...previousGroupIds, groupId]));
      const playedMatches = await tx.tournamentMatch.count({
        where: {
          groupId: { in: allAffectedGroupIds },
          status: { in: ['IN_PROGRESS', 'COMPLETED'] },
        },
      });
      if (playedMatches > 0) throw new Error('GROUP_HAS_PLAYED_MATCHES');

      // Eliminar el equipo de todos los grupos viejos
      if (previousGroupIds.length > 0) {
        await tx.tournamentGroupTeam.deleteMany({
          where: { groupId: { in: previousGroupIds }, teamId }
        });
        await tx.tournamentMatch.deleteMany({
          where: {
            groupId: { in: previousGroupIds },
            OR: [{ team1Id: teamId }, { team2Id: teamId }]
          }
        });
      }

      // Asegurar que existe el placement en el nuevo grupo:
      // si hay una plaza libre (DUMMY_PLAZA), la reemplazamos preservando los horarios/canchas del fixture
      let replacedDummyInTarget = false;
      const existingInTarget = await tx.tournamentGroupTeam.findFirst({
        where: { groupId, teamId }
      });
      if (!existingInTarget) {
        const dummySlot = await tx.tournamentGroupTeam.findFirst({
          where: {
            groupId,
            team: { player1: { phone: 'DUMMY_PLAZA' } }
          },
          include: { team: true }
        });
        if (dummySlot) {
          const oldDummyTeamId = dummySlot.teamId;
          await tx.tournamentGroupTeam.update({
            where: { id: dummySlot.id },
            data: { teamId }
          });
          await tx.tournamentMatch.updateMany({
            where: { groupId, team1Id: oldDummyTeamId },
            data: { team1Id: teamId }
          });
          await tx.tournamentMatch.updateMany({
            where: { groupId, team2Id: oldDummyTeamId },
            data: { team2Id: teamId }
          });
          await tx.tournamentTeam.delete({ where: { id: oldDummyTeamId } }).catch(() => {});
          replacedDummyInTarget = true;
        } else {
          await tx.tournamentGroupTeam.create({
            data: { groupId, teamId }
          });
        }
      }

      // Reconstruir partidos para los grupos que cambiaron de cantidad de participantes
      const groupsToRebuild = replacedDummyInTarget ? previousGroupIds : allAffectedGroupIds;
      for (const gId of groupsToRebuild) {
        const placements = await tx.tournamentGroupTeam.findMany({
          where: { groupId: gId },
          include: { team: true }
        });
        const existingMatches = await tx.tournamentMatch.findMany({
          where: { groupId: gId },
          orderBy: { matchOrder: 'asc' }
        });
        await tx.tournamentMatch.deleteMany({ where: { groupId: gId } });

        const teams = placements.map(gp => gp.team);
        const tArr: ({ id: string } | null)[] = [...teams];
        if (tArr.length % 2 !== 0) tArr.push(null);
        const n = tArr.length;
        const matches: { t1: { id: string }; t2: { id: string }; round: number }[] = [];
        for (let round = 0; round < n - 1; round++) {
          for (let i = 0; i < n / 2; i++) {
            const t1 = tArr[i];
            const t2 = tArr[n - 1 - i];
            if (t1 && t2) matches.push({ t1, t2, round: round + 1 });
          }
          tArr.splice(1, 0, tArr.pop()!);
        }

        let matchIndex = 0;
        for (const m of matches) {
          const prev = existingMatches[matchIndex];
          await tx.tournamentMatch.create({
            data: {
              categoryId,
              groupId: gId,
              round: m.round,
              matchOrder: matchIndex + 1,
              team1Id: m.t1.id,
              team2Id: m.t2.id,
              roundName: `Zona - Fecha ${m.round}`,
              startTime: prev?.startTime || null,
              courtId: prev?.courtId || null,
              status: 'SCHEDULED'
            }
          });
          matchIndex++;
        }
      }
    });

    revalidateTournamentPaths();
    return { success: true };
  } catch (error) {
    console.error('addTeamToSpecificGroup error:', error);
    if (error instanceof Error && error.message === 'GROUP_HAS_PLAYED_MATCHES') {
      return { success: false, error: 'No se puede modificar una zona que ya tiene partidos en juego o finalizados.' };
    }
    return { success: false, error: 'Error al asignar la pareja a la zona' };
  }
}

// ============================================================
// AGREGAR PAREJA DIRECTA A UNA ZONA (CREACIÓN + ASIGNACIÓN)
// ============================================================
export async function createDirectTeamInGroup(params: {
  categoryId: string;
  groupId: string;
  teamName?: string;
  player1UserId?: string;
  player1Name: string;
  player1Phone: string;
  player1Category: string;
  player2UserId?: string;
  player2Name: string;
  player2Phone: string;
  player2Category: string;
}) {
  try {
    await requireAdmin();
    const {
      categoryId,
      groupId,
      teamName,
      player1UserId,
      player1Name,
      player1Phone,
      player1Category,
      player2UserId,
      player2Name,
      player2Phone,
      player2Category,
    } = params;

    const p1Name = player1Name?.trim();
    const p1Phone = player1Phone ? normalizePhoneForWhatsApp(player1Phone) : '';
    const p1Cat = player1Category?.trim();

    const p2Name = player2Name?.trim();
    const p2Phone = player2Phone ? normalizePhoneForWhatsApp(player2Phone) : '';
    const p2Cat = player2Category?.trim();

    if (!p1Name || (!p1Phone && !player1UserId) || !p1Cat) {
      return { success: false, error: 'Datos incompletos para el Jugador 1' };
    }
    if (!p2Name || (!p2Phone && !player2UserId) || !p2Cat) {
      return { success: false, error: 'Datos incompletos para el Jugador 2' };
    }
    if ((player1UserId && player2UserId && player1UserId === player2UserId) || (p1Phone && p2Phone && p1Phone === p2Phone)) {
      return { success: false, error: 'Los dos jugadores deben ser personas diferentes' };
    }

    // Buscar categoría para validar reglas
    const category = await prisma.tournamentCategory.findUnique({
      where: { id: categoryId },
      include: { tournament: true }
    });
    if (!category) return { success: false, error: 'Categoría no encontrada' };

    // Validar categorías de la pareja según reglas de torneo
    const validation = validatePairCategory(
      category.categoryType || 'CATEGORIA_UNICA',
      category.baseCategory || category.name,
      category.targetSum,
      p1Cat,
      p2Cat
    );
    if (!validation.valid) {
      return { success: false, error: validation.error || 'La pareja no cumple los requisitos de categoría' };
    }

    const defaultPasswordHash = await bcrypt.hash(AUTO_DEFAULT_PASSWORD, 10);

    // Buscar o crear Jugador 1 con clave automática 0123456789
    let u1 = player1UserId
      ? await prisma.user.findUnique({ where: { id: player1UserId } })
      : null;
    if (!u1 && p1Phone) {
      u1 = await prisma.user.findFirst({
        where: { OR: [{ phone: p1Phone }, { phone: player1Phone.trim() }] }
      });
    }
    if (!u1) {
      u1 = await prisma.user.create({
        data: {
          name: p1Name,
          phone: p1Phone || null,
          category: p1Cat,
          password: defaultPasswordHash,
          role: 'PLAYER',
        }
      });
    } else if (!u1.category) {
      await prisma.user.update({ where: { id: u1.id }, data: { category: p1Cat } });
    }

    // Buscar o crear Jugador 2 con clave automática 0123456789
    let u2 = player2UserId
      ? await prisma.user.findUnique({ where: { id: player2UserId } })
      : null;
    if (!u2 && p2Phone) {
      u2 = await prisma.user.findFirst({
        where: { OR: [{ phone: p2Phone }, { phone: player2Phone.trim() }] }
      });
    }
    if (!u2) {
      u2 = await prisma.user.create({
        data: {
          name: p2Name,
          phone: p2Phone || null,
          category: p2Cat,
          password: defaultPasswordHash,
          role: 'PLAYER',
        }
      });
    } else if (!u2.category) {
      await prisma.user.update({ where: { id: u2.id }, data: { category: p2Cat } });
    }

    if (u1.id === u2.id) {
      return { success: false, error: 'Los dos jugadores deben ser personas diferentes' };
    }

    // Verificar que ninguno de los dos jugadores esté ya inscripto en otra pareja de esta categoría
    const checkPhones = [p1Phone, p2Phone].filter(Boolean);
    const existingPlayerTeam = await prisma.tournamentTeam.findFirst({
      where: {
        categoryId,
        NOT: { player1: { phone: 'DUMMY_PLAZA' } },
        OR: [
          { player1Id: u1.id },
          { player2Id: u1.id },
          { player1Id: u2.id },
          { player2Id: u2.id },
          ...(checkPhones.length > 0 ? [{ phone1: { in: checkPhones } }, { phone2: { in: checkPhones } }] : []),
        ]
      }
    });
    if (existingPlayerTeam) {
      return { success: false, error: 'Uno o ambos jugadores ya están inscriptos en otra pareja de esta categoría.' };
    }

    const computedTeamName = teamName?.trim() || `${p1Name} / ${p2Name}`;

    // Buscar si hay una plaza libre (dummy) en el grupo para reemplazarla
    const dummySlot = await prisma.tournamentGroupTeam.findFirst({
      where: {
        groupId,
        team: { player1: { phone: 'DUMMY_PLAZA' } }
      },
      include: { team: true }
    });

    let newTeamId = '';

    if (dummySlot) {
      const oldDummyTeamId = dummySlot.teamId;
      newTeamId = await prisma.$transaction(async (tx) => {
        const createdTeam = await tx.tournamentTeam.create({
          data: {
            categoryId,
            name: computedTeamName,
            player1Id: u1.id,
            player2Id: u2.id,
            phone1: p1Phone,
            phone2: p2Phone,
            isPaid: true,
            preferredGroupId: groupId,
          }
        });

        await tx.tournamentGroupTeam.update({
          where: { id: dummySlot.id },
          data: { teamId: createdTeam.id }
        });

        // Actualizar los partidos ya programados para este dummy
        await tx.tournamentMatch.updateMany({
          where: { groupId, team1Id: oldDummyTeamId },
          data: { team1Id: createdTeam.id }
        });
        await tx.tournamentMatch.updateMany({
          where: { groupId, team2Id: oldDummyTeamId },
          data: { team2Id: createdTeam.id }
        });

        // Eliminar el dummy anterior
        await tx.tournamentTeam.delete({ where: { id: oldDummyTeamId } }).catch(() => {});
        return createdTeam.id;
      });
    } else {
      const playedMatches = await prisma.tournamentMatch.count({
        where: { groupId, status: { in: ['IN_PROGRESS', 'COMPLETED'] } },
      });
      if (playedMatches > 0) {
        return { success: false, error: 'No se pueden agregar nuevas parejas a una zona que ya tiene partidos en juego o finalizados.' };
      }

      const created = await prisma.tournamentTeam.create({
        data: {
          categoryId,
          name: computedTeamName,
          player1Id: u1.id,
          player2Id: u2.id,
          phone1: p1Phone,
          phone2: p2Phone,
          isPaid: true,
          preferredGroupId: groupId,
        }
      });
      newTeamId = created.id;

      // Asignar al grupo y recalcular
      const assignRes = await addTeamToSpecificGroup(categoryId, groupId, newTeamId);
      if (!assignRes.success) {
        await prisma.tournamentTeam.delete({ where: { id: newTeamId } }).catch(() => {});
        return { success: false, error: assignRes.error || 'Error al asignar la pareja a la zona' };
      }
    }

    revalidateTournamentPaths();
    revalidatePath(`/admin/torneos/${category.tournamentId}`);
    return { success: true, teamId: newTeamId };
  } catch (error) {
    console.error('createDirectTeamInGroup error:', error);
    return { success: false, error: 'Error al registrar la pareja en la zona' };
  }
}

// ============================================================
// DEFINICIÓN / DESEMPATE MANUAL DE CLASIFICADOS DE ZONA
// ============================================================
export async function saveGroupQualifiers(groupId: string, rankedTeamIds: string[]) {
  try {
    await requireAdmin();
    if (!groupId || !Array.isArray(rankedTeamIds) || rankedTeamIds.length < 2) {
      return { success: false, error: 'Debés seleccionar al menos el 1° y 2° clasificado.' };
    }
    if (new Set(rankedTeamIds).size !== rankedTeamIds.length) {
      return { success: false, error: 'No podés seleccionar la misma pareja en dos posiciones.' };
    }

    const placements = await prisma.tournamentGroupTeam.findMany({
      where: { groupId }
    });

    if (!placements.length) {
      return { success: false, error: 'Zona no encontrada.' };
    }

    await prisma.$transaction(async (tx) => {
      // Actualizar el ranking manual de cada equipo elegido (1°, 2°, ...)
      for (let i = 0; i < rankedTeamIds.length; i++) {
        const teamId = rankedTeamIds[i];
        await tx.tournamentGroupTeam.updateMany({
          where: { groupId, teamId },
          data: { rank: i + 1 }
        });
      }

      // A los equipos no elegidos en los primeros puestos, asignarles las posiciones siguientes
      const unranked = placements.filter(p => !rankedTeamIds.includes(p.teamId));
      for (let j = 0; j < unranked.length; j++) {
        await tx.tournamentGroupTeam.updateMany({
          where: { groupId, teamId: unranked[j].teamId },
          data: { rank: rankedTeamIds.length + j + 1 }
        });
      }
    });

    revalidateTournamentPaths();
    return { success: true, message: 'Clasificados de la zona guardados con éxito.' };
  } catch (error) {
    console.error('saveGroupQualifiers error:', error);
    return { success: false, error: 'Error al guardar los clasificados de la zona.' };
  }
}

export async function resetGroupQualifiers(groupId: string) {
  try {
    await requireAdmin();
    await prisma.tournamentGroupTeam.updateMany({
      where: { groupId },
      data: { rank: null }
    });

    revalidateTournamentPaths();
    return { success: true, message: 'Criterio de desempate automático restablecido.' };
  } catch (error) {
    console.error('resetGroupQualifiers error:', error);
    return { success: false, error: 'Error al restablecer orden de la zona.' };
  }
}

