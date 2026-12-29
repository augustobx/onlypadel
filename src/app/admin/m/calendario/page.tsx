import { getCourts } from '@/actions/courts';
import MobileCalendarView from '@/components/admin-mobile/MobileCalendarView';

export const dynamic = 'force-dynamic';

export default async function MobileAdminCalendarPage() {
  const response = await getCourts();
  const activeCourts =
    response.success && response.data
      ? response.data.filter((c) => c.isActive).map((c) => ({ id: c.id, name: c.name }))
      : [];

  const todayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  return <MobileCalendarView courts={activeCourts} initialDateStr={todayStr} />;
}
