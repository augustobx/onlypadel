'use server';

import { prisma } from '@/lib/prisma';
import { tournamentSchema } from '@/lib/schemas';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin-auth';
import {
  EMPTY_TOURNAMENT_META,
  parseTournamentMeta,
  sanitizeTournamentMeta,
  tournamentMetaKey,
  type TournamentMeta,
  type TournamentRegistrationMode,
} from '@/lib/tournaments/meta';

async function loadTournamentMetaMap(ids: string[]): Promise<Record<string, TournamentMeta>> {
  if (ids.length === 0) return {};
  const keys = ids.map(tournamentMetaKey);
  const rows = await prisma.setting.findMany({
    where: { key: { in: keys } },
    select: { key: true, value: true },
  });
  const map: Record<string, TournamentMeta> = {};
  for (const row of rows) {
    const id = row.key.replace('tournament_meta:', '');
    map[id] = parseTournamentMeta(row.value);
  }
  return map;
}

async function upsertTournamentMeta(tournamentId: string, input?: Partial<TournamentMeta> | null) {
  if (!input) return;
  const key = tournamentMetaKey(tournamentId);
  const clean = sanitizeTournamentMeta(input);
  const serialized = JSON.stringify(clean);
  const existing = await prisma.setting.findFirst({ where: { key }, select: { id: true } });
  if (existing) {
    await prisma.setting.update({ where: { id: existing.id }, data: { value: serialized } });
  } else {
    await prisma.setting.create({ data: { key, value: serialized } });
  }
}

export async function getTournaments() {
  try {
    await requireAdmin();
    const tournaments = await prisma.tournament.findMany({
      orderBy: { startDate: 'desc' },
      include: {
        _count: {
          select: { categories: true }
        }
      }
    });
    const metaMap = await loadTournamentMetaMap(tournaments.map((t) => t.id));
    return {
      success: true,
      data: tournaments.map((t) => ({
        ...t,
        meta: metaMap[t.id] || { ...EMPTY_TOURNAMENT_META },
      })),
    };
  } catch (error) {
    console.error('Error fetching tournaments:', error);
    return { success: false, error: 'Error al cargar torneos' };
  }
}

export async function getTournamentFull(id: string) {
  try {
    await requireAdmin();
    const tournament = await prisma.tournament.findUnique({
      where: { id },
      include: {
        categories: {
          include: {
            teams: {
              include: { player1: true, player2: true }
            },
            matches: {
              include: {
                team1: { include: { player1: true, player2: true } },
                team2: { include: { player1: true, player2: true } },
                winner: { include: { player1: true, player2: true } },
                group: true,
                court: true,
              },
              orderBy: [{ round: 'asc' }, { matchOrder: 'asc' }]
            },
            groups: {
              include: {
                teams: {
                  include: { team: { include: { player1: true, player2: true } } },
                  orderBy: [{ points: 'desc' }, { matchesWon: 'desc' }, { setsWon: 'desc' }, { setsLost: 'asc' }, { gamesWon: 'desc' }, { gamesLost: 'asc' }]
                },
                matches: {
                  include: {
                    team1: { include: { player1: true, player2: true } },
                    team2: { include: { player1: true, player2: true } },
                    court: true,
                  }
                }
              },
              orderBy: { name: 'asc' }
            }
          }
        }
      }
    });
    if (!tournament) return { success: true, data: null };
    const metaMap = await loadTournamentMetaMap([tournament.id]);
    return {
      success: true,
      data: {
        ...tournament,
        meta: metaMap[tournament.id] || { ...EMPTY_TOURNAMENT_META },
      },
    };
  } catch (error) {
    console.error('Error fetching tournament:', error);
    return { success: false, error: 'Error al cargar torneo' };
  }
}

