'use server';

import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/admin-auth';
import { requireTenantFeature } from '@/lib/features';
import { getUserSession } from '@/actions/user-auth';
import { isClassesModuleActive } from '@/lib/classes/availability';
import {
  DAY_NAMES_ES,
  doesDateTimeOverlapClass,
  getArgentinaParts,
  intervalsOverlap,
  normalizeMinuteRange,
} from '@/lib/classes/schedule';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const classPlanSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, 'Ingresá un nombre para la modalidad').max(120),
  classesPerWeek: z.coerce.number().int().min(1, 'Mínimo 1 clase por semana').max(14),
  price: z.coerce.number().min(0, 'El precio no puede ser negativo'),
  description: z.string().trim().max(500).optional(),
  displayOrder: z.coerce.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

const clubClassSchema = z.object({
  id: z.string().uuid().optional(),
  courtId: z.string().min(1, 'Seleccioná una cancha'),
  title: z.string().trim().min(2, 'Ingresá un nombre para la clase').max(160),
  description: z.string().trim().max(800).optional(),
  coachName: z.string().trim().max(120).optional(),
  level: z.string().trim().max(60).optional(),
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  startTime: z.string().regex(timeRegex, 'Hora de inicio inválida'),
  endTime: z.string().regex(timeRegex, 'Hora de fin inválida'),
  maxCapacity: z.coerce.number().int().min(1, 'El cupo mínimo es 1').max(50),
  isActive: z.boolean().default(true),
  isEnrollmentOpen: z.boolean().default(true),
});

export interface ClassConflictBooking {
  id: string;
  dateStr: string;
  timeLabel: string;
  endTimeLabel: string;
  status: string;
  clientName: string;
  clientPhone: string;
}

export interface ClassConflictFixedBooking {
  id: string;
  dayName: string;
  startTime: string;
  endTime: string;
  clientName: string;
  clientPhone: string;
}

export interface ClassScheduleConflicts {
  bookings: ClassConflictBooking[];
  fixedBookings: ClassConflictFixedBooking[];
}

function revalidateClassesPaths() {
  revalidatePath('/admin/clases');
  revalidatePath('/admin/calendar');
  revalidatePath('/admin/abonos');
  revalidatePath('/admin/dashboard');
  revalidatePath('/clases');
  revalidatePath('/perfil');
  revalidatePath('/reservas');
  revalidatePath('/');
}

