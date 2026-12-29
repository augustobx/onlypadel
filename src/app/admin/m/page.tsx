import { getCourts } from '@/actions/courts';
import MobileTurnsView from '@/components/admin-mobile/MobileTurnsView';

export const dynamic = 'force-dynamic';

export default async function MobileAdminHomePage() {
  const response = await getCourts();
  const activeCourts =
    response.success && response.data
      ? response.data
          .filter((c) => c.isActive)
          .map((c) => ({ id: c.id, name: c.name }))
      : [];

  const todayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  return (
    <div className="space-y-3">
      {activeCourts.length > 0 ? (
        <MobileTurnsView courts={activeCourts} initialDateStr={todayStr} />
      ) : (
        <div className="py-16 text-center rounded-3xl bg-card border border-dashed border-border">
          <p className="text-sm font-bold text-muted-foreground">
            No hay canchas activas configuradas.
          </p>
        </div>
      )}
    </div>
  );
}
