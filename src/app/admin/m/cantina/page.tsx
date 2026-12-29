import MobileCantinaView from '@/components/admin-mobile/MobileCantinaView';

export const dynamic = 'force-dynamic';

export default async function MobileAdminCantinaPage() {
  const todayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  return <MobileCantinaView todayStr={todayStr} />;
}
