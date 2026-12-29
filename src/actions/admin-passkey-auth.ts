'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { server } from '@passwordless-id/webauthn';
import type {
  AuthenticationJSON,
  ExtendedAuthenticatorTransport,
  NamedAlgo,
  RegistrationJSON,
} from '@passwordless-id/webauthn';
import { platformPrisma } from '@/lib/prisma-core';
import { createAdminSession, getAdminSession } from '@/lib/admin-auth';
import {
  normalizeHostname,
  resolveTenantContext,
  TenantResolutionError,
} from '@/lib/tenant-context';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

const ALLOWED_TRANSPORTS = new Set([
  'ble',
  'hybrid',
  'internal',
  'nfc',
  'smart-card',
  'usb',
] as const);

function parseTransports(value: unknown): ExtendedAuthenticatorTransport[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is ExtendedAuthenticatorTransport =>
      typeof item === 'string' &&
      ALLOWED_TRANSPORTS.has(item as ExtendedAuthenticatorTransport)
  );
}

async function getAdminWebAuthnContext() {
  const tenant = await resolveTenantContext();
  const headerStore = await headers();

  const rawHost = (
    headerStore.get('x-forwarded-host')?.split(',')[0] ||
    headerStore.get('host') ||
    tenant.hostname
  ).trim();

  const rpId = normalizeHostname(rawHost);
  if (!rpId) throw new Error('PASSKEY_HOST_NOT_AVAILABLE');

  const originHeader = headerStore.get('origin');
  if (originHeader) {
    try {
      const parsedOrigin = new URL(originHeader);
      if (normalizeHostname(parsedOrigin.host) === rpId) {
        return {
          tenant,
          rpId,
          origin: `${parsedOrigin.protocol}//${parsedOrigin.host}`,
        };
      }
    } catch {
      // Fall through to proxy-derived origin.
    }
  }

  const forwardedProto = headerStore.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const protocol = forwardedProto || (process.env.NODE_ENV === 'production' ? 'https' : 'http');

  return {
    tenant,
    rpId,
    origin: `${protocol}://${rawHost}`,
  };
}

async function clearExpiredChallenges(tenantId: string) {
  await platformPrisma.passkeyChallenge.deleteMany({
    where: {
      tenantId,
      expiresAt: { lte: new Date() },
    },
  });
}

async function consumeAdminChallenge(
  challengeId: string,
  tenantId: string,
  kind: 'ADMIN_REGISTRATION' | 'ADMIN_AUTHENTICATION'
) {
  const challenge = await platformPrisma.passkeyChallenge.findFirst({
    where: {
      id: challengeId,
      tenantId,
      kind,
    },
  });

  if (!challenge || challenge.expiresAt <= new Date()) {
    if (challenge) {
      await platformPrisma.passkeyChallenge.deleteMany({
        where: { id: challenge.id, tenantId },
      });
    }
    return null;
  }

  // One-time challenge: consume before verification to prevent replay.
  await platformPrisma.passkeyChallenge.deleteMany({
    where: { id: challenge.id, tenantId },
  });

  return challenge;
}

export async function getAdminPasskeyPromptState() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return { authenticated: false as const, hasPasskey: false as const, count: 0 };
    }

    const count = await platformPrisma.userPasskey.count({
      where: { tenantId: session.tenantId, userId: session.userId },
    });

    return {
      authenticated: true as const,
      hasPasskey: count > 0,
      count,
    };
  } catch (error) {
    console.error('Admin passkey prompt state error:', error);
    return { authenticated: false as const, hasPasskey: false as const, count: 0 };
  }
}

export async function getAdminPasskeys() {
  const session = await getAdminSession();
  if (!session) return [];

  const passkeys = await platformPrisma.userPasskey.findMany({
    where: { tenantId: session.tenantId, userId: session.userId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      authenticatorName: true,
      createdAt: true,
      lastUsedAt: true,
    },
  });

  return passkeys.map((passkey) => ({
    id: passkey.id,
    authenticatorName: passkey.authenticatorName || 'Passkey Admin',
    createdAt: passkey.createdAt.toISOString(),
    lastUsedAt: passkey.lastUsedAt?.toISOString() || null,
  }));
}