async function detectClassConflicts(params: {
  courtId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  excludeClassId?: string;
}): Promise<{ classOverlapError?: string; conflicts: ClassScheduleConflicts }> {
  const { courtId, dayOfWeek, startTime, endTime, excludeClassId } = params;
  const { startMin, endMin } = normalizeMinuteRange(startTime, endTime);

  // 1. Verificar superposición con otra clase activa en la misma cancha y día
  const siblingClasses = await prisma.clubClass.findMany({
    where: {
      courtId,
      dayOfWeek,
      isActive: true,
      ...(excludeClassId ? { id: { not: excludeClassId } } : {}),
    },
    select: { id: true, title: true, startTime: true, endTime: true },
  });

  const overlappingSibling = siblingClasses.find((other) => {
    const otherRange = normalizeMinuteRange(other.startTime, other.endTime);
    return intervalsOverlap(startMin, endMin, otherRange.startMin, otherRange.endMin);
  });

  if (overlappingSibling) {
    return {
      classOverlapError: `Se superpone con la clase "${overlappingSibling.title}" (${overlappingSibling.startTime} - ${overlappingSibling.endTime}) en esa misma cancha.`,
      conflicts: { bookings: [], fixedBookings: [] },
    };
  }

  const now = new Date();

  // 2. Buscar turnos puntuales futuros en conflicto (excluyendo los ligados a un abono fijo, que se listan aparte)
  const futureBookings = await prisma.booking.findMany({
    where: {
      courtId,
      startTime: { gte: now },
      status: { in: ['PENDING', 'CONFIRMED'] },
      fixedBookingId: null,
    },
    include: {
      user: { select: { name: true, lastName: true, phone: true } },
    },
    orderBy: { startTime: 'asc' },
  });

  const conflictingBookings: ClassConflictBooking[] = futureBookings
    .filter((b) => doesDateTimeOverlapClass(b.startTime, b.endTime, { dayOfWeek, startTime, endTime }))
    .map((b) => {
      const startParts = getArgentinaParts(b.startTime);
      const endParts = getArgentinaParts(b.endTime);
      const fullName = `${b.user?.name || ''} ${b.user?.lastName || ''}`.trim() || 'Cliente';
      return {
        id: b.id,
        dateStr: startParts.dateStr,
        timeLabel: startParts.timeStr,
        endTimeLabel: endParts.timeStr,
        status: b.status,
        clientName: fullName,
        clientPhone: b.user?.phone || 'Sin teléfono',
      };
    });

  // 3. Buscar abonos fijos activos en conflicto
  const activeFixedBookings = await prisma.fixedBooking.findMany({
    where: {
      courtId,
      dayOfWeek,
      isActive: true,
      endDate: { gte: now },
    },
    include: {
      user: { select: { name: true, lastName: true, phone: true } },
    },
    orderBy: { startTime: 'asc' },
  });

  const conflictingFixedBookings: ClassConflictFixedBooking[] = activeFixedBookings
    .filter((fb) => {
      const fbRange = normalizeMinuteRange(fb.startTime, fb.endTime);
      return intervalsOverlap(startMin, endMin, fbRange.startMin, fbRange.endMin);
    })
    .map((fb) => {
      const fullName = `${fb.user?.name || ''} ${fb.user?.lastName || ''}`.trim() || 'Abonado';
      return {
        id: fb.id,
        dayName: DAY_NAMES_ES[fb.dayOfWeek] || '',
        startTime: fb.startTime,
        endTime: fb.endTime,
        clientName: fullName,
        clientPhone: fb.user?.phone || 'Sin teléfono',
      };
    });

  return {
    conflicts: {
      bookings: conflictingBookings,
      fixedBookings: conflictingFixedBookings,
    },
  };
}

// ============================================================================
// ADMIN: DATOS GENERALES DE CLASES Y MODALIDADES
// ============================================================================
export async function getAdminClassesData() {
  try {
    await requireAdmin();
    await requireTenantFeature('classes');

    const [plans, classes, courts, setting] = await Promise.all([
      prisma.classPlan.findMany({
        orderBy: [{ displayOrder: 'asc' }, { classesPerWeek: 'asc' }, { name: 'asc' }],
        include: {
          _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } },
        },
      }),
      prisma.clubClass.findMany({
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        include: {
          court: { select: { id: true, name: true, surface: true, isActive: true } },
          enrollments: {
            where: { status: 'ACTIVE' },
            orderBy: { enrolledAt: 'asc' },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  lastName: true,
                  phone: true,
                  dni: true,
                  category: true,
                },
              },
              plan: {
                select: {
                  id: true,
                  name: true,
                  classesPerWeek: true,
                  price: true,
                },
              },
            },
          },
        },
      }),
      prisma.court.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, surface: true },
      }),
      prisma.systemSetting.findFirst({
        where: { id: 1 },
        select: { classesEnabled: true },
      }),
    ]);

    return {
      success: true,
      data: {
        classesEnabled: setting?.classesEnabled ?? true,
        courts,
        plans: plans.map((p) => ({
          id: p.id,
          name: p.name,
          classesPerWeek: p.classesPerWeek,
          price: Number(p.price),
          description: p.description || '',
          displayOrder: p.displayOrder,
          isActive: p.isActive,
          activeEnrollmentsCount: p._count.enrollments,
        })),
        classes: classes.map((c) => ({
          id: c.id,
          courtId: c.courtId,
          courtName: c.court.name,
          courtSurface: c.court.surface,
          title: c.title,
          description: c.description || '',
          coachName: c.coachName || '',
          level: c.level || '',
          dayOfWeek: c.dayOfWeek,
          startTime: c.startTime,
          endTime: c.endTime,
          maxCapacity: c.maxCapacity,
          isActive: c.isActive,
          isEnrollmentOpen: c.isEnrollmentOpen,
          enrollments: c.enrollments.map((e) => ({
            id: e.id,
            userId: e.userId,
            planId: e.planId,
            planName: e.plan?.name || null,
            planClassesPerWeek: e.plan?.classesPerWeek || null,
            planPrice: e.plan ? Number(e.plan.price) : null,
            source: e.source,
            notes: e.notes || '',
            enrolledAt: e.enrolledAt.toISOString(),
            user: e.user,
          })),
        })),
      },
    };
  } catch (error: unknown) {
    console.error('Error in getAdminClassesData:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Error al cargar el módulo de clases.',
    };
  }
}

