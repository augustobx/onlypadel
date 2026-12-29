import { getDashboardStats } from '@/actions/dashboard';
import { getAdminPasskeys } from '@/actions/admin-passkey-auth';
import { FEATURE_KEYS, hasTenantFeature } from '@/lib/features';
import MobileMoreMenu from '@/components/admin-mobile/MobileMoreMenu';

export const dynamic = 'force-dynamic';

export default async function MobileAdminMorePage() {
  const [statsRes, featureStates, adminPasskeys] = await Promise.all([
    getDashboardStats(),
    Promise.all(FEATURE_KEYS.map(async (key) => [key, await hasTenantFeature(key)] as const)),
    getAdminPasskeys(),
  ]);

  const stats =
    statsRes.success && statsRes.data
      ? {
          todayBookings: Number(statsRes.data.todayBookings || 0),
          activeCourts: Number(statsRes.data.activeCourts || 0),
          pendingRevenue: Number(statsRes.data.pendingRevenue || 0),
          activeTournaments: Number(statsRes.data.activeTournaments || 0),
        }
      : { todayBookings: 0, activeCourts: 0, pendingRevenue: 0, activeTournaments: 0 };

  const enabledFeatures = featureStates.filter(([, enabled]) => enabled).map(([key]) => key);

  return (
    <MobileMoreMenu
      stats={stats}
      enabledFeatures={enabledFeatures}
      adminPasskeys={adminPasskeys}
    />
  );
}
