'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { publishTournamentToCommunity } from '@/actions/community-admin';
import { Megaphone, Loader2, CheckCircle2, ExternalLink, Pin } from 'lucide-react';
import type { TournamentView } from '@/lib/tournaments/types';

function buildDefaultMessage(tournament: TournamentView) {
  const fmtDate = (d: string | Date) => {
    try {
      return new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short' }).format(new Date(d));
    } catch {
      return '';
    }
  };

  const meta = tournament.meta;
  const dateRange = `${fmtDate(tournament.startDate)} al ${fmtDate(tournament.endDate)}`;
  const categoriesText = (tournament.categories || []).map((c) => c.name).join(' · ');
  const feeNum = Number(tournament.entryFee || 0);

  return [
    `🏆 ¡Nuevo Torneo: ${tournament.name}!`,
    meta?.subtitle || null,
    `📅 Fecha: ${dateRange}`,
    categoriesText ? `🎾 Categorías: ${categoriesText}` : null,
    feeNum > 0 ? `💰 Inscripción: $${feeNum.toLocaleString('es-AR')} por pareja` : null,
    meta?.prizeFirst ? `🥇 1° Puesto: ${meta.prizeFirst}` : null,
    meta?.prizeSecond ? `🥈 2° Puesto: ${meta.prizeSecond}` : null,
    meta?.location ? `📍 Sede: ${meta.location}` : null,
    meta?.registrationDeadline ? `⏰ Cierre: ${meta.registrationDeadline}` : null,
    '',
    '¡Anotate con tu pareja desde el botón de abajo! 👇',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

export default function PublishTournamentCommunityModal({
  tournament,
  iconOnly = false,
}: {
  tournament: TournamentView;
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(() => buildDefaultMessage(tournament));
  const [isPinned, setIsPinned] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [published, setPublished] = useState(false);

  const handleOpen = () => {
    setMessage(buildDefaultMessage(tournament));
    setError('');
    setPublished(false);
    setOpen(true);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const res = await publishTournamentToCommunity({
      tournamentId: tournament.id,
      customMessage: message,
      isPinned,
    });

    setLoading(false);
    if (res.success) {
      setPublished(true);
    } else {
      setError(res.error || 'No se pudo publicar en la comunidad.');
    }
  };

  return (
    <>
      {iconOnly ? (
        <button
          type="button"
          onClick={handleOpen}
          className="p-2 rounded-xl bg-card border border-border text-emerald-600 dark:text-emerald-400"
          title="Publicar torneo en Comunidad"
        >
          <Megaphone className="w-4 h-4" />
        </button>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={handleOpen}
          className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-800/60 dark:text-emerald-300 whitespace-nowrap font-bold"
        >
          <Megaphone className="w-4 h-4 mr-2" /> Publicar en Comunidad
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[95vw] sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl p-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black">
              <Megaphone className="w-5 h-5 text-emerald-500" />
              Publicar Torneo en Comunidad
            </DialogTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Se creará un anuncio oficial en el muro de Comunidad con la portada del torneo, botón directo de inscripción y notificación a los jugadores.
            </p>
          </DialogHeader>

          {published ? (
            <div className="py-6 text-center space-y-4">
              <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto" />
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  ¡Torneo publicado en la Comunidad!
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Los jugadores ya pueden verlo en el muro y entrar directo al torneo.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
                <Link href="/comunidad" target="_blank">
                  <Button type="button" className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5">
                    <ExternalLink className="w-4 h-4" /> Ver en Comunidad
                  </Button>
                </Link>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Cerrar
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handlePublish} className="space-y-4 pt-2">
              {tournament.meta?.coverImage && (
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 max-h-40">
                  <img
                    src={tournament.meta.coverImage}
                    alt={tournament.name}
                    className="w-full h-40 object-cover"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Mensaje de la publicación (editable)</Label>
                <textarea
                  rows={8}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-xl border border-input bg-background px-3 py-2.5 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-emerald-500 leading-relaxed"
                />
                <p className="text-[11px] text-slate-400">
                  Al pie se agregará automáticamente el botón interactivo <strong>«🏆 Ver Torneo e Inscribirse»</strong>.
                </p>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="rounded"
                />
                <Pin className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Fijar publicación arriba del todo en Comunidad
                </span>
              </label>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-600 dark:text-rose-300">
                  ⚠️ {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={loading}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Publicando...
                    </>
                  ) : (
                    <>
                      <Megaphone className="w-4 h-4" /> Publicar Ahora
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
