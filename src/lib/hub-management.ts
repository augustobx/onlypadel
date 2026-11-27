import 'server-only';

import bcrypt from 'bcryptjs';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { platformPrisma } from '@/lib/prisma-core';
import { clearFeatureCache, FEATURE_KEYS, type FeatureKey } from '@/lib/features';
import { clearTenantResolutionCache, normalizeHostname } from '@/lib/tenant-context';
import { HUB_OPERATIONS, HubError, permittedOperations, type HubOperation } from './hub-http';

const LIMITS = ['maxUsers', 'maxCourts', 'maxBookings'] as const;
const STATES = ['ACTIVE', 'TRIAL', 'PAST_DUE', 'SUSPENDED', 'CANCELED'] as const;
const PAYMENT_STATES = ['PENDING', 'PAID', 'OVERDUE', 'REFUNDED', 'VOID'] as const;
const RESERVED_SLUGS = new Set([
  'admin', 'superadmin', 'api', 'app', 'dashboard', 'portal', 'status', 'health',
  'mail', 'cdn', 'www', 'hub', 'proxy', 'portainer', 'nanoapps', 'nanolabs',
  'onlyfood', 'onlypadel', 'onlycars', 'onlyerp', 'onlyshop', 'onlymarket', 'onlymob',
]);

const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const text = (v: unknown, min = 1, max = 180) => {
  if (typeof v !== 'string') throw new HubError(400, 'INVALID_INPUT', 'Texto requerido.');
  const s = v.trim();
  if (s.length < min || s.length > max) throw new HubError(400, 'INVALID_INPUT', 'Longitud inválida.');
  return s;
};
const isoDate = (v: unknown, label: string) => {
  const ts = Date.parse(String(v || ''));
  if (!Number.isFinite(ts)) throw new HubError(422, 'INVALID_PERIOD', `Fecha inválida en ${label}.`);
  return new Date(ts);
};

function toDbPaymentStatus(status: string): 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'VOID' {
  if (status === 'OVERDUE') return 'FAILED';
  if (status === 'PENDING' || status === 'PAID' || status === 'REFUNDED' || status === 'VOID') return status;
  throw new HubError(400, 'INVALID_INPUT', 'Estado de pago inválido.');
}

function fromDbPaymentStatus(status: string): string {
  return status === 'FAILED' ? 'OVERDUE' : status;
}

function toDbTenantStatus(status: string): 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED' {
  if (status === 'ACTIVE' || status === 'TRIAL') return 'ACTIVE';
  if (status === 'CANCELED') return 'ARCHIVED';
  return 'SUSPENDED';
}

function shapePlan(p: {
  id: string; code: string; name: string; description: string | null; price: unknown;
  currency: string; limits: unknown; isActive: boolean; updatedAt: Date;
  features: Array<{ key: string; enabled: boolean }>;
}) {
  const lims = typeof p.limits === 'object' && p.limits ? (p.limits as Record<string, number>) : {};
  const featMap = new Map(p.features.map((f) => [f.key, f.enabled]));
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description || '',
    priceCents: Math.round(Number(p.price) * 100),
    currency: p.currency || 'ARS',
    active: p.isActive,
    modules: Object.fromEntries(FEATURE_KEYS.map((k) => [k, featMap.get(k) ?? false])),
    limits: {
      maxUsers: Number(lims.users || 10),
      maxCourts: Number(lims.courts || 4),
      maxBookings: Number(lims.bookings || 500),
    },
    version: digest({ id: p.id, updatedAt: p.updatedAt, features: p.features, limits: p.limits, price: String(p.price), isActive: p.isActive }),
  };
}

