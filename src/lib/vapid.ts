import webpush from 'web-push';
import { prisma } from '@/lib/prisma';
import { resolveTenantContext } from '@/lib/tenant-context';

export type VapidKeys = { publicKey: string; privateKey: string; subject: string };

const cachedVapidKeysByTenant = new Map<string, VapidKeys>();

/**
 * Obtiene las llaves VAPID del entorno o de la base de datos (tabla Setting, por tenant).
 * Si no existen, las genera automáticamente con webpush y las persiste por tenant
 * para que funcionen de inmediato en cualquier dispositivo sin requerir configuración manual.
 */
export async function getOrGenerateVapidKeys(): Promise<VapidKeys> {
  const subject = process.env.NEXT_PUBLIC_VAPID_SUBJECT || 'mailto:admin@onlypadel.nanoapps.ar';
  const envPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();

  if (envPublic && envPrivate) {
    const keys: VapidKeys = { publicKey: envPublic, privateKey: envPrivate, subject };
    try {
      webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
    } catch {}
    return keys;
  }

  let cacheKey = 'default';
  try {
    const tenant = await resolveTenantContext();
    cacheKey = tenant.id;
  } catch {
    cacheKey = 'default';
  }

  const cached = cachedVapidKeysByTenant.get(cacheKey);
  if (cached) {
    return cached;
  }

  // Buscar en la tabla Setting (filtrada automáticamente por tenant)
  try {
    const settings = await prisma.setting.findMany({
      where: {
        key: { in: ['vapid_public_key', 'vapid_private_key'] },
      },
    });

    const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));

    if (map['vapid_public_key'] && map['vapid_private_key']) {
      const keys: VapidKeys = {
        publicKey: map['vapid_public_key'],
        privateKey: map['vapid_private_key'],
        subject,
      };
      cachedVapidKeysByTenant.set(cacheKey, keys);
      try {
        webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
      } catch {}
      return keys;
    }

    // Si no existen en DB para este tenant, generamos un par VAPID estándar nuevo
    const newKeys = webpush.generateVAPIDKeys();

    await prisma.setting.createMany({
      data: [
        { key: 'vapid_public_key', value: newKeys.publicKey },
        { key: 'vapid_private_key', value: newKeys.privateKey },
      ],
    }).catch(() => {});

    const keys: VapidKeys = {
      publicKey: newKeys.publicKey,
      privateKey: newKeys.privateKey,
      subject,
    };
    cachedVapidKeysByTenant.set(cacheKey, keys);

    try {
      webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
    } catch {}

    return keys;
  } catch (error) {
    console.error('Error obteniendo o generando llaves VAPID:', error);
    const fallbackKeys = webpush.generateVAPIDKeys();
    const keys: VapidKeys = {
      publicKey: fallbackKeys.publicKey,
      privateKey: fallbackKeys.privateKey,
      subject,
    };
    cachedVapidKeysByTenant.set(cacheKey, keys);
    return keys;
  }
}

export async function getVapidPublicKey(): Promise<string> {
  const keys = await getOrGenerateVapidKeys();
  return keys.publicKey;
}
