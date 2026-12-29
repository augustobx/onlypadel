'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { generateZonesAndSchedule } from '@/actions/tournament-engine';
import { getCourts } from '@/actions/courts';
import { Settings, Loader2, Shuffle, ListOrdered, Hand } from 'lucide-react';
import { format } from 'date-fns';
import type { CourtView, TournamentCategoryView } from '@/lib/tournaments/types';
import type { ZoneDistributionMode } from '@/lib/tournaments/rules';

type ZoneConfig = {
  name: string;
  dateStr: string;
  timeStr: string;
  intervalMinutes: number;
  courtId: string;
};

export default function TournamentZonesGeneratorModal({ category, tournamentStartDate }: { category: Pick<TournamentCategoryView, 'id' | 'name'> & Partial<Pick<TournamentCategoryView, 'teams'>>, tournamentStartDate: Date }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [courts, setCourts] = useState<CourtView[]>([]);

  const registeredCount = (category.teams || []).filter((t) => t.player1?.phone !== 'DUMMY_PLAZA').length;
  const [numZones, setNumZones] = useState(2);
  const [teamsPerZone, setTeamsPerZone] = useState(3);
  const [distributionMode, setDistributionMode] = useState<ZoneDistributionMode>(registeredCount > 0 ? 'RANDOM' : 'BALANCED');
  const [zonesConfig, setZonesConfig] = useState<ZoneConfig[]>([]);

  const buildZoneConfig = (count: number, courtList: CourtView[] = courts) => {
    const defaultDate = format(new Date(tournamentStartDate), 'yyyy-MM-dd');
    return Array.from({ length: count }).map((_, i) => ({
        name: `Zona ${String.fromCharCode(65 + i)}`,
        dateStr: defaultDate,
        timeStr: '09:00',
        intervalMinutes: 40,
        courtId: courtList.length > 0 ? (courtList[i % courtList.length]?.id || courtList[0]?.id || '') : ''
    }));
  };

  const handleOpen = async () => {
    const res = await getCourts();
    const fetchedCourts = (res.success && res.data) ? res.data : [];
    setCourts(fetchedCourts);
    const suggestedZones = registeredCount >= 6 ? Math.max(2, Math.ceil(registeredCount / teamsPerZone)) : numZones;
    setNumZones(suggestedZones);
    setDistributionMode(registeredCount > 0 ? 'RANDOM' : 'BALANCED');
    setZonesConfig(buildZoneConfig(suggestedZones, fetchedCourts));
    setOpen(true);
  };

  const handleConfigChange = <K extends keyof ZoneConfig>(index: number, field: K, value: ZoneConfig[K]) => {
    setZonesConfig((current) => current.map((zone, zoneIndex) => zoneIndex === index ? { ...zone, [field]: value } : zone));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirm('¿Generar Zonas? Se reemplazará el fixture y partidos existentes en esta categoría.')) return;
    
    setLoading(true);

    const formattedConfig = zonesConfig.map(zc => ({
      name: zc.name,
      startTime: `${zc.dateStr}T${zc.timeStr}:00-03:00`,
      intervalMinutes: zc.intervalMinutes,
      courtId: zc.courtId || null,
    }));

    const res = await generateZonesAndSchedule(category.id, {
      numZones,
      teamsPerZone,
      distributionMode,
      zonesConfig: formattedConfig
    });

    setLoading(false);
    if (res.success) {
      setOpen(false);
      router.refresh();
    } else {
      alert(res.error || 'Error al generar zonas');
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button 
        onClick={handleOpen}
        variant="secondary"
        size="sm" 
        className="whitespace-nowrap"
      >
        <Settings className="w-4 h-4 mr-1" /> Generar Zonas
      </Button>

      <DialogContent className="w-[95vw] sm:max-w-xl max-h-[90vh] overflow-y-auto bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 p-4 sm:p-6 rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
            Configurar Zonas y Horarios - {category.name}
          </DialogTitle>
          {registeredCount > 0 && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">
              Hay {registeredCount} {registeredCount === 1 ? 'pareja inscripta' : 'parejas inscriptas'} listas para ubicar en zonas.
            </p>
          )}
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6 pt-2">
          {/* MODO DE ARMADO DE ZONAS */}
          <div className="space-y-2">
            <Label className="text-slate-600 dark:text-slate-300 font-bold text-xs uppercase tracking-wider">
              Modo de Armado de Zonas
            </Label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setDistributionMode('RANDOM')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  distributionMode === 'RANDOM'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500/40'
                    : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center gap-1.5 font-black text-xs text-slate-900 dark:text-white">
                  <Shuffle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Sorteo Aleatorio</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                  Mezcla al azar las parejas inscriptas y las reparte parejo.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setDistributionMode('BALANCED')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  distributionMode === 'BALANCED'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500/40'
                    : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center gap-1.5 font-black text-xs text-slate-900 dark:text-white">
                  <ListOrdered className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Por Inscripción</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                  Reparte en orden serpentina según orden de anotación.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setDistributionMode('MANUAL')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  distributionMode === 'MANUAL'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500/40'
                    : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center gap-1.5 font-black text-xs text-slate-900 dark:text-white">
                  <Hand className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Armado Manual</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                  Crea zonas vacías con horarios para ubicar cada pareja a mano.
                </p>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="space-y-1.5">
              <Label className="text-slate-600 dark:text-slate-300 font-bold text-xs uppercase tracking-wider">Cantidad de Zonas</Label>
              <Input 
                type="number" min={1} max={16} required
                value={numZones} 
                onChange={e => {
                  const val = Number(e.target.value);
                  setNumZones(val);
                  setZonesConfig(buildZoneConfig(val));
                }} 
                className="h-11 text-center font-bold bg-slate-50 dark:bg-slate-900 text-base"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-600 dark:text-slate-300 font-bold text-xs uppercase tracking-wider">Plazas por Zona</Label>
              <Input 
                type="number" min={2} max={12} required
                value={teamsPerZone} 
                onChange={e => setTeamsPerZone(Number(e.target.value))} 
                className="h-11 text-center font-bold bg-slate-50 dark:bg-slate-900 text-base"
              />
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="font-bold border-b pb-2 dark:text-white dark:border-slate-800 text-sm">Configuración de Horarios por Zona</h3>
            {zonesConfig.map((zc, idx) => (
              <div key={idx} className="p-4 bg-white dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                <h4 className="font-black text-emerald-600 dark:text-emerald-400">{zc.name}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Fecha de Inicio</Label>
                    <Input 
                      type="date" required value={zc.dateStr}
                      onChange={e => handleConfigChange(idx, 'dateStr', e.target.value)}
                      className="h-10 text-sm bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Hora de Inicio</Label>
                    <Input 
                      type="time" required value={zc.timeStr}
                      onChange={e => handleConfigChange(idx, 'timeStr', e.target.value)}
                      className="h-10 text-sm bg-slate-50 dark:bg-slate-900 font-bold"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Duración Turno (min)</Label>
                    <Input 
                      type="number" required value={zc.intervalMinutes} min={15}
                      onChange={e => handleConfigChange(idx, 'intervalMinutes', Number(e.target.value))}
                      className="h-10 text-sm bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Cancha</Label>
                    <select
                      required
                      value={zc.courtId}
                      onChange={e => handleConfigChange(idx, 'courtId', e.target.value)}
                      className="w-full h-10 px-3 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                    >
                      <option value="">Seleccionar cancha...</option>
                      {courts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-4 border-t dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="w-full sm:w-auto h-11">
              Cancelar
            </Button>
            <Button type="submit" disabled={loading} className="w-full sm:w-auto h-11 bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Generar Zonas y Fixture
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