async function readDetail(tx: Prisma.TransactionClient, tenantId: string) {
  const t = await tx.tenant.findUnique({
    where: { id: tenantId },
    include: {
      domains: { orderBy: { hostname: 'asc' } },
      subscriptions: { orderBy: { createdAt: 'desc' }, take: 1, include: { plan: { include: { features: true } } } },
      featureOverrides: { orderBy: { key: 'asc' } },
      users: { where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, email: true, role: true, isActive: true, updatedAt: true } },
      saasPayments: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 },
      _count: { select: { bookings: true, courts: true, users: true } },
    },
  });
  if (!t) throw new HubError(404, 'NOT_FOUND', 'Club inexistente.');
  const sub = t.subscriptions[0] || null;
  const plan = sub?.plan || null;
  const planModMap = new Map((plan?.features || []).map((f) => [f.key, f.enabled]));
  const ovMap = new Map(t.featureOverrides.map((f) => [f.key, f.enabled]));
  const lims = typeof plan?.limits === 'object' && plan.limits ? (plan.limits as Record<string, number>) : {};

  const modules: Record<string, { enabled: boolean | number; override: boolean | number | null }> = {};
  for (const k of FEATURE_KEYS) {
    const ov = ovMap.get(k);
    modules[k] = { enabled: ov ?? planModMap.get(k) ?? false, override: ov ?? null };
  }
  modules.maxUsers = { enabled: Number(lims.users || 10), override: null };
  modules.maxCourts = { enabled: Number(lims.courts || 4), override: null };
  modules.maxBookings = { enabled: Number(lims.bookings || 500), override: null };

  const status = (
    t.status === 'ARCHIVED' ? 'CANCELED' : t.status === 'SUSPENDED' ? (sub?.status === 'PAST_DUE' ? 'PAST_DUE' : 'SUSPENDED') : sub?.status || 'ACTIVE'
  ) as 'ACTIVE' | 'TRIAL' | 'SUSPENDED' | 'CANCELED' | 'PAST_DUE';

  const now = new Date();
  const operational =
    t.status === 'ACTIVE' &&
    (!sub || (sub.status === 'ACTIVE' && (!sub.currentPeriodEnd || sub.currentPeriodEnd > now)) || (sub.status === 'TRIAL' && !!sub.trialEndsAt && sub.trialEndsAt > now));

  const version = digest({
    id: t.id, name: t.name, status: t.status, updatedAt: t.updatedAt,
    sub: sub ? { id: sub.id, status: sub.status, planId: sub.planId, start: sub.currentPeriodStart, end: sub.currentPeriodEnd, trialEndsAt: sub.trialEndsAt } : null,
    ov: t.featureOverrides.map((f) => [f.key, f.enabled, f.updatedAt]),
    domains: t.domains.map((d) => [d.id, d.hostname, d.isPrimary]),
    payments: t.saasPayments.map((p) => [p.id, p.status, p.updatedAt]),
    users: t.users.map((u) => [u.id, u.email, u.isActive, u.updatedAt]),
  });

  return {
    id: t.id,
    name: t.name,
    slug: t.slug,
    status,
    version,
    access: { enabled: operational, reason: operational ? null : 'Club suspendido o vencido' },
    domains: t.domains.map((d) => ({ hostname: d.hostname, primary: d.isPrimary, custom: !d.hostname.endsWith('.nanoapps.ar'), verified: !!d.verifiedAt })),
    plan: plan ? shapePlan(plan) : null,
    subscription: sub
      ? {
          id: sub.id,
          planId: sub.planId,
          status: sub.status,
          start: (sub.currentPeriodStart || sub.startsAt).toISOString(),
          end: (sub.currentPeriodEnd || new Date(sub.startsAt.getTime() + 30 * 86400000)).toISOString(),
          trialEndsAt: sub.trialEndsAt?.toISOString() || null,
          provider: 'MANUAL',
        }
      : null,
    modules,
    admins: t.users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.isActive })),
    usage: { bookings: t._count.bookings, courts: t._count.courts, users: t._count.users },
    payments: t.saasPayments.map((p) => ({
      id: p.id,
      amountCents: Math.round(Number(p.amount) * 100),
      currency: p.currency,
      method: p.provider || 'MANUAL',
      reference: p.providerReference,
      status: fromDbPaymentStatus(p.status),
      notes: p.notes || '',
      dueAt: null,
      paidAt: p.paidAt?.toISOString() || null,
      start: (p.periodStart || p.createdAt).toISOString(),
      end: (p.periodEnd || p.createdAt).toISOString(),
      createdAt: p.createdAt.toISOString(),
    })),
  };
}