export async function createTournament(data: unknown) {
  await requireAdmin();
  const result = tournamentSchema.safeParse(data);

  if (!result.success) {
    return { success: false, error: result.error.flatten() };
  }

  const { name, startDate, endDate, entryFee, isPublished, requireDeposit, depositAmount, format, maxTeams } = result.data;

  try {
    const tournament = await prisma.tournament.create({
      data: {
        name,
        startDate,
        endDate,
        entryFee,
        status: 'DRAFT',
        isPublished,
        requireDeposit,
        depositAmount,
        format,
        maxTeams,
      }
    });

    const rawMeta = (data as { meta?: Partial<TournamentMeta> })?.meta;
    if (rawMeta) {
      await upsertTournamentMeta(tournament.id, rawMeta);
    }

    revalidatePath('/admin/torneos', 'layout');
    revalidatePath('/admin/m/torneos', 'layout');
    revalidatePath('/torneos', 'layout');
    revalidatePath('/tv');
    
    return { success: true, tournament };
  } catch (error) {
    console.error('Error creando torneo:', error);
    return { success: false, error: 'Error interno del servidor.' };
  }
}

export async function updateTournament(id: string, data: unknown) {
  await requireAdmin();
  const result = tournamentSchema.safeParse(data);

  if (!result.success) {
    return { success: false, error: result.error.flatten() };
  }

  const { name, startDate, endDate, entryFee, isPublished, requireDeposit, depositAmount, format, maxTeams } = result.data;

  try {
    const tournament = await prisma.tournament.update({
      where: { id },
      data: {
        name,
        startDate,
        endDate,
        entryFee,
        isPublished,
        requireDeposit,
        depositAmount,
        format,
        maxTeams,
      }
    });

    const rawMeta = (data as { meta?: Partial<TournamentMeta> })?.meta;
    if (rawMeta) {
      await upsertTournamentMeta(id, rawMeta);
    }

    revalidatePath('/admin/torneos', 'layout');
    revalidatePath('/admin/m/torneos', 'layout');
    revalidatePath('/torneos', 'layout');
    revalidatePath('/tv');
    
    return { success: true, tournament };
  } catch (error) {
    console.error('Error actualizando torneo:', error);
    return { success: false, error: 'Error interno del servidor.' };
  }
}

// Acción dedicada para cambiar el status (sin pasar por el schema completo)
const VALID_STATUSES = ['DRAFT', 'REGISTRATION', 'REGISTRATION_CLOSED', 'ONGOING', 'COMPLETED'] as const;
type ValidStatus = typeof VALID_STATUSES[number];

export async function updateTournamentStatus(id: string, status: string) {
  await requireAdmin();
  if (!VALID_STATUSES.includes(status as ValidStatus)) {
    return { success: false, error: `Estado inválido: ${status}` };
  }

  try {
    const tournament = await prisma.tournament.findUnique({
      where: { id },
      include: {
        categories: {
          include: {
            teams: { include: { player1: true } },
            matches: {
              include: {
                team1: { include: { player1: true } },
                team2: { include: { player1: true } },
              },
            },
          },
        },
      },
    });
    if (!tournament) return { success: false, error: 'Torneo no encontrado' };
    const allowed: Record<ValidStatus, ValidStatus[]> = {
      DRAFT: ['REGISTRATION', 'REGISTRATION_CLOSED'],
      REGISTRATION: ['DRAFT', 'REGISTRATION_CLOSED', 'ONGOING'],
      REGISTRATION_CLOSED: ['REGISTRATION', 'ONGOING', 'DRAFT'],
      ONGOING: ['REGISTRATION_CLOSED', 'COMPLETED', 'REGISTRATION'],
      COMPLETED: ['ONGOING'],
    };
    if (status !== tournament.status && !allowed[tournament.status as ValidStatus]?.includes(status as ValidStatus)) {
      return { success: false, error: `No se puede pasar de ${tournament.status} a ${status}` };
    }
    if (status === 'ONGOING') {
      if (!tournament.categories.length) return { success: false, error: 'Creá al menos una categoría antes de iniciar' };
      const incompleteCategory = tournament.categories.find((category) =>
        category.teams.filter((team) => team.player1.phone !== 'DUMMY_PLAZA').length < 2
      );
      if (incompleteCategory) return { success: false, error: `La categoría ${incompleteCategory.name} necesita al menos dos parejas` };
    }
    if (status === 'COMPLETED') {
      const realMatches = tournament.categories
        .flatMap((category) => category.matches)
        .filter(
          (match) =>
            match.status !== 'CANCELLED' &&
            match.team1?.player1?.phone !== 'DUMMY_PLAZA' &&
            match.team2?.player1?.phone !== 'DUMMY_PLAZA'
        );
      if (!realMatches.length || realMatches.some((match) => match.status !== 'COMPLETED')) {
        return { success: false, error: 'No se puede finalizar mientras haya partidos pendientes' };
      }
    }
    await prisma.tournament.update({
      where: { id },
      data: { status: status as ValidStatus }
    });
    revalidatePath('/admin/torneos', 'layout');
    revalidatePath('/admin/m/torneos', 'layout');
    revalidatePath('/torneos', 'layout');
    revalidatePath('/tv');
    return { success: true };
  } catch (error) {
    console.error('Error actualizando estado:', error);
    return { success: false, error: 'Error al cambiar estado' };
  }
}

