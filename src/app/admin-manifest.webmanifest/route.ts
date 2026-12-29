import { GET as getAdminManifest } from '@/app/admin/manifest.webmanifest/route';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return getAdminManifest(request);
}