export async function readTenantsSummary(offset: number) {
  if (!Number.isInteger(offset) || offset < 0 || offset > 100000) throw new HubError(400, 'INVALID_INPUT', 'Offset inválido.');
  const baseDomain = process.env.TENANT_BASE_DOMAIN || 'nanoapps.ar';
  const rows = await platformPrisma.tenant.findMany({
    skip: offset,
    take: 101,
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    include: {
      domains: { where: { isPrimary: true }, take: 1 },
      subscriptions: { orderBy: { createdAt: 'desc' }, take: 1, include: { plan: { include: { features: true } } } },
      featureOverrides: true,
      _count: { select: { bookings: true } },
    },
  });
  const now = new Date();
  return {
    tenants: rows.slice(0, 100).map((t) => {
      const sub = t.subscriptions[0] || null;
      const planFeatures = Object.fromEntries((sub?.plan.features || []).map((f) => [f.key, f.enabled]));
      const modules: Record<string, boolean> = Object.fromEntries(FEATURE_KEYS.map((k) => [k, planFeatures[k] ?? false]));
      for (const f of t.featureOverrides) modules[f.key] = f.enabled;
      const expired = !!sub && ((sub.status === 'ACTIVE' && !!sub.currentPeriodEnd && sub.currentPeriodEnd <= now) || (sub.status === 'TRIAL' && !!sub.trialEndsAt && sub.trialEndsAt <= now));
      const status = t.status === 'ARCHIVED' ? 'CANCELED' : t.status !== 'ACTIVE' || expired ? 'SUSPENDED' : sub?.status === 'TRIAL' ? 'TRIAL' : 'ACTIVE';
      return {
        id: t.id,
        slug: t.slug,
        name: t.name,
        domain: t.domains[0]?.hostname || `${t.slug}.${baseDomain}`,
        status,
        rawStatus: t.status,
        createdAt: t.createdAt.toISOString(),
        plan: sub?.plan.name || 'Sin plan',
        planExpiresAt: (sub?.status === 'TRIAL' ? sub.trialEndsAt : sub?.currentPeriodEnd)?.toISOString() ?? null,
        modules,
        metrics: { totalRecords: t._count.bookings, recordLabel: 'reservas', available: true },
      };
    }),
    nextOffset: rows.length > 100 ? offset + 100 : null,
  };
}

export async function readManagementResource(resource: string, url: URL) {
  const offset = Number(url.searchParams.get('offset') || '0');
  if (!Number.isInteger(offset) || offset < 0 || offset > 100000) throw new HubError(400, 'OFFSET', 'Offset inválido.');
  if (resource === 'catalog') {
    return {
      operations: permittedOperations(),
      modules: [...FEATURE_KEYS],
      limits: [...LIMITS],
      optionalLimits: [...LIMITS],
      currency: 'ARS',
      destructiveDelete: false,
      immutableSlug: true,
      statuses: [...STATES],
      trialDates: true,
      paymentLifecycle: true,
      domainManagement: true,
    };
  }
  if (resource === 'plans') {
    const rows = await platformPrisma.plan.findMany({ orderBy: { price: 'asc' }, skip: offset, take: 101, include: { features: true } });
    return { items: rows.slice(0, 100).map(shapePlan), nextOffset: rows.length > 100 ? offset + 100 : null };
  }
  const tenantId = url.searchParams.get('tenantId') || undefined;
  if (resource === 'audit') {
    const rows = await platformPrisma.platformAuditLog.findMany({
      where: tenantId ? { tenantId } : {},
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: offset,
      take: 101,
    });
    return {
      items: rows.slice(0, 100).map((r) => {
        const meta = r.metadata && typeof r.metadata === 'object' && !Array.isArray(r.metadata) ? (r.metadata as Record<string, unknown>) : {};
        return {
          id: r.id,
          tenantId: r.tenantId,
          actor: typeof meta.actor === 'string' ? meta.actor : r.actorId || 'Plataforma',
          action: r.action,
          entity: r.entityType,
          entityId: r.entityId,
          result: 'success',
          createdAt: r.createdAt.toISOString(),
        };
      }),
      nextOffset: rows.length > 100 ? offset + 100 : null,
    };
  }
  if (resource === 'tenant' && tenantId) {
    return platformPrisma.$transaction((tx) => readDetail(tx, tenantId));
  }
  throw new HubError(400, 'RESOURCE', 'Recurso inválido.');
}