export async function beginAdminPasskeyRegistration() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return { success: false as const, error: 'Iniciá sesión como administrador para activar la biometría.' };
    }

    const { tenant, rpId, origin } = await getAdminWebAuthnContext();
    if (tenant.id !== session.tenantId) {
      return { success: false as const, error: 'Sesión administrativa no válida para este club.' };
    }

    const user = await platformPrisma.user.findFirst({
      where: { id: session.userId, tenantId: tenant.id, role: 'ADMIN', isActive: true },
      select: {
        id: true,
        name: true,
        lastName: true,
        email: true,
        dni: true,
      },
    });

    if (!user) {
      return { success: false as const, error: 'No se encontró una cuenta de administrador activa.' };
    }

    await clearExpiredChallenges(tenant.id);
    const challenge = server.randomChallenge();
    const record = await platformPrisma.passkeyChallenge.create({
      data: {
        tenantId: tenant.id,
        userId: user.id,
        kind: 'ADMIN_REGISTRATION',
        challenge,
        origin,
        rpId,
        expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
      },
    });

    const baseName = [user.name, user.lastName].filter(Boolean).join(' ').trim() || 'Administrador';
    const displayName = `${baseName} (Admin)`;
    const accountName = user.email || user.name || user.dni || user.id;

    return {
      success: true as const,
      challengeId: record.id,
      challenge,
      rpId,
      user: {
        id: user.id,
        name: accountName,
        displayName,
      },
    };
  } catch (error) {
    console.error('Admin passkey registration start error:', error);
    return { success: false as const, error: 'No se pudo iniciar la activación biométrica.' };
  }
}

export async function finishAdminPasskeyRegistration(
  challengeId: string,
  registration: RegistrationJSON
) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return { success: false as const, error: 'Tu sesión venció. Iniciá sesión nuevamente.' };
    }

    const { tenant } = await getAdminWebAuthnContext();
    if (tenant.id !== session.tenantId) {
      return { success: false as const, error: 'Sesión administrativa inválida.' };
    }

    const challenge = await consumeAdminChallenge(challengeId, tenant.id, 'ADMIN_REGISTRATION');
    if (!challenge || challenge.userId !== session.userId) {
      return { success: false as const, error: 'La solicitud venció. Intentá nuevamente.' };
    }

    if (registration.user?.id !== session.userId) {
      return { success: false as const, error: 'La credencial no corresponde a tu cuenta admin.' };
    }

    const verified = await server.verifyRegistration(registration, {
      challenge: challenge.challenge,
      origin: challenge.origin,
      domain: challenge.rpId,
      userVerified: true,
    });

    if (verified.user.id !== session.userId || !verified.userVerified) {
      return { success: false as const, error: 'No se pudo verificar la identidad del dispositivo.' };
    }

    const existing = await platformPrisma.userPasskey.findFirst({
      where: {
        tenantId: tenant.id,
        credentialId: verified.credential.id,
      },
      select: { id: true, userId: true },
    });

    if (existing && existing.userId !== session.userId) {
      return { success: false as const, error: 'Esta passkey ya pertenece a otra cuenta.' };
    }

    const data = {
      publicKey: verified.credential.publicKey,
      algorithm: verified.credential.algorithm,
      transports: verified.credential.transports,
      counter: BigInt(verified.authenticator.counter || 0),
      authenticatorName: verified.authenticator.name || 'Passkey Admin',
    };

    if (existing) {
      await platformPrisma.userPasskey.update({
        where: { id: existing.id },
        data,
      });
    } else {
      await platformPrisma.userPasskey.create({
        data: {
          tenantId: tenant.id,
          userId: session.userId,
          credentialId: verified.credential.id,
          ...data,
        },
      });
    }

    revalidatePath('/admin/settings');
    revalidatePath('/admin/m/mas');
    return { success: true as const };
  } catch (error) {
    console.error('Admin passkey registration finish error:', error);
    return { success: false as const, error: 'No se pudo registrar la passkey. Intentá nuevamente.' };
  }
}

