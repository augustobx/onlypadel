import webpush from 'web-push';
import { prisma } from '@/lib/prisma';
import { requireTenantFeature } from '@/lib/features';
import { getOrGenerateVapidKeys } from '@/lib/vapid';
import { getTenantBranding } from '@/lib/branding';

async function getNotificationIcon() {
  try {
    const branding = await getTenantBranding();
    return branding.pwaIconUrl || branding.clubLogo || '/globe_192.png';
  } catch {
    return '/globe_192.png';
  }
}

export async function sendAdminPushNotification(title: string, body: string, url: string = '/admin/dashboard') {
  await requireTenantFeature('push').catch(() => {});

  try {
    const keys = await getOrGenerateVapidKeys();
    if (!keys.publicKey || !keys.privateKey) {
      console.warn('VAPID keys could not be obtained, skipping push notification');
      return;
    }

    const subscriptions = await prisma.pushSubscription.findMany({
      where: {
        user: {
          role: 'ADMIN',
          isActive: true,
        },
      },
    });
    if (!subscriptions || subscriptions.length === 0) {
      return;
    }

    const icon = await getNotificationIcon();
    const payload = JSON.stringify({ title, body, url, icon });
    const options = {
      vapidDetails: {
        subject: keys.subject,
        publicKey: keys.publicKey,
        privateKey: keys.privateKey,
      },
    };

    const promises = subscriptions.map(async (sub) => {
      const pushSub = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
      };

      try {
        await webpush.sendNotification(pushSub, payload, options);
      } catch (error: unknown) {
        const statusCode = (error as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
        } else {
          console.error('Error sending push notification:', error);
        }
      }
    });

    await Promise.allSettled(promises);
  } catch (error) {
    console.error('Failed to send admin push notifications', error);
  }
}

export async function sendTestAdminPush(userId: string, endpoint?: string) {
  const keys = await getOrGenerateVapidKeys();
  if (!keys.publicKey || !keys.privateKey) {
    return { sent: 0, error: 'Claves VAPID no disponibles' };
  }

  const subscriptions = await prisma.pushSubscription.findMany({
    where: {
      userId,
      ...(endpoint ? { endpoint } : {}),
      user: {
        role: 'ADMIN',
        isActive: true,
      },
    },
  });

  if (subscriptions.length === 0) {
    return { sent: 0, error: 'Este dispositivo todavía no tiene notificaciones activas.' };
  }

  const icon = await getNotificationIcon();
  let clubName = 'Panel Admin';
  try {
    const branding = await getTenantBranding();
    clubName = branding.clubName || clubName;
  } catch {}

  const payload = JSON.stringify({
    title: `✅ ${clubName} · Notificaciones Activas`,
    body: 'Vas a recibir alertas instantáneas de nuevas reservas, liberaciones y torneos en este dispositivo.',
    url: '/admin/dashboard',
    icon,
    tag: 'onlypadel-admin-test',
  });

  const options = {
    vapidDetails: {
      subject: keys.subject,
      publicKey: keys.publicKey,
      privateKey: keys.privateKey,
    },
  };

  let sent = 0;
  for (const sub of subscriptions) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        payload,
        options
      );
      sent++;
    } catch (error: unknown) {
      const statusCode = (error as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
      } else {
        console.error('Error sending test push:', error);
      }
    }
  }

  return { sent, error: sent === 0 ? 'No se pudo entregar la notificación. Probá reactivarlas.' : null };
}

export async function sendUserPushNotification(
  userId: string,
  title: string,
  body: string,
  url: string = '/'
) {
  await requireTenantFeature('push').catch(() => {});

  try {
    const keys = await getOrGenerateVapidKeys();
    if (!keys.publicKey || !keys.privateKey) {
      console.warn('VAPID keys could not be obtained, skipping user push notification');
      return;
    }

    const subscriptions = await prisma.pushSubscription.findMany({
      where: {
        userId,
        user: {
          isActive: true,
        },
      },
    });

    if (!subscriptions.length) return;

    const icon = await getNotificationIcon();
    const payload = JSON.stringify({ title, body, url, icon });
    const options = {
      vapidDetails: {
        subject: keys.subject,
        publicKey: keys.publicKey,
        privateKey: keys.privateKey,
      },
    };

    await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            payload,
            options
          );
        } catch (error: unknown) {
          const statusCode = (error as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
          } else {
            console.error('Error sending user push notification:', error);
          }
        }
      })
    );
  } catch (error) {
    console.error('Failed to send user push notification', error);
  }
}