export async function executeManagementCommand(
  cmd: { requestId: string; actor: string; operation: HubOperation; input: Record<string, unknown> },
  body: string,
  key: string
) {
  if (!/^[a-f0-9-]{36}$/i.test(cmd.requestId) || !HUB_OPERATIONS.includes(cmd.operation)) {
    throw new HubError(400, 'COMMAND', 'Comando inválido.');
  }
  const receiptId = `hub-command:${cmd.requestId}`;
  const fp = createHmac('sha256', key).update(body).digest('hex');
  const prior = await platformPrisma.platformAuditLog.findUnique({ where: { id: receiptId } });
  if (prior) {
    const meta = prior.metadata as { fingerprint?: string; result?: unknown } | null;
    if (meta?.fingerprint !== fp) throw new HubError(409, 'IDEMPOTENCY_CONFLICT', 'Identificador reutilizado.');
    return meta.result;
  }

  const out = await platformPrisma.$transaction(async (tx) => {
    await tx.platformAuditLog.create({
      data: { id: receiptId, action: `hub.${cmd.operation}`, entityType: cmd.operation.split('.')[0], metadata: { fingerprint: fp, actor: cmd.actor } },
    });
    const i = cmd.input;
    const op = cmd.operation;
    let tenantId: string | null = typeof i.tenantId === 'string' ? i.tenantId : null;
    let entityId: string | null = tenantId;
    let result: Record<string, unknown> = {};

    const before = tenantId ? await readDetail(tx, tenantId) : null;
    if (before && typeof i.version === 'string' && i.version !== before.version) {
      throw new HubError(409, 'STALE_VERSION', 'Los datos cambiaron. Actualizá la ficha antes de guardar.');
    }

    switch (op) {
      case 'plan.create':
      case 'plan.update': {
        const isUpdate = op === 'plan.update';
        const name = text(i.name, 2, 160);
        const description = typeof i.description === 'string' ? i.description.trim().slice(0, 1000) || null : null;
        const price = Number(i.priceCents ?? 0) / 100;
        const currency = String(i.currency || 'ARS').trim().toUpperCase();
        const isActive = Boolean(i.active);
        const mods = (typeof i.modules === 'object' && i.modules ? i.modules : {}) as Record<string, boolean>;
        const lims = (typeof i.limits === 'object' && i.limits ? i.limits : {}) as Record<string, number>;
        const dbLimits = {
          users: Number(lims.maxUsers || 10),
          courts: Number(lims.maxCourts || 4),
          bookings: Number(lims.maxBookings || 500),
        };
        let plan;
        if (isUpdate) {
          const planId = text(i.planId);
          const existing = await tx.plan.findUnique({ where: { id: planId }, include: { features: true } });
          if (!existing) throw new HubError(404, 'NOT_FOUND', 'Plan inexistente.');
          if (i.version !== shapePlan(existing).version) throw new HubError(409, 'STALE_VERSION', 'El plan cambió.');
          plan = await tx.plan.update({ where: { id: planId }, data: { name, description, price, currency, limits: dbLimits, isActive } });
        } else {
          const code = text(i.code, 2, 60).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
          plan = await tx.plan.create({ data: { code, name, description, price, currency, limits: dbLimits, isActive } });
        }
        for (const k of FEATURE_KEYS) {
          await tx.planFeature.upsert({
            where: { planId_key: { planId: plan.id, key: k } },
            create: { planId: plan.id, key: k, enabled: Boolean(mods[k]) },
            update: { enabled: Boolean(mods[k]) },
          });
        }
        entityId = plan.id;
        result = { planId: plan.id };
        break;
      }

      case 'tenant.create': {
        const name = text(i.name, 2, 160);
        const slug = text(i.slug, 2, 80).toLowerCase();
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || RESERVED_SLUGS.has(slug)) {
          throw new HubError(422, 'RESERVED_SLUG', 'Subdominio inválido o reservado.');
        }
        const planId = text(i.planId);
        const ownerName = text(i.ownerName, 2, 160);
        const ownerEmail = text(i.ownerEmail, 5, 190).toLowerCase();
        const password = text(i.password, 12, 128);
        const status = i.status === 'TRIAL' ? 'TRIAL' : 'ACTIVE';
        const start = isoDate(i.start, 'inicio');
        const end = isoDate(i.end, 'vencimiento');
        if (end <= start || end <= new Date()) throw new HubError(422, 'INVALID_PERIOD', 'Período inválido.');

        const plan = await tx.plan.findUnique({ where: { id: planId } });
        if (!plan || !plan.isActive) throw new HubError(422, 'PLAN', 'Plan inexistente o inactivo.');
        const hostname = normalizeHostname(`${slug}.${process.env.TENANT_BASE_DOMAIN || 'nanoapps.ar'}`);
        const created = await tx.tenant.create({ data: { name, slug, status: 'ACTIVE' } });
        await tx.tenantDomain.create({ data: { tenantId: created.id, hostname, isPrimary: true, verifiedAt: new Date() } });
        await tx.tenantSubscription.create({
          data: { tenantId: created.id, planId: plan.id, status, startsAt: start, currentPeriodStart: start, currentPeriodEnd: end, trialEndsAt: status === 'TRIAL' ? end : null },
        });
        await tx.systemSetting.create({
          data: { tenantId: created.id, clubName: name, topbarName: name, splashLogo: name, splashName: name, adminUser: '', adminPass: '' },
        });
        await tx.user.create({
          data: { tenantId: created.id, name: ownerName, email: ownerEmail, password: await bcrypt.hash(password, 12), role: 'ADMIN', isActive: true },
        });
        tenantId = created.id;
        entityId = created.id;
        result = { tenantId: created.id };
        break;
      }

      case 'tenant.update': {
        const name = text(i.name, 2, 160);
        await tx.tenant.update({ where: { id: tenantId! }, data: { name } });
        result = { tenantId, version: (await readDetail(tx, tenantId!)).version };
        break;
      }

      case 'tenant.status': {
        const status = text(i.status) as (typeof STATES)[number];
        if (!STATES.includes(status)) throw new HubError(400, 'INVALID_INPUT', 'Estado inválido.');
        const sub = before!.subscription;
        if (!sub) throw new HubError(422, 'SUBSCRIPTION', 'Suscripción requerida.');
        if (['ACTIVE', 'TRIAL'].includes(status) && new Date(sub.end) <= new Date()) {
          throw new HubError(422, 'INVALID_PERIOD', 'Renová el período antes de activar.');
        }
        const dbTenantStatus = toDbTenantStatus(status);
        await tx.tenant.update({
          where: { id: tenantId! },
          data: { status: dbTenantStatus, archivedAt: dbTenantStatus === 'ARCHIVED' ? new Date() : null },
        });
        await tx.tenantSubscription.update({ where: { id: sub.id }, data: { status } });
        if (dbTenantStatus !== 'ACTIVE') {
          await tx.adminSession.updateMany({ where: { tenantId: tenantId!, revokedAt: null }, data: { revokedAt: new Date() } });
          await tx.userSession.updateMany({ where: { tenantId: tenantId!, revokedAt: null }, data: { revokedAt: new Date() } });
        }
        result = { tenantId, status, version: (await readDetail(tx, tenantId!)).version };
        break;
      }

      case 'subscription.update': {
        const planId = text(i.planId);
        const status = text(i.status) as (typeof STATES)[number];
        if (!STATES.includes(status)) throw new HubError(400, 'INVALID_INPUT', 'Estado inválido.');
        const start = isoDate(i.start, 'inicio');
        const end = isoDate(i.end, 'vencimiento');
        if (end <= start) throw new HubError(422, 'INVALID_PERIOD', 'Vencimiento inválido.');
        const trialEndsAt = i.trialEndsAt ? isoDate(i.trialEndsAt, 'fin de prueba') : null;
        const plan = await tx.plan.findUnique({ where: { id: planId } });
        if (!plan) throw new HubError(422, 'PLAN', 'Plan inexistente.');
        const cur = await tx.tenantSubscription.findFirst({ where: { tenantId: tenantId! }, orderBy: { createdAt: 'desc' } });
        if (cur) {
          await tx.tenantSubscription.update({
            where: { id: cur.id },
            data: { planId, status, startsAt: start, currentPeriodStart: start, currentPeriodEnd: end, trialEndsAt, canceledAt: status === 'CANCELED' ? new Date() : null },
          });
        } else {
          await tx.tenantSubscription.create({
            data: { tenantId: tenantId!, planId, status, startsAt: start, currentPeriodStart: start, currentPeriodEnd: end, trialEndsAt },
          });
        }
        await tx.tenant.update({ where: { id: tenantId! }, data: { status: toDbTenantStatus(status), archivedAt: status === 'CANCELED' ? new Date() : null } });
        result = { tenantId, version: (await readDetail(tx, tenantId!)).version };
        break;
      }

      case 'subscription.renew': {
        const days = Number(i.days);
        if (!Number.isInteger(days) || days < 1 || days > 3650) throw new HubError(400, 'INVALID_INPUT', 'Días inválidos.');
        const sub = before!.subscription;
        if (!sub) throw new HubError(422, 'SUBSCRIPTION', 'Suscripción inexistente.');
        const now = Date.now();
        const nextEnd = new Date(Math.max(now, Date.parse(sub.end)) + days * 86400000);
        const nextStart = Date.parse(sub.start) > now ? new Date(now) : new Date(sub.start);
        await tx.tenantSubscription.update({
          where: { id: sub.id },
          data: { status: 'ACTIVE', currentPeriodStart: nextStart, currentPeriodEnd: nextEnd, trialEndsAt: null },
        });
        await tx.tenant.update({ where: { id: tenantId! }, data: { status: 'ACTIVE', archivedAt: null } });
        result = { tenantId, end: nextEnd.toISOString(), version: (await readDetail(tx, tenantId!)).version };
        break;
      }

      case 'module.set': {
        const keyName = text(i.key) as FeatureKey;
        if (!FEATURE_KEYS.includes(keyName)) throw new HubError(422, 'MODULE', 'Los límites numéricos se editan desde Planes.');
        if (i.enabled === null) {
          await tx.tenantFeatureOverride.deleteMany({ where: { tenantId: tenantId!, key: keyName } });
        } else {
          await tx.tenantFeatureOverride.upsert({
            where: { tenantId_key: { tenantId: tenantId!, key: keyName } },
            create: { tenantId: tenantId!, key: keyName, enabled: Boolean(i.enabled) },
            update: { enabled: Boolean(i.enabled) },
          });
        }
        result = { tenantId, version: (await readDetail(tx, tenantId!)).version };
        break;
      }

      case 'admin.update': {
        const userId = text(i.userId);
        const name = text(i.name, 2, 160);
        const email = text(i.email, 5, 190).toLowerCase();
        const user = await tx.user.findFirst({ where: { id: userId, tenantId: tenantId!, role: 'ADMIN' } });
        if (!user) throw new HubError(404, 'NOT_FOUND', 'Administrador inexistente.');
        const data: { name: string; email: string; password?: string } = { name, email };
        if (typeof i.password === 'string' && i.password.length > 0) {
          if (i.password.length < 12) throw new HubError(400, 'INVALID_INPUT', 'Contraseña mínima 12 caracteres.');
          data.password = await bcrypt.hash(i.password, 12);
        }
        await tx.user.update({ where: { id: userId }, data });
        await tx.adminSession.updateMany({ where: { tenantId: tenantId!, userId, revokedAt: null }, data: { revokedAt: new Date() } });
        result = { tenantId, userId, version: (await readDetail(tx, tenantId!)).version };
        break;
      }

      case 'admin.revoke': {
        const userId = text(i.userId);
        await tx.adminSession.updateMany({ where: { tenantId: tenantId!, userId, revokedAt: null }, data: { revokedAt: new Date() } });
        await tx.userSession.updateMany({ where: { tenantId: tenantId!, userId, revokedAt: null }, data: { revokedAt: new Date() } });
        result = { tenantId, userId };
        break;
      }

      case 'payment.record': {
        const amountCents = Number(i.amountCents);
        const currency = String(i.currency || 'ARS').trim().toUpperCase();
        const status = text(i.status) as (typeof PAYMENT_STATES)[number];
        const method = text(i.method, 2, 40);
        const reference = text(i.reference, 2, 190);
        const notes = typeof i.notes === 'string' ? i.notes.trim().slice(0, 1000) : '';
        const start = isoDate(i.start, 'inicio');
        const end = isoDate(i.end, 'fin');
        const paidAt = i.paidAt ? isoDate(i.paidAt, 'cobro') : status === 'PAID' ? new Date() : null;
        if (!Number.isInteger(amountCents) || amountCents <= 0 || !/^[A-Z]{3}$/.test(currency) || !PAYMENT_STATES.includes(status) || end <= start) {
          throw new HubError(400, 'INVALID_INPUT', 'Datos de pago inválidos.');
        }
        const sub = before!.subscription;
        const pay = await tx.saasPayment.create({
          data: {
            id: randomUUID(),
            tenantId: tenantId!,
            subscriptionId: sub?.id || null,
            amount: amountCents / 100,
            currency,
            status: toDbPaymentStatus(status),
            provider: method.slice(0, 40),
            providerReference: reference,
            periodStart: start,
            periodEnd: end,
            paidAt,
            notes,
          },
        });
        if (status === 'PAID' && end > new Date() && sub) {
          const planId = typeof i.planId === 'string' && i.planId ? i.planId : sub.planId;
          await tx.tenantSubscription.update({
            where: { id: sub.id },
            data: { planId, status: 'ACTIVE', currentPeriodStart: start, currentPeriodEnd: end, trialEndsAt: null },
          });
          await tx.tenant.update({ where: { id: tenantId! }, data: { status: 'ACTIVE', archivedAt: null } });
        } else if (status === 'OVERDUE' && sub) {
          await tx.tenantSubscription.update({ where: { id: sub.id }, data: { status: 'PAST_DUE' } });
          await tx.tenant.update({ where: { id: tenantId! }, data: { status: 'SUSPENDED' } });
        }
        entityId = pay.id;
        result = { tenantId, paymentId: pay.id, version: (await readDetail(tx, tenantId!)).version };
        break;
      }

      case 'payment.status': {
        const paymentId = text(i.paymentId);
        const status = text(i.status) as (typeof PAYMENT_STATES)[number];
        if (!PAYMENT_STATES.includes(status)) throw new HubError(400, 'INVALID_INPUT', 'Estado inválido.');
        const pay = await tx.saasPayment.findFirst({ where: { id: paymentId, tenantId: tenantId! } });
        if (!pay) throw new HubError(404, 'NOT_FOUND', 'Pago inexistente.');
        const paidAt = status === 'PAID' ? (i.paidAt ? isoDate(i.paidAt, 'cobro') : pay.paidAt || new Date()) : null;
        await tx.saasPayment.update({ where: { id: pay.id }, data: { status: toDbPaymentStatus(status), paidAt } });
        const sub = before!.subscription;
        if (status === 'PAID' && pay.periodEnd && pay.periodEnd > new Date() && sub) {
          await tx.tenantSubscription.update({
            where: { id: sub.id },
            data: { status: 'ACTIVE', currentPeriodStart: pay.periodStart || undefined, currentPeriodEnd: pay.periodEnd, trialEndsAt: null },
          });
          await tx.tenant.update({ where: { id: tenantId! }, data: { status: 'ACTIVE', archivedAt: null } });
        } else if (status === 'OVERDUE' && sub) {
          await tx.tenantSubscription.update({ where: { id: sub.id }, data: { status: 'PAST_DUE' } });
          await tx.tenant.update({ where: { id: tenantId! }, data: { status: 'SUSPENDED' } });
        }
        entityId = pay.id;
        result = { tenantId, paymentId: pay.id, status, version: (await readDetail(tx, tenantId!)).version };
        break;
      }

      case 'domain.add': {
        const hostname = normalizeHostname(text(i.hostname, 3, 253));
        if (Boolean(i.primary)) {
          await tx.tenantDomain.updateMany({ where: { tenantId: tenantId! }, data: { isPrimary: false } });
        }
        const dom = await tx.tenantDomain.create({
          data: { tenantId: tenantId!, hostname, isPrimary: Boolean(i.primary), verifiedAt: new Date() },
        });
        entityId = dom.id;
        result = { tenantId, domainId: dom.id, version: (await readDetail(tx, tenantId!)).version };
        break;
      }
    }

    await tx.platformAuditLog.update({
      where: { id: receiptId },
      data: { tenantId, entityId, metadata: { fingerprint: fp, actor: cmd.actor, result } as Prisma.InputJsonValue },
    });
    return result;
  });

  clearTenantResolutionCache();
  clearFeatureCache();
  return out;
}
