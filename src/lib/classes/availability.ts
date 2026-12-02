import 'server-only';

import { prisma } from '@/lib/prisma';
import { hasTenantFeature } from '@/lib/features';
import { doesDateTimeOverlapClass, getArgentinaParts } from '@/lib/classes/schedule';

type ClassReader = Pick<typeof prisma, 'clubClass' | 'systemSetting'>;

export async function isClassesModuleActive(client: ClassReader = prisma): Promise<boolean> {
  const [featureEnabled, setting] = await Promise.all([
    hasTenantFeature('classes').catch(() => false),
    client.systemSetting.findFirst({
      where: { id: 1 },
      select: { classesEnabled: true },
    }),
  ]);
  return featureEnabled && (setting?.classesEnabled ?? true);
}

export async function getActiveClubClassesForCourtDay(
  courtId: string,
  dayOfWeek: number,
  client: ClassReader = prisma
) {
  if (!(await isClassesModuleActive(client))) return [];

  return client.clubClass.findMany({
    where: {
      courtId,
      dayOfWeek,
      isActive: true,
    },
    include: {
      _count: {
        select: { enrollments: { where: { status: 'ACTIVE' } } },
      },
    },
    orderBy: { startTime: 'asc' },
  });
}

export async function findOverlappingClubClass(
  courtId: string,
  startTime: Date,
  endTime: Date,
  client: ClassReader = prisma
) {
  if (!(await isClassesModuleActive(client))) return null;

  const { dayOfWeek } = getArgentinaParts(startTime);
  const prevDay = (dayOfWeek + 6) % 7;

  const candidateClasses = await client.clubClass.findMany({
    where: {
      courtId,
      isActive: true,
      dayOfWeek: { in: [dayOfWeek, prevDay] },
    },
    select: {
      id: true,
      title: true,
      coachName: true,
      dayOfWeek: true,
      startTime: true,
      endTime: true,
    },
  });

  return candidateClasses.find((cls) => doesDateTimeOverlapClass(startTime, endTime, cls)) || null;
}