export async function removeAdminPasskey(passkeyId: string) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return { success: false as const, error: 'Tu sesión venció.' };
    }

    const result = await platformPrisma.userPasskey.deleteMany({
      where: {
        id: passkeyId,
        tenantId: session.tenantId,
        userId: session.userId,
      },
    });

    if (!result.count) {
      return { success: false as const, error: 'No se encontró esa passkey.' };
    }

    revalidatePath('/admin/settings');
    revalidatePath('/admin/m/mas');
    return { success: true as const };
  } catch (error) {
    console.error('Admin passkey remove error:', error);
    return { success: false as const, error: 'No se pudo eliminar la passkey.' };
  }
}

export async function beginAdminPasskeyAuthentication() {
  try {
    const { tenant, rpId, origin } = await getAdminWebAuthnContext();
    const adminPasskeys = await platformPrisma.userPasskey.findMany({
      where: {
        tenantId: tenant.id,
        user: { role: 'ADMIN', isActive: true },
      },
      select: {
        credentialId: true,
        transports: true,
      },
    });

    if (!adminPasskeys.length) {
      return {
        success: false as const,
        suspended: false as const,
        error: 'Todavía no activaste biometría para el panel admin. Ingresá con tu clave y activala desde Configuración o el menú Más.',
      };
    }

    await clearExpiredChallenges(tenant.id);
    const challenge = server.randomChallenge();
    const record = await platformPrisma.passkeyChallenge.create({
      data: {
        tenantId: tenant.id,
        kind: 'ADMIN_AUTHENTICATION',
        challenge,
        origin,
        rpId,
        expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
      },
    });

    return {
      success: true as const,
      challengeId: record.id,
      challenge,
      rpId,
      allowCredentials: adminPasskeys.map((p) => ({
        id: p.credentialId,
        transports: parseTransports(p.transports),
      })),
    };
  } catch (error) {
    if (error instanceof TenantResolutionError && error.message === 'TENANT_SUSPENDED') {
      return {
        success: false as const,
        suspended: true as const,
        error: 'La membresía del club se encuentra suspendida.',
      };
    }
    console.error('Admin passkey authentication start error:', error);
    return {
      success: false as const,
      suspended: false as const,
      error: 'No se pudo iniciar el ingreso biométrico.',
    };
  }
}

export async function finishAdminPasskeyAuthentication(
  challengeId: string,
  authentication: AuthenticationJSON
) {
  try {
    const { tenant } = await getAdminWebAuthnContext();
    const challenge = await consumeAdminChallenge(challengeId, tenant.id, 'ADMIN_AUTHENTICATION');

    if (!challenge) {
      return {
        success: false as const,
        suspended: false as const,
        error: 'La solicitud venció. Intentá nuevamente.',
      };
    }

    const passkey = await platformPrisma.userPasskey.findFirst({
      where: {
        tenantId: tenant.id,
        credentialId: authentication.id,
      },
      include: { user: true },
    });

    if (!passkey || !passkey.user.isActive || passkey.user.role !== 'ADMIN') {
      return {
        success: false as const,
        suspended: false as const,
        error: 'Esta passkey no corresponde a una cuenta de administrador activa.',
      };
    }

    const verified = await server.verifyAuthentication(
      authentication,
      {
        id: passkey.credentialId,
        publicKey: passkey.publicKey,
        algorithm: passkey.algorithm as NamedAlgo,
        transports: parseTransports(passkey.transports),
      },
      {
        challenge: challenge.challenge,
        origin: challenge.origin,
        domain: challenge.rpId,
        userVerified: true,
        counter: Number(passkey.counter),
      }
    );

    await platformPrisma.userPasskey.update({
      where: { id: passkey.id },
      data: {
        counter: BigInt(verified.counter || 0),
        lastUsedAt: new Date(),
      },
    });

    await createAdminSession(passkey.userId);

    return { success: true as const };
  } catch (error) {
    if (error instanceof TenantResolutionError && error.message === 'TENANT_SUSPENDED') {
      return {
        success: false as const,
        suspended: true as const,
        error: 'La membresía del club se encuentra suspendida.',
      };
    }
    console.error('Admin passkey authentication finish error:', error);
    return {
      success: false as const,
      suspended: false as const,
      error: 'No se pudo validar el acceso biométrico.',
    };
  }
}