// ============================================================================
// ADMIN: MODALIDADES / TIPOS DE CLASE (1x semana, 2x semana, etc.)
// ============================================================================
export async function saveClassPlan(input: {
  id?: string;
  name: string;
  classesPerWeek: number;
  price: number;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
}) {
  try {
    await requireAdmin();
    await requireTenantFeature('classes');

    const parsed = classPlanSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Datos inválidos.' };
    }

    const data = parsed.data;
    if (data.id) {
      await prisma.classPlan.update({
        where: { id: data.id },
        data: {
          name: data.name,
          classesPerWeek: data.classesPerWeek,
          price: data.price,
          description: data.description || null,
          displayOrder: data.displayOrder ?? 0,
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
      });
    } else {
      await prisma.classPlan.create({
        data: {
          name: data.name,
          classesPerWeek: data.classesPerWeek,
          price: data.price,
          description: data.description || null,
          displayOrder: data.displayOrder ?? 0,
          isActive: data.isActive ?? true,
        },
      });
    }

    revalidateClassesPaths();
    return { success: true };
  } catch (error: unknown) {
    console.error('Error in saveClassPlan:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'No se pudo guardar la modalidad.',
    };
  }
}

export async function deleteClassPlan(planId: string) {
  try {
    await requireAdmin();
    await requireTenantFeature('classes');

    await prisma.classPlan.delete({ where: { id: planId } });
    revalidateClassesPaths();
    return { success: true };
  } catch (error: unknown) {
    console.error('Error in deleteClassPlan:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'No se pudo eliminar la modalidad.',
    };
  }
}

