'use server';

import { prisma } from '@/lib/prisma';
import { normalizePhoneForWhatsApp } from '@/lib/whatsapp/notifications';
import { getAdminSession } from '@/lib/admin-auth';
import { getUserSession } from '@/actions/user-auth';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { validatePairCategory } from '@/lib/tournaments/category-rules';
import { sendAdminPushNotification } from '@/lib/push';
import { EMPTY_TOURNAMENT_META, parseTournamentMeta, tournamentMetaKey, type TournamentMeta } from '@/lib/tournaments/meta';
import { AUTO_DEFAULT_PASSWORD } from '@/lib/default-password';

const registrationSchema = z.object({
  teamId: z.string().optional().nullable().or(z.literal('')),
  teamName: z.string().trim().max(100).optional().nullable().or(z.literal('')),
  player1UserId: z.string().optional().nullable().or(z.literal('')),
  player1Name: z.string().trim().min(2).max(100),
  player1LastName: z.string().trim().max(100).optional().nullable().or(z.literal('')),
  player1Dni: z.string().trim().max(30).optional().nullable().or(z.literal('')),
  player1Phone: z.string().trim().max(30).optional().nullable().or(z.literal('')),
  player2Name: z.string().trim().min(2).max(100),
  player2LastName: z.string().trim().max(100).optional().nullable().or(z.literal('')),
  player2Dni: z.string().trim().max(30).optional().nullable().or(z.literal('')),
  player2Phone: z.string().trim().max(30).optional().nullable().or(z.literal('')),
  player2UserId: z.string().optional().nullable().or(z.literal('')),
  player2Category: z.string().optional().nullable().or(z.literal('')),
  preferredGroupId: z.string().optional().nullable().or(z.literal('')),
}).refine((data) => Boolean((data.player1UserId && data.player1UserId.length > 0) || (data.player1Phone && data.player1Phone.trim().length >= 6)), {
  message: 'Ingresá el teléfono del primer jugador',
}).refine((data) => Boolean((data.player2UserId && data.player2UserId.length > 0) || (data.player2Phone && data.player2Phone.trim().length >= 6)), {
  message: 'Ingresá el teléfono del segundo jugador',
}).refine((data) => !data.player1Phone || !data.player2Phone || data.player1Phone.trim().length === 0 || data.player2Phone.trim().length === 0 || normalizePhoneForWhatsApp(data.player1Phone) !== normalizePhoneForWhatsApp(data.player2Phone), {
  message: 'Los dos jugadores deben tener teléfonos diferentes',
});

export async function getPublicTournaments() {
  try {
    const tournaments = await prisma.tournament.findMany({
      where: { isPublished: true },
      orderBy: { startDate: 'desc' },
      include: {
        categories: {
          include: {
            teams: {
              select: {
                id: true,
                player1: { select: { phone: true } },
              },
            },
          },
        },
      }
    });

    const metaRows = tournaments.length
      ? await prisma.setting.findMany({
          where: { key: { in: tournaments.map((t) => tournamentMetaKey(t.id)) } },
          select: { key: true, value: true },
        })
      : [];
    const metaMap: Record<string, TournamentMeta> = {};
    for (const row of metaRows) {
      metaMap[row.key.replace('tournament_meta:', '')] = parseTournamentMeta(row.value);
    }

    const enriched = tournaments.map((t) => {
      const registeredTeamsCount = t.categories.reduce(
        (acc, cat) => acc + cat.teams.filter((tm) => tm.player1?.phone !== 'DUMMY_PLAZA').length,
        0
      );
      const totalSlotsCount = t.categories.reduce((acc, cat) => acc + cat.teams.length, 0);
      return {
        ...t,
        registeredTeamsCount,
        totalSlotsCount,
        meta: metaMap[t.id] || { ...EMPTY_TOURNAMENT_META },
      };
    });

    return { success: true, data: enriched };
  } catch (error) {
    console.error(error);
    return { success: false, error: 'Error al cargar torneos' };
  }
}

const PUBLIC_PLAYER_SELECT = {
  id: true,
  name: true,
  lastName: true,
  category: true,
  phone: true,
} as const;

type PublicPlayerLike = {
  id: string;
  name: string | null;
  lastName: string | null;
  category?: string | null;
  phone: string | null;
};

type PublicTeamLike = {
  name: string | null;
  phone1?: string | null;
  phone2?: string | null;
  player1Id?: string;
  player2Id?: string | null;
  player1?: PublicPlayerLike | null;
  player2?: PublicPlayerLike | null;
};

