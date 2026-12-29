'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/admin-auth';
import { getAdminCalendarData } from '@/actions/admin-calendar';
import { getTenantBranding } from '@/lib/branding';

export interface PosterCourtSlots {
  courtId: string;
  courtName: string;
  price: number;
  slots: {
    time: string;
    endTime: string;
    isReleased: boolean;
  }[];
}

export interface FreeSlotsPosterPayload {
  dateStr: string;
  courts: PosterCourtSlots[];
  branding: {
    clubName: string;
    clubLogo: string;
    sportEmoji: string;
    primaryColor: string;
    primaryForeground: string;
    secondaryColor: string;
    bgImage: string;
    whatsappPhone: string;
    bookingUrl: string;
    instagramHandle: string;
    clubAddress: string;
  };
}

export async function getFreeSlotsPosterData(
  dateStr: string
): Promise<{ success: true; data: FreeSlotsPosterPayload } | { success: false; error: string }> {
  try {
    await requireAdmin();

    const [calendarRes, branding, systemSetting, reqHeaders] = await Promise.all([
      getAdminCalendarData('ALL', dateStr),
      getTenantBranding(),
      prisma.systemSetting.findFirst({
        where: { id: 1 },
        select: { contactPhone: true, apiPhone: true, reservationFee: true },
      }),
      headers(),
    ]);

    if (!calendarRes.success || !calendarRes.data) {
      return { success: false, error: calendarRes.error || 'No se pudieron obtener los turnos libres.' };
    }

    const host = (reqHeaders.get('x-forwarded-host') || reqHeaders.get('host') || '')
      .split(',')[0]
      .trim();

    const defaultPrice = Number(systemSetting?.reservationFee || 0);
    const courts: PosterCourtSlots[] = calendarRes.data.map((entry) => ({
      courtId: entry.court.id,
      courtName: entry.court.name,
      price: defaultPrice,
      slots: (entry.slots || [])
        .filter((s) => s.status === 'FREE')
        .map((s) => ({
          time: s.time,
          endTime: s.endTime,
          isReleased: Boolean(s.isReleased),
        })),
    }));

    const rawPhone = (systemSetting?.apiPhone || systemSetting?.contactPhone || '').trim();

    return {
      success: true,
      data: {
        dateStr,
        courts,
        branding: {
          clubName: branding.clubName,
          clubLogo: branding.clubLogo || branding.pwaIconUrl || '',
          sportEmoji: branding.sportEmoji || '🎾',
          primaryColor: branding.primaryColor || '#10b981',
          primaryForeground: branding.primaryForeground || '#ffffff',
          secondaryColor: branding.secondaryColor || '#0ea5e9',
          bgImage: branding.appBgImage || branding.loginBgImage || branding.splashBgImage || '',
          whatsappPhone: rawPhone,
          bookingUrl: host || 'onlypadel.nanoapps.ar',
          instagramHandle: branding.instagramHandle || '',
          clubAddress: branding.clubAddress || '',
        },
      },
    };
  } catch (error) {
    console.error('Error getFreeSlotsPosterData:', error);
    return { success: false, error: 'Error al cargar los turnos libres para la placa.' };
  }
}

export async function savePosterSocialInfo(input: { instagramHandle: string; clubAddress: string }) {
  try {
    await requireAdmin();
    const cleanIg = input.instagramHandle.trim().replace(/^@+/, '');
    const normalizedIg = cleanIg ? `@${cleanIg}` : '';
    const cleanAddr = input.clubAddress.trim();

    for (const entry of [
      { key: 'instagram_handle', value: normalizedIg },
      { key: 'club_address', value: cleanAddr },
    ]) {
      const existing = await prisma.setting.findFirst({ where: { key: entry.key } });
      if (existing) {
        await prisma.setting.update({ where: { id: existing.id }, data: { value: entry.value } });
      } else {
        await prisma.setting.create({ data: { key: entry.key, value: entry.value } });
      }
    }

    revalidatePath('/admin/settings');
    return { success: true, instagramHandle: normalizedIg, clubAddress: cleanAddr };
  } catch (error) {
    console.error('Error savePosterSocialInfo:', error);
    return { success: false, error: 'No se pudieron guardar los datos del club.' };
  }
}