// ============================================================================
// ADMIN: CLASES EN GRILLA + DETECCIÓN Y DECISIÓN DE CONFLICTOS
// ============================================================================
export async function saveClubClass(input: {
  id?: string;
  courtId: string;
  title: string;
  description?: string;
  coachName?: string;
  level?: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  maxCapacity: number;
  isActive: boolean;
  isEnrollmentOpen: boolean;
  conflictDecisionMade?: boolean;
  cancelBookingIds?: string[];
  cancelFixedBookingIds?: string[];
}) {
  try {
    await requireAdmin();
    await requireTenantFeature('classes');

    const parsed = clubClassSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Datos de clase inválidos.' };
    }

    const data = parsed.data;
    if (data.startTime === data.endTime) {
      return { success: false, error: 'La hora de inicio y fin no pueden ser iguales.' };
    }

    const court = await prisma.court.findFirst({ where: { id: data.courtId } });
    if (!court) {
      return { success: false, error: 'Cancha no encontrada.' };
    }

    // Si la clase está activa, validar conflictos con otras clases y con turnos/abonos existentes
    if (data.isActive) {
      const check = await detectClassConflicts({
        courtId: data.courtId,
        dayOfWeek: data.dayOfWeek,
        startTime: data.startTime,
        endTime: data.endTime,
        excludeClassId: data.id,
      });

      if (check.classOverlapError) {
        return { success: false, error: check.classOverlapError };
      }

      const hasAnyConflict =
        check.conflicts.bookings.length > 0 || check.conflicts.fixedBookings.length > 0;

      if (hasAnyConflict && !input.conflictDecisionMade) {
        return {
          success: false,
          needsConflictDecision: true,
          conflicts: check.conflicts,
        };
      }
    }

    const cancelBookingIds = input.cancelBookingIds || [];
    const cancelFixedBookingIds = input.cancelFixedBookingIds || [];
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      let cancelledBookingsCount = 0;
      let cancelledFixedCount = 0;

      if (cancelBookingIds.length > 0) {
        const res = await tx.booking.updateMany({
          where: {
            id: { in: cancelBookingIds },
            courtId: data.courtId,
            startTime: { gte: now },
            status: { in: ['PENDING', 'CONFIRMED'] },
          },
          data: {
            status: 'CANCELLED',
            slotKey: null,
            description: `Anulado por asignación de clase: ${data.title}`,
          },
        });
        cancelledBookingsCount = res.count;
      }

      if (cancelFixedBookingIds.length > 0) {
        const resFb = await tx.fixedBooking.updateMany({
          where: {
            id: { in: cancelFixedBookingIds },
            courtId: data.courtId,
            isActive: true,
          },
          data: { isActive: false },
        });
        cancelledFixedCount = resFb.count;

        await tx.booking.updateMany({
          where: {
            fixedBookingId: { in: cancelFixedBookingIds },
            startTime: { gte: now },
            status: { not: 'CANCELLED' },
          },
          data: {
            status: 'CANCELLED',
            slotKey: null,
            description: `Turno fijo anulado por clase: ${data.title}`,
          },
        });
      }

      const classPayload = {
        courtId: data.courtId,
        title: data.title,
        description: data.description || null,
        coachName: data.coachName || null,
        level: data.level || null,
        dayOfWeek: data.dayOfWeek,
        startTime: data.startTime,
        endTime: data.endTime,
        maxCapacity: data.maxCapacity,
        isActive: data.isActive,
        isEnrollmentOpen: data.isEnrollmentOpen,
      };

      const saved = data.id
        ? await tx.clubClass.update({ where: { id: data.id }, data: classPayload })
        : await tx.clubClass.create({ data: classPayload });

      return { saved, cancelledBookingsCount, cancelledFixedCount };
    });

    revalidateClassesPaths();
    return {
      success: true,
      data: {
        id: result.saved.id,
        cancelledBookingsCount: result.cancelledBookingsCount,
        cancelledFixedCount: result.cancelledFixedCount,
      },
    };
  } catch (error: unknown) {
    console.error('Error in saveClubClass:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'No se pudo guardar la clase.',
    };
  }
}

export async function toggleClubClassFlags(
  classId: string,
  patch: { isActive?: boolean; isEnrollmentOpen?: boolean; maxCapacity?: number }
) {
  try {
    await requireAdmin();
    await requireTenantFeature('classes');

    const current = await prisma.clubClass.findFirst({ where: { id: classId } });
    if (!current) {
      return { success: false, error: 'Clase no encontrada.' };
    }

    // Si reactiva una clase que estaba pausada, verificar conflictos
    if (patch.isActive === true && !current.isActive) {
      const check = await detectClassConflicts({
        courtId: current.courtId,
        dayOfWeek: current.dayOfWeek,
        startTime: current.startTime,
        endTime: current.endTime,
        excludeClassId: current.id,
      });

      if (check.classOverlapError) {
        return { success: false, error: check.classOverlapError };
      }

      if (check.conflicts.bookings.length > 0 || check.conflicts.fixedBookings.length > 0) {
        return {
          success: false,
          needsConflictDecision: true,
          conflicts: check.conflicts,
          error: 'Hay turnos o abonos fijos en conflicto. Editá la clase para decidir si anularlos.',
        };
      }
    }

    await prisma.clubClass.update({
      where: { id: classId },
      data: {
        ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
        ...(patch.isEnrollmentOpen !== undefined ? { isEnrollmentOpen: patch.isEnrollmentOpen } : {}),
        ...(patch.maxCapacity !== undefined ? { maxCapacity: Math.max(1, Math.min(50, patch.maxCapacity)) } : {}),
      },
    });

    revalidateClassesPaths();
    return { success: true };
  } catch (error: unknown) {
    console.error('Error in toggleClubClassFlags:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Error al actualizar estado de la clase.',
    };
  }
}

