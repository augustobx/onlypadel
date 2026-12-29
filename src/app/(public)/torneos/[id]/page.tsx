import { getTournamentDetails } from "@/actions/public-tournaments";
import { getSettings } from "@/actions/settings";
import { getTenantBranding } from "@/lib/branding";
import Link from "next/link";
import { Trophy } from "lucide-react";
import AutoRefresh from "@/components/AutoRefresh";
import PublicTournamentViewer from "@/components/tournaments/PublicTournamentViewer";
import type { TournamentView } from "@/lib/tournaments/types";

export const dynamic = 'force-dynamic';

export default async function PublicTournamentDetail(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const [response, branding, settings] = await Promise.all([
    getTournamentDetails(params.id),
    getTenantBranding(),
    getSettings(),
  ]);
  const tournament = response.success && response.data ? response.data : null;

  if (!tournament) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#070b14] text-white">
        <Trophy className="w-16 h-16 text-slate-700 mb-6" />
        <h1 className="text-2xl font-bold text-slate-300">Torneo no encontrado</h1>
        <Link href="/torneos" className="mt-4 text-emerald-400 hover:text-emerald-300 transition-colors font-bold">
          ← Volver a Torneos
        </Link>
      </div>
    );
  }

  const serialized: TournamentView = JSON.parse(JSON.stringify(tournament));

  return (
    <>
      <AutoRefresh intervalMs={15000} />
      <PublicTournamentViewer
        tournament={serialized}
        branding={{
          clubName: branding.clubName,
          clubLogo: branding.clubLogo,
          clubAddress: branding.clubAddress,
          primaryColor: branding.primaryColor,
          primaryForeground: branding.primaryForeground,
          secondaryColor: branding.secondaryColor,
          whatsappPhone: settings?.apiPhone || settings?.contactPhone || '',
        }}
      />
    </>
  );
}
