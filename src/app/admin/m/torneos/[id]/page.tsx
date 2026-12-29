import Link from 'next/link';
import { getTournamentFull } from '@/actions/tournaments';
import MobileTournamentDetail from '@/components/admin-mobile/MobileTournamentDetail';

export const dynamic = 'force-dynamic';

export default async function MobileTournamentDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const params = await props.params;
  const res = await getTournamentFull(params.id);
  const tournament = res.success ? res.data : null;

  if (!tournament) {
    return (
      <div className="py-16 text-center space-y-3">
        <p className="text-base font-black text-rose-500">Torneo no encontrado</p>
        <Link href="/admin/m/torneos" className="text-xs font-bold text-[var(--color-primary)] underline">
          Volver a Torneos
        </Link>
      </div>
    );
  }

  return <MobileTournamentDetail tournament={JSON.parse(JSON.stringify(tournament))} />;
}