export async function deleteClubClass(classId: string) {
  try {
    await requireAdmin();
    await requireTenantFeature('classes');

    await prisma.clubClass.delete({ where: { id: classId } });
    revalidateClassesPaths();
    return { success: true };
  } catch (error: unknown) {
    console.error('Error in deleteClubClass:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'No se pudo eliminar la clase.',
    };
  }
}

// ============================================================================
// ADMIN: CARGA Y BAJA DE ALUMNOS EN CLASES
// ============================================================================
export async function enrollStudentByAdmin(input: {
  classId: string;
  userId: string;
  planId?: string | null;
  notes?: string;
}) {
  try {
    await requireAdmin();
    await requireTenantFeature('classes');

    const user = await prisma.user.findFirst({ where: { id: input.userId } });
    if (!user) return { success: false, error: 'Usuario no encontrado.' };

    if (input.planId) {
      const plan = await prisma.classPlan.findFirst({ where: { id: input.planId } });
      if (!plan) return { success: false, error: 'Modalidad seleccionada no encontrada.' };
    }

    await prisma.$transaction(
      async (tx) => {
        const clubClass = await tx.clubClass.findFirst({ where: { id: input.classId } });
        if (!clubClass) throw new Error('CLASS_NOT_FOUND');

        const existing = await tx.classEnrollment.findFirst({
          where: { classId: input.classId, userId: input.userId },
        });

        if (existing?.status === 'ACTIVE') {
          throw new Error('ALREADY_ENROLLED');
        }

        const activeCount = await tx.classEnrollment.count({
          where: { classId: input.classId, status: 'ACTIVE' },
        });

        if (activeCount >= clubClass.maxCapacity) {
          throw new Error('CLASS_FULL');
        }

        if (existing) {
          await tx.classEnrollment.update({
            where: { id: existing.id },
            data: {
              status: 'ACTIVE',
              source: 'ADMIN',
              planId: input.planId ?? null,
              notes: input.notes?.trim() || null,
              enrolledAt: new Date(),
              cancelledAt: null,
            },
          });
        } else {
          await tx.classEnrollment.create({
            data: {
              classId: input.classId,
              userId: input.userId,
              planId: input.planId ?? null,
              status: 'ACTIVE',
              source: 'ADMIN',
              notes: input.notes?.trim() || null,
            },
          });
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    revalidateClassesPaths();
    return { success: true };
  } catch (error: unknown) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'CLASS_NOT_FOUND') return { success: false, error: 'Clase no encontrada.' };
    if (code === 'ALREADY_ENROLLED') return { success: false, error: 'El alumno ya está inscripto en esta clase.' };
    if (code === 'CLASS_FULL') {
      return {
        success: false,
        error: 'Cupo completo. Ampliá la capacidad de la clase si querés agregar otro alumno.',
      };
    }
    console.error('Error in enrollStudentByAdmin:', error);
    return { success: false, error: 'No se pudo inscribir al alumno.' };
  }
}

export async function removeStudentEnrollmentByAdmin(enrollmentId: string) {
  try {
    await requireAdmin();
    await requireTenantFeature('classes');

    await prisma.classEnrollment.update({
      where: { id: enrollmentId },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
      },
    });

    revalidateClassesPaths();
    return { success: true };
  } catch (error: unknown) {
    console.error('Error in removeStudentEnrollmentByAdmin:', error);
    return { success: false, error: 'No se pudo dar de baja al alumno.' };
  }
}

export async function updateEnrollmentPlanByAdmin(enrollmentId: string, planId: string | null) {
  try {
    await requireAdmin();
    await requireTenantFeature('classes');

    await prisma.classEnrollment.update({
      where: { id: enrollmentId },
      data: { planId: planId || null },
    });

    revalidateClassesPaths();
    return { success: true };
  } catch (error: unknown) {
    console.error('Error in updateEnrollmentPlanByAdmin:', error);
    return { success: false, error: 'No se pudo actualizar la modalidad del alumno.' };
  }
}

