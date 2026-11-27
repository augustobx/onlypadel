import { authenticateReadBearer, HUB_HEADERS, hubFailure } from '@/lib/hub-http';
import { readTenantsSummary } from '@/lib/hub-management';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request) {
  try {
    authenticateReadBearer(req);
    const rawOffset = new URL(req.url).searchParams.get('offset') ?? '0';
    if (!/^\d{1,6}$/.test(rawOffset)) {
      return Response.json({ success: false, error: 'Offset inválido.' }, { status: 400, headers: HUB_HEADERS });
    }
    const { tenants, nextOffset } = await readTenantsSummary(Number(rawOffset));
    return Response.json(
      {
        success: true,
        contract: 'nanolabs.saas.tenants.v1',
        product: 'onlypadel',
        capturedAt: new Date().toISOString(),
        tenants,
        nextOffset,
        capabilities: { tenantsRead: true, tenantWrite: false, moduleWrite: false },
      },
      { headers: HUB_HEADERS }
    );
  } catch (error) {
    return hubFailure(error);
  }
}
