'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import ImageUploadField from '@/components/admin/ImageUploadField';
import { updateTournamentMetaAction } from '@/actions/tournaments';
import { EMPTY_TOURNAMENT_META, type TournamentMeta } from '@/lib/tournaments/meta';
import { ExternalLink, Image as ImageIcon, Loader2, Save, Trophy } from 'lucide-react';

export default function TournamentMetaEditorCard({
  tournamentId,
  initialMeta,
}: {
  tournamentId: string;
  initialMeta?: TournamentMeta;
}) {
  const router = useRouter();
  const [meta, setMeta] = useState<TournamentMeta>({
    ...EMPTY_TOURNAMENT_META,
    ...(initialMeta || {}),
  });
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    const res = await updateTournamentMetaAction(tournamentId, meta);
    setSaving(false);
    if (res.success) {
      setStatus({ type: 'ok', text: 'Portada e información pública guardadas.' });
      router.refresh();
    } else {
      setStatus({ type: 'err', text: res.error || 'No se pudo guardar.' });
    }
  };

  return (
    <Card className="lg:col-span-3 shadow-sm border-slate-200 dark:border-slate-800">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ImageIcon className="w-5 h-5 text-[var(--color-primary)]" />
            Portada e Información Pública del Torneo
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            Personalizá cómo ven el torneo los jugadores en la app: foto de portada HD, premios, reglamento, sede y sponsors.
          </p>
        </div>
        <Link href={`/torneos/${tournamentId}`} target="_blank">
          <Button type="button" variant="outline" size="sm" className="gap-1.5 text-xs font-bold">
            <ExternalLink className="w-3.5 h-3.5" /> Ver página pública
          </Button>
        </Link>
      </CardHeader>

      <CardContent className="pt-5">
        <form onSubmit={handleSave} className="space-y-5">
          {status && (
            <div
              className={`p-3 rounded-xl text-xs font-bold border ${
                status.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
              }`}
            >
              {status.text}
            </div>
          )}

          {/* Modalidad de inscripción */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Modalidad de Inscripción de Jugadores
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Definí si los jugadores eligen zona y horario al anotarse o si solo se inscriben y luego armás las zonas por sorteo o a mano.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMeta((prev) => ({ ...prev, registrationMode: 'CHOOSE_ZONE_SCHEDULE' }))}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  meta.registrationMode === 'CHOOSE_ZONE_SCHEDULE'
                    ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/30 ring-1 ring-emerald-500/40'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-xs text-slate-900 dark:text-white">📅 Eligen Zona y Horario</span>
                  {meta.registrationMode === 'CHOOSE_ZONE_SCHEDULE' && (
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500 text-white">Activo</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Al inscribirse, cada pareja selecciona una zona y plaza con horarios ya pre-armados.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMeta((prev) => ({ ...prev, registrationMode: 'OPEN_REGISTRATION' }))}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  meta.registrationMode === 'OPEN_REGISTRATION'
                    ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/30 ring-1 ring-emerald-500/40'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-xs text-slate-900 dark:text-white">🎲 Inscripción Abierta (Sin Zona/Horario)</span>
                  {meta.registrationMode === 'OPEN_REGISTRATION' && (
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500 text-white">Activo</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Los jugadores solo se anotan en su categoría. Luego desde la pestaña Zonas las armás por sorteo aleatorio o manualmente.
                </p>
              </button>
            </div>
          </div>

          {/* Portada HD */}
          <ImageUploadField
            id="tournament-cover-image"
            name="coverImage"
            label="Imagen de Portada del Torneo (Banner 16:9 recomendado)"
            description="Se muestra en el listado de torneos y como cabecera cinematográfica en el detalle público."
            value={meta.coverImage}
            onChange={(url) => setMeta((prev) => ({ ...prev, coverImage: url }))}
            folderType="tournaments"
            previewHeightClass="h-44"
          />

          {/* Bajada y Descripción */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Subtítulo / Edición (opcional)</Label>
              <Input
                value={meta.subtitle}
                onChange={(e) => setMeta((prev) => ({ ...prev, subtitle: e.target.value }))}
                placeholder="Ej: Copa Primavera 2026 · 3 días a puro pádel"
                className="rounded-xl text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Sede / Dirección del evento</Label>
              <Input
                value={meta.location}
                onChange={(e) => setMeta((prev) => ({ ...prev, location: e.target.value }))}
                placeholder="Ej: Complejo Central · Av. San Martín 1234"
                className="rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Descripción del Torneo</Label>
            <textarea
              rows={3}
              value={meta.description}
              onChange={(e) => setMeta((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Contá de qué se trata el torneo, ambiente, servicios de cantina, horarios aproximados..."
              className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
            />
          </div>

          {/* Premios */}
          <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/15 border border-amber-200/70 dark:border-amber-800/40 space-y-3">
            <p className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
              <Trophy className="w-4 h-4" /> Premios y Beneficios
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">🥇 1° Puesto (Campeones)</Label>
                <Input
                  value={meta.prizeFirst}
                  onChange={(e) => setMeta((prev) => ({ ...prev, prizeFirst: e.target.value }))}
                  placeholder="Ej: $200.000 + Trofeos + Paletas"
                  className="rounded-xl text-xs bg-white dark:bg-slate-900"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">🥈 2° Puesto (Subcampeones)</Label>
                <Input
                  value={meta.prizeSecond}
                  onChange={(e) => setMeta((prev) => ({ ...prev, prizeSecond: e.target.value }))}
                  placeholder="Ej: $80.000 + Medallas + Indumentaria"
                  className="rounded-xl text-xs bg-white dark:bg-slate-900"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">🎁 Kit / Sorteos / Otros</Label>
                <Input
                  value={meta.prizeExtra}
                  onChange={(e) => setMeta((prev) => ({ ...prev, prizeExtra: e.target.value }))}
                  placeholder="Ej: Remera + hidratación + sorteos"
                  className="rounded-xl text-xs bg-white dark:bg-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Formato, cierre, contacto, sponsors */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Formato de Partidos</Label>
              <Input
                value={meta.matchFormat}
                onChange={(e) => setMeta((prev) => ({ ...prev, matchFormat: e.target.value }))}
                placeholder="Ej: Mín. 2 partidos · Al mejor de 3 sets con punto de oro"
                className="rounded-xl text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Cierre de Inscripciones</Label>
              <Input
                value={meta.registrationDeadline}
                onChange={(e) => setMeta((prev) => ({ ...prev, registrationDeadline: e.target.value }))}
                placeholder="Ej: Jueves 20:00 hs o hasta agotar cupos"
                className="rounded-xl text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">WhatsApp de Consultas del Torneo</Label>
              <Input
                value={meta.contactPhone}
                onChange={(e) => setMeta((prev) => ({ ...prev, contactPhone: e.target.value }))}
                placeholder="Opcional (si se deja vacío usa el del club)"
                className="rounded-xl text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Sponsors / Auspiciantes (separados por coma)</Label>
              <Input
                value={meta.sponsors}
                onChange={(e) => setMeta((prev) => ({ ...prev, sponsors: e.target.value }))}
                placeholder="Ej: Bullpadel, Gatorade, Padel Shop"
                className="rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Reglamento y Notas Importantes</Label>
            <textarea
              rows={3}
              value={meta.rules}
              onChange={(e) => setMeta((prev) => ({ ...prev, rules: e.target.value }))}
              placeholder="Ej: Presentarse 15 min antes del partido. Tolerancia máxima 10 min. Se exige DNI para validar categoría."
              className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={saving}
              className="bg-[var(--color-primary)] text-[var(--color-primary-foreground)] font-black rounded-xl px-6 gap-2"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Guardando...' : 'Guardar Portada e Información'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