// ============================================================================
// PWA: VISTA DE CLASES, INSCRIPCIÓN POR MODALIDAD Y BAJA (SOLO LOGUEADOS)
// ============================================================================
export async function getPublicClassesData() {
  try {
    const enabled = await isClassesModuleActive();
    if (!enabled) {
      return { success: false, error: 'El módulo de clases no está habilitado.' };
    }

    const session = await getUserSession();
    if (!session) {
      return { success: false, requiresAuth: true, error: 'Debés iniciar sesión para acceder a Clases.' };
    }

    const [plans, classes, myEnrollments] = await Promise.all([
      prisma.classPlan.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: 'asc' }, { classesPerWeek: 'asc' }, { price: 'asc' }],
      }),
      prisma.clubClass.findMany({
        where: { isActive: true },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        include: {
          court: { select: { id: true, name: true, surface: true } },
          _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } },
        },
      }),
      prisma.classEnrollment.findMany({
        where: { userId: session.id, status: 'ACTIVE' },
        include: {
          plan: true,
          clubClass: {
            include: {
              court: { select: { id: true, name: true, surface: true } },
              _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } },
            },
          },
        },
        orderBy: { enrolledAt: 'asc' },
      }),
    ]);

    const enrollmentByClassId = new Map(myEnrollments.map((e) => [e.classId, e]));

    return {
      success: true,
      data: {
        plans: plans.map((p) => ({
          id: p.id,
          name: p.name,
          classesPerWeek: p.classesPerWeek,
          price: Number(p.price),
          description: p.description || '',
        })),
        classes: classes.map((c) => {
          const enrolledCount = c._count.enrollments;
          const freeSpots = Math.max(0, c.maxCapacity - enrolledCount);
          const myEnr = enrollmentByClassId.get(c.id);
          return {
            id: c.id,
            title: c.title,
            description: c.description || '',
            coachName: c.coachName || '',
            level: c.level || '',
            courtName: c.court.name,
            courtSurface: c.court.surface,
            dayOfWeek: c.dayOfWeek,
            startTime: c.startTime,
            endTime: c.endTime,
            maxCapacity: c.maxCapacity,
            enrolledCount,
            freeSpots,
            isEnrollmentOpen: c.isEnrollmentOpen,
            isUserEnrolled: Boolean(myEnr),
            userEnrollmentId: myEnr?.id || null,
          };
        }),
        myEnrollments: myEnrollments
          .filter((e) => e.clubClass.isActive)
          .map((e) => ({
            id: e.id,
            classId: e.classId,
            enrolledAt: e.enrolledAt.toISOString(),
            plan: e.plan
              ? {
                  id: e.plan.id,
                  name: e.plan.name,
                  classesPerWeek: e.plan.classesPerWeek,
                  price: Number(e.plan.price),
                }
              : null,
            clubClass: {
              id: e.clubClass.id,
              title: e.clubClass.title,
              coachName: e.clubClass.coachName || '',
              level: e.clubClass.level || '',
              courtName: e.clubClass.court.name,
              dayOfWeek: e.clubClass.dayOfWeek,
              startTime: e.clubClass.startTime,
              endTime: e.clubClass.endTime,
              maxCapacity: e.clubClass.maxCapacity,
              enrolledCount: e.clubClass._count.enrollments,
            },
          })),
      },
    };
  } catch (error: unknown) {
    console.error('Error in getPublicClassesData:', error);
    return { success: false, error: 'Error al cargar las clases.' };
  }
}