export async function deleteTournament(id: string) {
  try {
    await requireAdmin();
    // Eliminar en cascada: primero los datos hijos que no tienen onDelete: Cascade
    await prisma.$transaction(async (tx) => {
      const categories = await tx.tournamentCategory.findMany({ where: { tournamentId: id }, select: { id: true } });
      for (const category of categories) {
        await tx.tournamentMatch.deleteMany({ where: { categoryId: category.id } });
        await tx.tournamentGroupTeam.deleteMany({ where: { group: { categoryId: category.id } } });
        await tx.tournamentGroup.deleteMany({ where: { categoryId: category.id } });
        await tx.tournamentTeam.deleteMany({ where: { categoryId: category.id } });
      }
      await tx.tournamentCategory.deleteMany({ where: { tournamentId: id } });
      await tx.setting.deleteMany({ where: { key: tournamentMetaKey(id) } });
      await tx.tournament.delete({ where: { id } });
    });
    
    revalidatePath('/admin/torneos', 'layout');
    revalidatePath('/admin/m/torneos', 'layout');
    revalidatePath('/torneos', 'layout');
    revalidatePath('/tv');
    return { success: true };
  } catch (error) {
    console.error('Error deleting tournament:', error);
    return { success: false, error: 'Error al eliminar torneo' };
  }
}

export async function updateTournamentMetaAction(
  tournamentId: string,
  meta: Partial<TournamentMeta>
) {
  try {
    await requireAdmin();
    const exists = await prisma.tournament.findUnique({
      where: { id: tournamentId },
      select: { id: true },
    });
    if (!exists) return { success: false, error: 'Torneo no encontrado' };

    await upsertTournamentMeta(tournamentId, meta);
    revalidatePath('/admin/torneos', 'layout');
    revalidatePath('/admin/m/torneos', 'layout');
    revalidatePath('/torneos', 'layout');
    revalidatePath('/tv');
    return { success: true };
  } catch (error) {
    console.error('Error updating tournament meta:', error);
    return { success: false, error: 'No se pudo guardar la presentación del torneo' };
  }
}

// ============================================================
// WIZARD INTELIGENTE: CREAR TORNEO Y CATEGORÍA CON FIXTURE Y PLAZAS
// ============================================================
export interface TournamentWizardPayload {
  tournamentId?: string;
  name: string;
  startDate: string;
  endDate: string;
  entryFee: number;
  registrationMode?: TournamentRegistrationMode;
  maxTeams?: number | null;
  categoryType: 'CATEGORIA_UNICA' | 'SUMA' | 'LIBRE';
  customCategoryName?: string;
  baseCategory?: string;
  targetSum?: number;
  courtIds?: string[];
  numZones?: number;
  teamsPerZone?: number;
  startTime?: string; // "YYYY-MM-DDTHH:mm"
  matchDurationMinutes?: number;
  meta?: Partial<TournamentMeta>;
}