function sanitizePublicTeam(
  team: PublicTeamLike | null | undefined,
  hideRivalNames: boolean,
  currentUserId?: string
) {
  if (!team) return;
  const isDummy = team.player1?.phone === 'DUMMY_PLAZA';
  team.phone1 = null;
  team.phone2 = null;
  if (!isDummy) {
    if (team.player1) team.player1.phone = null;
    if (team.player2) team.player2.phone = null;
  }
  if (hideRivalNames && !isDummy) {
    const isOwnTeam = Boolean(
      currentUserId && (team.player1Id === currentUserId || team.player2Id === currentUserId)
    );
    if (!isOwnTeam) {
      team.name = 'Plaza Reservada';
      if (team.player1) {
        team.player1.name = 'Jugador';
        team.player1.lastName = 'Inscripto';
      }
      if (team.player2) {
        team.player2.name = 'Jugador';
        team.player2.lastName = 'Inscripto';
      }
    }
  }
}

export async function getTournamentDetails(id: string) {
  try {
    const tournament = await prisma.tournament.findUnique({
      where: { id, isPublished: true },
      include: {
        categories: {
          include: {
            teams: { include: { player1: { select: PUBLIC_PLAYER_SELECT }, player2: { select: PUBLIC_PLAYER_SELECT } } },
            matches: {
              include: {
                team1: { include: { player1: { select: PUBLIC_PLAYER_SELECT }, player2: { select: PUBLIC_PLAYER_SELECT } } },
                team2: { include: { player1: { select: PUBLIC_PLAYER_SELECT }, player2: { select: PUBLIC_PLAYER_SELECT } } },
                winner: { include: { player1: { select: PUBLIC_PLAYER_SELECT }, player2: { select: PUBLIC_PLAYER_SELECT } } },
                court: { select: { id: true, name: true } },
              },
              orderBy: [{ startTime: 'asc' }, { matchOrder: 'asc' }]
            },
            groups: {
              include: {
                teams: {
                  include: {
                    team: { include: { player1: { select: PUBLIC_PLAYER_SELECT }, player2: { select: PUBLIC_PLAYER_SELECT } } }
                  },
                  orderBy: [{ points: 'desc' }, { matchesWon: 'desc' }, { setsWon: 'desc' }, { setsLost: 'asc' }, { gamesWon: 'desc' }, { gamesLost: 'asc' }]
                },
                matches: {
                  include: {
                    team1: { include: { player1: { select: PUBLIC_PLAYER_SELECT }, player2: { select: PUBLIC_PLAYER_SELECT } } },
                    team2: { include: { player1: { select: PUBLIC_PLAYER_SELECT }, player2: { select: PUBLIC_PLAYER_SELECT } } },
                    court: { select: { id: true, name: true } },
                  }
                }
              },
              orderBy: { name: 'asc' }
            }
          }
        }
      }
    });
    let meta: TournamentMeta = { ...EMPTY_TOURNAMENT_META };
    if (tournament) {
      const metaRow = await prisma.setting.findFirst({
        where: { key: tournamentMetaKey(tournament.id) },
        select: { value: true },
      });
      if (metaRow) meta = parseTournamentMeta(metaRow.value);

      const userSession = await getUserSession();
      const currentUserId = userSession?.id;

      for (const category of tournament.categories) {
        // Regla de privacidad: si las zonas aún NO están publicadas (isZonesPublished = false)
        // los nombres de parejas rivales NO se revelan al público ni al inscribirse.
        const hideRivalNames = !category.isZonesPublished;

        for (const team of category.teams) {
          sanitizePublicTeam(team, hideRivalNames, currentUserId);
        }

        for (const match of category.matches) {
          sanitizePublicTeam(match.team1, hideRivalNames, currentUserId);
          sanitizePublicTeam(match.team2, hideRivalNames, currentUserId);
          sanitizePublicTeam(match.winner, hideRivalNames, currentUserId);
        }

        for (const group of category.groups) {
          for (const placement of group.teams) {
            sanitizePublicTeam(placement.team, hideRivalNames, currentUserId);
          }
          for (const match of group.matches) {
            sanitizePublicTeam(match.team1, hideRivalNames, currentUserId);
            sanitizePublicTeam(match.team2, hideRivalNames, currentUserId);
          }
        }
      }
    }
    return { success: true, data: tournament ? { ...tournament, meta } : null };
  } catch (error) {
    console.error(error);
    return { success: false, error: 'Error al cargar el torneo' };
  }
}