export async function enrollInClassesPWA(input: {
  planId: string | null;
  classIds: string[];
}) {
  try {
    const enabled = await isClassesModuleActive();
    if (!enabled) {
      return { success: false, error: 'El módulo de clases no está habilitado.' };
    }

    const session = await getUserSession();
    if (!session) {
      return { success: false, requiresAuth: true, error: 'Debés iniciar sesión para inscribirte.' };
    }

    const uniqueClassIds = Array.from(new Set(input.classIds.filter(Boolean)));
    if (uniqueClassIds.length === 0) {
      return { success: false, error: 'Seleccioná al menos una clase.' };
    }

    let selectedPlan: { id: string; classesPerWeek: number; name: string } | null = null;
    if (input.planId) {
      const plan = await prisma.classPlan.findFirst({
        where: { id: input.planId, isActive: true },
        select: { id: true, classesPerWeek: true, name: true },
      });
      if (!plan) {
        return { success: false, error: 'La modalidad seleccionada no está disponible.' };
      }
      selectedPlan = plan;
      if (uniqueClassIds.length > plan.classesPerWeek) {
        return {
          success: false,
          error: `La modalidad "${plan.name}" permite hasta ${plan.classesPerWeek} clase(s) por semana.`,
        };
      }
    }

    await prisma.$transaction(
      async (tx) => {
        for (const classId of uniqueClassIds) {
          const clubClass = await tx.clubClass.findFirst({ where: { id: classId } });
          if (!clubClass || !clubClass.isActive) {
            throw new Error('CLASS_UNAVAILABLE');
          }
          if (!clubClass.isEnrollmentOpen) {
            throw new Error(`CLASS_CLOSED:${clubClass.title}`);
          }

          const existing = await tx.classEnrollment.findFirst({
            where: { classId, userId: session.id },
          });

          if (existing?.status === 'ACTIVE') {
            throw new Error(`ALREADY_ENROLLED:${clubClass.title}`);
          }

          const activeCount = await tx.classEnrollment.count({
            where: { classId, status: 'ACTIVE' },
          });

          if (activeCount >= clubClass.maxCapacity) {
            throw new Error(`CLASS_FULL:${clubClass.title}`);
          }

          if (existing) {
            await tx.classEnrollment.update({
              where: { id: existing.id },
              data: {
                status: 'ACTIVE',
                source: 'PWA',
                planId: selectedPlan?.id ?? null,
                enrolledAt: new Date(),
                cancelledAt: null,
              },
            });
          } else {
            await tx.classEnrollment.create({
              data: {
                classId,
                userId: session.id,
                planId: selectedPlan?.id ?? null,
                status: 'ACTIVE',
                source: 'PWA',
              },
            });
          }
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    revalidateClassesPaths();
    return { success: true };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'CLASS_UNAVAILABLE') {
      return { success: false, error: 'Una de las clases seleccionadas ya no está disponible.' };
    }
    if (msg.startsWith('CLASS_CLOSED:')) {
      return { success: false, error: `La inscripción está cerrada para "${msg.split(':')[1]}".` };
    }
    if (msg.startsWith('ALREADY_ENROLLED:')) {
      return { success: false, error: `Ya estás inscripto en "${msg.split(':')[1]}".` };
    }
    if (msg.startsWith('CLASS_FULL:')) {
      return { success: false, error: `Ya no quedan cupos libres en "${msg.split(':')[1]}".` };
    }
    console.error('Error in enrollInClassesPWA:', error);
    return { success: false, error: 'No se pudo completar la inscripción.' };
  }
}

export async function leaveClassPWA(enrollmentId: string) {
  try {
    const session = await getUserSession();
    if (!session) {
      return { success: false, requiresAuth: true, error: 'Debés iniciar sesión.' };
    }

    const enrollment = await prisma.classEnrollment.findFirst({
      where: { id: enrollmentId, userId: session.id, status: 'ACTIVE' },
    });

    if (!enrollment) {
      return { success: false, error: 'Inscripción no encontrada.' };
    }

    await prisma.classEnrollment.update({
      where: { id: enrollment.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
      },
    });

    revalidateClassesPaths();
    return { success: true };
  } catch (error: unknown) {
    console.error('Error in leaveClassPWA:', error);
    return { success: false, error: 'No se pudo procesar la baja.' };
  }
}