function parseArgentinaDate(input: string): Date {
  const trimmed = input.trim();
  const hasTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed);
  return new Date(hasTz ? trimmed : `${trimmed}-03:00`);
}

export async function createTournamentWithWizard(payload: TournamentWizardPayload) {
  try {
    await requireAdmin();

    const {
      tournamentId,
      name,
      startDate,
      endDate,
      entryFee,
      categoryType,
      customCategoryName,
      baseCategory,
      targetSum,
    } = payload;

    const registrationMode: TournamentRegistrationMode =
      payload.registrationMode === 'OPEN_REGISTRATION' ? 'OPEN_REGISTRATION' : 'CHOOSE_ZONE_SCHEDULE';
    const courtIds = payload.courtIds || [];
    const numZones = payload.numZones ?? 4;
    const teamsPerZone = payload.teamsPerZone ?? 3;
    const startTime = payload.startTime || `${startDate}T09:00:00-03:00`;
    const matchDurationMinutes = payload.matchDurationMinutes ?? 45;

    if (!tournamentId && !name?.trim()) {
      return { success: false, error: 'El nombre del torneo es obligatorio' };
    }

    if (registrationMode === 'CHOOSE_ZONE_SCHEDULE') {
      if (courtIds.length === 0) {
        return { success: false, error: 'Debes seleccionar al menos una cancha para el torneo' };
      }
      if (numZones < 1 || numZones > 16) {
        return { success: false, error: 'Cantidad de zonas inválida (entre 1 y 16)' };
      }
      if (teamsPerZone < 2 || teamsPerZone > 8) {
        return { success: false, error: 'Equipos por zona inválidos (entre 2 y 8)' };
      }
    }
    const duration = matchDurationMinutes && matchDurationMinutes >= 15 ? matchDurationMinutes : 45;

    // Calcular nombre de categoría
    let categoryName = '';
    if (categoryType === 'LIBRE') {
      categoryName = customCategoryName?.trim() || 'Categoría Libre';
    } else if (categoryType === 'CATEGORIA_UNICA') {
      const base = baseCategory || '7ma';
      categoryName = `${base} Categoría`;
    } else {
      const sum = targetSum || 15;
      categoryName = `Suma ${sum}`;
    }

    const startDateTime = parseArgentinaDate(startTime);
    if (registrationMode === 'CHOOSE_ZONE_SCHEDULE' && Number.isNaN(startDateTime.getTime())) {
      return { success: false, error: 'Fecha y hora de inicio de partidos inválida' };
    }

    // Si estamos agregando una categoría a un torneo existente, evitar duplicado de nombre
    if (tournamentId) {
      const existingCategory = await prisma.tournamentCategory.findFirst({
        where: { tournamentId, name: categoryName },
        select: { id: true },
      });
      if (existingCategory) {
        return { success: false, error: `Ya existe una categoría llamada "${categoryName}" en este torneo.` };
      }
    }

    // Modo INSCRIPCIÓN ABIERTA: crea torneo y categoría sin pre-generar zonas ni bloquear horarios todavía
    if (registrationMode === 'OPEN_REGISTRATION') {
      const parsedMaxTeams = payload.maxTeams && Number(payload.maxTeams) >= 2 ? Number(payload.maxTeams) : null;
      const result = await prisma.$transaction(async (tx) => {
        let finalTournamentId = tournamentId;
        if (!finalTournamentId) {
          const newTournament = await tx.tournament.create({
            data: {
              name: name.trim(),
              startDate: parseArgentinaDate(`${startDate}T00:00:00`),
              endDate: parseArgentinaDate(`${endDate}T23:59:59`),
              entryFee: Number(entryFee) || 0,
              status: 'REGISTRATION',
              isPublished: true,
              format: 'MIXED',
              maxTeams: parsedMaxTeams,
            }
          });
          finalTournamentId = newTournament.id;
        }

        const category = await tx.tournamentCategory.create({
          data: {
            tournamentId: finalTournamentId,
            name: categoryName,
            format: 'MIXED',
            isZonesPublished: false,
            categoryType: categoryType || 'CATEGORIA_UNICA',
            baseCategory: categoryType === 'CATEGORIA_UNICA' ? (baseCategory || '7ma') : null,
            targetSum: categoryType === 'SUMA' ? (Number(targetSum) || 15) : null,
          }
        });

        return { tournamentId: finalTournamentId, categoryId: category.id };
      });

      if (!tournamentId) {
        await upsertTournamentMeta(result.tournamentId, {
          ...(payload.meta || {}),
          registrationMode: 'OPEN_REGISTRATION',
        });
      }

      revalidatePath('/admin/torneos', 'layout');
      revalidatePath('/admin/m/torneos', 'layout');
      revalidatePath('/torneos', 'layout');
      revalidatePath('/tv');

      return { success: true, data: result };
    }

    // 1. Obtener o crear Dummy User para Plazas de Torneo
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
    const dId = dummyUser.id;

    const result = await prisma.$transaction(async (tx) => {
      let finalTournamentId = tournamentId;

      if (!finalTournamentId) {
        const newTournament = await tx.tournament.create({
          data: {
            name: name.trim(),
            startDate: parseArgentinaDate(`${startDate}T00:00:00`),
            endDate: parseArgentinaDate(`${endDate}T23:59:59`),
            entryFee: Number(entryFee) || 0,
            status: 'REGISTRATION',
            isPublished: true,
            format: 'MIXED',
            maxTeams: numZones * teamsPerZone,
          }
        });
        finalTournamentId = newTournament.id;
      } else {
        // Actualizar maxTeams sumando si corresponde
        await tx.tournament.update({
          where: { id: finalTournamentId },
          data: {
            maxTeams: { increment: numZones * teamsPerZone }
          }
        });
      }

      // 2. Crear Categoría
      const category = await tx.tournamentCategory.create({
        data: {
          tournamentId: finalTournamentId,
          name: categoryName,
          format: 'MIXED',
          isZonesPublished: false, // En borrador hasta que el admin decida publicarlas
          categoryType: categoryType || 'CATEGORIA_UNICA',
          baseCategory: categoryType === 'CATEGORIA_UNICA' ? (baseCategory || '7ma') : null,
          targetSum: categoryType === 'SUMA' ? (Number(targetSum) || 15) : null,
        }
      });

      // 3. Crear Zonas, Plazas y estructurar Partidos por Bloque de Zona
      type ZoneMatchMeta = {
        round: number;
        t1Id: string;
        t2Id: string;
      };

      type ZoneData = {
        groupId: string;
        groupName: string;
        matches: ZoneMatchMeta[];
      };

      const zonesData: ZoneData[] = [];

      for (let z = 0; z < numZones; z++) {
        const groupLetter = String.fromCharCode(65 + z);
        const groupName = `Zona ${groupLetter}`;

        const group = await tx.tournamentGroup.create({
          data: {
            categoryId: category.id,
            name: groupName,
          }
        });

        // Crear parejas/plazas libres para esta zona
        const dummyTeams: { id: string }[] = [];
        for (let p = 1; p <= teamsPerZone; p++) {
          const team = await tx.tournamentTeam.create({
            data: {
              categoryId: category.id,
              name: `Plaza libre ${groupLetter}-${p}`,
              player1Id: dId,
              preferredGroupId: group.id,
            }
          });
          dummyTeams.push(team);

          await tx.tournamentGroupTeam.create({
            data: {
              groupId: group.id,
              teamId: team.id,
            }
          });
        }

        // Algoritmo Round-Robin para generar los cruces de esta zona
        const teamArray: ({ id: string } | null)[] = [...dummyTeams];
        if (teamArray.length % 2 !== 0) teamArray.push(null);
        const n = teamArray.length;
        const zoneMatches: ZoneMatchMeta[] = [];

        for (let r = 0; r < n - 1; r++) {
          const roundNum = r + 1;
          for (let i = 0; i < n / 2; i++) {
            const t1 = teamArray[i];
            const t2 = teamArray[n - 1 - i];
            if (t1 && t2) {
              zoneMatches.push({
                round: roundNum,
                t1Id: t1.id,
                t2Id: t2.id,
              });
            }
          }
          teamArray.splice(1, 0, teamArray.pop()!);
        }

        zonesData.push({
          groupId: group.id,
          groupName,
          matches: zoneMatches,
        });
      }

      // 4. Programación inteligente de horarios y canchas por bloque de zona
      // Cada zona se disputa de forma compacta y continua en su cancha asignada,
      // evitando esperas de varias horas entre partidos de una misma zona.
      const courtAvailability = new Map<string, Date>();
      for (const courtId of courtIds) {
        courtAvailability.set(courtId, new Date(startDateTime));
      }

      let matchOrder = 1;
      const createdMatchesInfo: { courtId: string; startTime: Date }[] = [];

      for (const zone of zonesData) {
        // Seleccionar la cancha libre más temprana
        let bestCourtId = courtIds[0];
        let earliestTime = courtAvailability.get(bestCourtId)!;

        for (const cId of courtIds) {
          const cTime = courtAvailability.get(cId)!;
          if (cTime.getTime() < earliestTime.getTime()) {
            earliestTime = cTime;
            bestCourtId = cId;
          }
        }

        let currentZoneMatchTime = new Date(earliestTime);

        for (const m of zone.matches) {
          const matchStart = new Date(currentZoneMatchTime);
          const matchEnd = new Date(matchStart.getTime() + duration * 60_000);

          await tx.tournamentMatch.create({
            data: {
              categoryId: category.id,
              groupId: zone.groupId,
              round: m.round,
              matchOrder: matchOrder++,
              team1Id: m.t1Id,
              team2Id: m.t2Id,
              roundName: `Zona - Fecha ${m.round}`,
              startTime: matchStart,
              courtId: bestCourtId,
              status: 'SCHEDULED'
            }
          });

          createdMatchesInfo.push({ courtId: bestCourtId, startTime: matchStart });
          currentZoneMatchTime = matchEnd;
        }

        courtAvailability.set(bestCourtId, currentZoneMatchTime);
      }

      // 5. Cancelar turnos normales en conflicto
      for (const mInfo of createdMatchesInfo) {
        const mEnd = new Date(mInfo.startTime.getTime() + duration * 60_000);
        await tx.booking.updateMany({
          where: {
            courtId: mInfo.courtId,
            status: { not: 'CANCELLED' },
            startTime: { lt: mEnd },
            endTime: { gt: mInfo.startTime },
          },
          data: { status: 'CANCELLED', slotKey: null }
        });
      }

      return { tournamentId: finalTournamentId, categoryId: category.id };
    }, { timeout: 35000 });

    if (!tournamentId) {
      await upsertTournamentMeta(result.tournamentId, {
        ...(payload.meta || {}),
        registrationMode: 'CHOOSE_ZONE_SCHEDULE',
      });
    } else if (payload.meta) {
      await upsertTournamentMeta(result.tournamentId, payload.meta);
    }

    revalidatePath('/admin/torneos', 'layout');
    revalidatePath('/admin/m/torneos', 'layout');
    revalidatePath('/torneos', 'layout');
    revalidatePath('/tv');

    return { success: true, data: result };
  } catch (error) {
    console.error('Error createTournamentWithWizard:', error);
    return { success: false, error: (error as Error)?.message || 'Error al generar el torneo con el asistente inteligente' };
  }
}
