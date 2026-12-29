import Link from 'next/link';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Trophy, Calendar, Layers, ChevronRight, MonitorPlay, ExternalLink } from 'lucide-react';
import { getTournaments } from '@/actions/tournaments';

export const dynamic = 'force-dynamic';

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: 'Borrador', cls: 'bg-slate-500/15 text-slate-500' },
  REGISTRATION: { label: 'Inscripciones', cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  REGISTRATION_CLOSED: { label: 'Insc. Cerradas', cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
  ONGOING: { label: 'En Juego', cls: 'bg-blue-500/15 text-blue-600 dark:text-blue-400' },
  COMPLETED: { label: 'Finalizado', cls: 'bg-slate-500/15 text-slate-500' },
};

export default async function MobileTournamentsPage() {
  const res = await getTournaments();
  const tournaments = res.success && res.data ? res.data : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-black flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500" /> Torneos
          </h1>
          <p className="text-[11px] font-semibold text-muted-foreground">
            Mesa de control, resultados, zonas y llaves en vivo.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href="/tv"
            target="_blank"
            className="p-2 rounded-xl bg-card border border-border text-blue-500"
            title="Pantalla TV"
          >
            <MonitorPlay className="w-4 h-4" />
          </Link>
          <Link
            href="/admin/torneos"
            className="px-2.5 py-2 rounded-xl bg-card border border-border text-[11px] font-bold flex items-center gap-1"
            title="Crear o configurar en vista completa"
          >
            <span>+ Nuevo</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {tournaments.length === 0 ? (
        <div className="py-16 px-6 text-center rounded-3xl bg-card border border-dashed border-border space-y-2">
          <Trophy className="w-8 h-8 mx-auto text-muted-foreground/40" />
          <p className="text-sm font-black">No hay torneos creados</p>
          <p className="text-xs text-muted-foreground">
            Podés crear un torneo con el asistente y luego operarlo desde aquí.
          </p>
          <Link
            href="/admin/torneos"
            className="inline-flex items-center gap-1.5 mt-2 px-4 py-2.5 rounded-xl font-black text-xs"
            style={{
              backgroundColor: 'var(--color-primary)',
              color: 'var(--color-primary-foreground)',
            }}
          >
            Ir a Crear Torneo
          </Link>
        </div>
      ) : (
        <div className="space-y-2.5">
          {tournaments.map((t) => {
            const st = STATUS_STYLE[t.status] || STATUS_STYLE.DRAFT;
            return (
              <Link
                key={t.id}
                href={`/admin/m/torneos/${t.id}`}
                className="block p-4 rounded-2xl bg-card border border-border active:scale-[0.99] transition-all shadow-2xs space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${st.cls}`}>
                        {st.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-muted text-muted-foreground">
                        {t.isPublished ? 'Publicado' : 'Oculto'}
                      </span>
                    </div>
                    <h2 className="text-base font-black leading-tight truncate">{t.name}</h2>
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0 mt-1" />
                </div>

                <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground pt-2 border-t border-border/60">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {format(new Date(t.startDate), 'd MMM', { locale: es })} –{' '}
                    {format(new Date(t.endDate), 'd MMM yyyy', { locale: es })}
                  </span>
                  <span className="flex items-center gap-1 font-bold text-foreground">
                    <Layers className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                    {t._count.categories} {t._count.categories === 1 ? 'categoría' : 'categorías'}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