export async function registerTeam(tournamentId: string, categoryId: string, input: unknown) {
  try {
    const parsed = registrationSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos' };
    const adminSession = await getAdminSession();
    const playerSession = adminSession ? null : await getUserSession();
    if (!adminSession && !playerSession) return { success: false, error: 'Debés iniciar sesión para inscribirte' };
    const data = { ...parsed.data };
    if (playerSession) {
      if (!playerSession.phone) return { success: false, error: 'Tu perfil no tiene un teléfono válido' };
      data.player1Name = playerSession.name || data.player1Name;
      data.player1LastName = playerSession.lastName || data.player1LastName;
      data.player1Dni = playerSession.dni || data.player1Dni;
      data.player1Phone = playerSession.phone;
    }
    const isAdmin = Boolean(adminSession);

    const tournament = await prisma.tournament.findUnique({ where: { id: tournamentId } });
    if (!tournament || (!tournament.isPublished && !isAdmin)) return { success: false, error: 'Torneo no encontrado' };
    if (!isAdmin && tournament.status !== 'REGISTRATION') {
      return { success: false, error: 'Las inscripciones para este torneo están cerradas' };
    }

    const category = await prisma.tournamentCategory.findFirst({ where: { id: categoryId, tournamentId } });
    if (!category) return { success: false, error: 'La categoría no pertenece al torneo' };

    const metaRow = await prisma.setting.findFirst({
      where: { key: tournamentMetaKey(tournamentId) },
      select: { value: true },
    });
    const tournamentMeta = parseTournamentMeta(metaRow?.value);
    const isOpenRegistration = tournamentMeta.registrationMode === 'OPEN_REGISTRATION';

    const selectedPlayer1 = isAdmin && data.player1UserId && data.player1UserId.length > 0 ? await prisma.user.findFirst({
      where: { id: data.player1UserId, role: 'PLAYER', isActive: true },
    }) : null;
    if (isAdmin && data.player1UserId && data.player1UserId.length > 0 && !selectedPlayer1) {
      return { success: false, error: 'El primer jugador seleccionado ya no está disponible' };
    }

    const phone1 = selectedPlayer1?.phone
      ? normalizePhoneForWhatsApp(selectedPlayer1.phone)
      : data.player1Phone
        ? normalizePhoneForWhatsApp(data.player1Phone)
        : '';
    const selectedPlayer2 = data.player2UserId && data.player2UserId.length > 0 ? await prisma.user.findFirst({
      where: { id: data.player2UserId, role: 'PLAYER', isActive: true },
    }) : null;
    
    if (data.player2UserId && data.player2UserId.length > 0 && !selectedPlayer2) {
      return { success: false, error: 'El segundo jugador seleccionado ya no está disponible' };
    }

    const phone2 = selectedPlayer2?.phone 
      ? normalizePhoneForWhatsApp(selectedPlayer2.phone) 
      : data.player2Phone 
        ? normalizePhoneForWhatsApp(data.player2Phone) 
        : '';

    if (phone1 === phone2 && phone1) return { success: false, error: 'Los dos jugadores deben ser personas diferentes con teléfonos distintos' };

    // Pre-hash password OUTSIDE the transaction to avoid timeout (bcrypt is CPU-expensive)
    const defaultPasswordHash = await bcrypt.hash(AUTO_DEFAULT_PASSWORD, 10);

    const teamId = await prisma.$transaction(async (tx) => {
      // Validar duplicados si hay teléfono definido
      if (phone1 || phone2) {
        const checkPhones = [phone1, phone2].filter(Boolean);
        const duplicate = await tx.tournamentTeam.findFirst({
          where: { 
            categoryId, 
            OR: [
              { phone1: { in: checkPhones } }, 
              { phone2: { in: checkPhones } }
            ] 
          },
        });
        if (duplicate && duplicate.id !== data.teamId) throw new Error('PLAYER_ALREADY_REGISTERED');
      }

      let placeholder = null;
      const allowSlotSelection = !isOpenRegistration || (isAdmin && Boolean(data.teamId || data.preferredGroupId));

      if (allowSlotSelection) {
        if (data.teamId && data.teamId.length > 0) {
          placeholder = await tx.tournamentTeam.findFirst({
            where: { id: data.teamId, categoryId, player1: { phone: 'DUMMY_PLAZA' } },
          });
          if (!placeholder) throw new Error('INVALID_SLOT');
        }

        // Si seleccionó una zona preferida y no tenía placeholder directo
        if (!placeholder && data.preferredGroupId) {
          const freeSlot = await tx.tournamentGroupTeam.findFirst({
            where: {
              groupId: data.preferredGroupId,
              team: { player1: { phone: 'DUMMY_PLAZA' } }
            },
            include: { team: true }
          });
          if (freeSlot) {
            placeholder = freeSlot.team;
          } else {
            const groupExists = await tx.tournamentGroup.findFirst({
              where: { id: data.preferredGroupId, categoryId },
              select: { id: true },
            });
            if (groupExists) {
              throw new Error('ZONE_FULL');
            }
          }
        }

        // En modalidad CHOOSE_ZONE_SCHEDULE, si no seleccionó slot ni zona, buscar plaza libre auto-asignable
        if (!placeholder && !isOpenRegistration) {
          placeholder = await tx.tournamentTeam.findFirst({
            where: {
              categoryId,
              player1: { phone: 'DUMMY_PLAZA' }
            },
            orderBy: { name: 'asc' }
          });
        }
      }

      if (tournament.maxTeams && !placeholder) {
        const occupied = await tx.tournamentTeam.count({
          where: { category: { tournamentId }, NOT: { player1: { phone: 'DUMMY_PLAZA' } } },
        });
        if (occupied >= tournament.maxTeams) throw new Error('TOURNAMENT_FULL');
      }

      // --- JUGADOR 1 ---
      const p1Dni = data.player1Dni?.trim() || null;
      let p1 = null;
      if (selectedPlayer1) {
        p1 = await tx.user.findUnique({ where: { id: selectedPlayer1.id } });
      }
      if (!p1 && p1Dni) {
        p1 = await tx.user.findFirst({ where: { dni: p1Dni } });
      }
      if (!p1 && phone1) {
        p1 = await tx.user.findFirst({
          where: {
            OR: [
              { phone: phone1 },
              { phone: data.player1Phone || '' },
              { phone: (data.player1Phone || '').replace(/\D/g, '') }
            ]
          }
        });
      }
      if (!p1) {
        p1 = await tx.user.create({
          data: {
            name: data.player1Name,
            lastName: data.player1LastName || null,
            dni: p1Dni,
            phone: phone1,
            role: 'PLAYER',
            password: defaultPasswordHash,
            category: '8va',
          }
        });
      } else {
        const updates: any = {};
        if (p1Dni && !p1.dni) updates.dni = p1Dni;
        if (data.player1LastName && !p1.lastName) updates.lastName = data.player1LastName;
        if (Object.keys(updates).length > 0) {
          p1 = await tx.user.update({ where: { id: p1.id }, data: updates });
        }
      }

      // --- JUGADOR 2 ---
      const p2Dni = data.player2Dni?.trim() || null;
      let p2 = null;
      if (selectedPlayer2) {
        p2 = await tx.user.findUnique({ where: { id: selectedPlayer2.id } });
      }
      if (!p2 && p2Dni) {
        p2 = await tx.user.findFirst({ where: { dni: p2Dni } });
      }
      if (!p2 && phone2) {
        p2 = await tx.user.findFirst({
          where: {
            OR: [
              { phone: phone2 },
              { phone: data.player2Phone || '' },
              { phone: (data.player2Phone || '').replace(/\D/g, '') }
            ]
          }
        });
      }
      if (!p2) {
        p2 = await tx.user.create({
          data: {
            name: data.player2Name,
            lastName: data.player2LastName || null,
            dni: p2Dni,
            phone: phone2 || null,
            role: 'PLAYER',
            category: data.player2Category || category.baseCategory || '8va',
            password: defaultPasswordHash,
          }
        });
      } else {
        const updates: any = {};
        if (p2Dni && !p2.dni) updates.dni = p2Dni;
        if (data.player2LastName && !p2.lastName) updates.lastName = data.player2LastName;
        if (phone2 && !p2.phone) updates.phone = phone2;
        if (data.player2Category && !p2.category) updates.category = data.player2Category;
        if (Object.keys(updates).length > 0) {
          p2 = await tx.user.update({ where: { id: p2.id }, data: updates });
        }
      }

      if (p1.id === p2.id) {
        throw new Error('SAME_PLAYER');
      }

      // Validar que ninguno de los dos usuarios (por ID) ya esté inscripto en esta categoría
      const duplicateByUser = await tx.tournamentTeam.findFirst({
        where: {
          categoryId,
          NOT: { player1: { phone: 'DUMMY_PLAZA' } },
          OR: [
            { player1Id: p1.id },
            { player2Id: p1.id },
            { player1Id: p2.id },
            { player2Id: p2.id },
          ],
        },
      });
      if (duplicateByUser && duplicateByUser.id !== data.teamId) {
        throw new Error('PLAYER_ALREADY_REGISTERED');
      }

      // --- CONTROL ESTRICTO DE CATEGORÍAS ---
      const p1Category = p1.category || '8va';
      const p2Category = p2.category || data.player2Category || '8va';

      const validation = validatePairCategory(
        category.categoryType || 'CATEGORIA_UNICA',
        category.baseCategory || category.name,
        category.targetSum,
        p1Category,
        p2Category
      );

      if (!validation.valid) {
        throw new Error(`CATEGORY_INVALID:${validation.error || 'Nivel de categoría no permitido'}`);
      }

      const p1FullName = `${p1.name || data.player1Name} ${p1.lastName || data.player1LastName || ''}`.trim();
      const p2FullName = `${p2.name || data.player2Name} ${p2.lastName || data.player2LastName || ''}`.trim();

      const teamData = {
        name: data.teamName?.trim() || `${p1FullName} / ${p2FullName}`,
        player1Id: p1.id,
        player2Id: p2.id,
        phone1,
        phone2,
      };

      if (placeholder) {
        return (await tx.tournamentTeam.update({ where: { id: placeholder.id }, data: teamData })).id;
      }
      return (await tx.tournamentTeam.create({ data: { categoryId, ...teamData } })).id;
    }, { timeout: 15000 });

    revalidatePath(`/torneos/${tournamentId}`);
    revalidatePath(`/admin/torneos/${tournamentId}`);
    revalidatePath('/admin/m/torneos', 'layout');
    revalidatePath('/tv');

    // Notificar a los dispositivos admin suscritos cuando un jugador se inscribe
    if (!isAdmin) {
      void sendAdminPushNotification(
        `🏆 Nueva pareja en ${tournament.name}`,
        `${data.player1Name} / ${data.player2Name} se inscribieron en ${category.name}.`,
        `/admin/torneos/${tournamentId}`
      );
    }

    return { success: true, teamId };
  } catch (error: any) {
    console.error('registerTeam error:', error?.message || error);
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.startsWith('CATEGORY_INVALID:')) return { success: false, error: msg.replace('CATEGORY_INVALID:', '') };
    if (msg === 'SAME_PLAYER') return { success: false, error: 'Los dos jugadores deben ser personas diferentes' };
    if (msg === 'PLAYER_ALREADY_REGISTERED') return { success: false, error: 'Uno de los jugadores ya está inscripto en esta categoría' };
    if (msg === 'INVALID_SLOT') return { success: false, error: 'La plaza seleccionada ya no está disponible' };
    if (msg === 'ZONE_FULL') return { success: false, error: 'La zona seleccionada ya no tiene plazas disponibles. Elegí otra zona.' };
    if (msg === 'TOURNAMENT_FULL') return { success: false, error: 'Se alcanzó el cupo máximo de parejas' };
    // Surface the Prisma P2028 (transaction expired) or any known error code
    if (msg.includes('P2028') || msg.includes('expired transaction')) {
      return { success: false, error: 'El proceso tardó demasiado. Intentá de nuevo.' };
    }
    // Surface cross-tenant errors for debugging
    if (msg.includes('CROSS_TENANT') || msg.includes('RECORD_NOT_FOUND')) {
      return { success: false, error: 'Error de acceso. Verificá que los jugadores existan en el sistema.' };
    }
    return { success: false, error: 'Error al inscribir la pareja' };
  }
}

export async function searchRegisteredUsers(query: string) {
  try {
    const [admin, player] = await Promise.all([getAdminSession(), getUserSession()]);
    if (!admin && !player) return { success: false, error: 'Debés iniciar sesión', data: [] };
    if (!query || query.trim().length < 2) return { success: true, data: [] };

    const cleanQuery = query.trim();

    const users = await prisma.user.findMany({
      where: {
        role: 'PLAYER',
        isActive: true,
        NOT: { phone: 'DUMMY_PLAZA' },
        OR: [
          { name: { contains: cleanQuery } },
          { lastName: { contains: cleanQuery } },
          { dni: { contains: cleanQuery } },
          { phone: { contains: cleanQuery } },
          { email: { contains: cleanQuery } }
        ]
      },
      select: {
        id: true,
        name: true,
        lastName: true,
        dni: true,
        phone: true,
        category: true,
      },
      take: 8
    });

    return { success: true, data: users };
  } catch (error) {
    console.error(error);
    return { success: false, error: 'Error al buscar usuarios' };
  }
}
