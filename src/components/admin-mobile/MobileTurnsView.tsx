'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { addDays, format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  Calendar, ChevronLeft, ChevronRight, Plus, RefreshCw,
  Clock, CheckCircle2, AlertCircle, Repeat, Lock, GraduationCap, Sparkles
} from 'lucide-react';
import { getAdminCalendarData } from '@/actions/admin-calendar';
import MobileBookingSheet, { type MobileCourtOption } from './MobileBookingSheet';
import MobileSlotActionSheet, { type MobileSlotSelection } from './MobileSlotActionSheet';
import FreeSlotsPosterModal from '@/components/marketing/FreeSlotsPosterModal';
import { InstagramIcon } from '@/components/marketing/InstagramIcon';

interface FlattenedSlot {
  courtId: string;
  courtName: string;
  time: string;
  endTime: string;
  status: string;
  booking: any;
  isReleased?: boolean;
}

export default function MobileTurnsView({
  courts,
  initialDateStr,
}: {
  courts: MobileCourtOption[];
  initialDateStr: string;
}) {
  const [selectedDateStr, setSelectedDateStr] = useState(initialDateStr);
  const [selectedCourtId, setSelectedCourtId] = useState<string>('ALL');
  const [filterMode, setFilterMode] = useState<'ALL' | 'BOOKED' | 'FREE'>('ALL');
  const [dayData, setDayData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Modales bottom-sheet
  const [bookingSheetOpen, setBookingSheetOpen] = useState(false);
  const [bookingPreset, setBookingPreset] = useState<{
    courtId?: string;
    startTime?: string;
    endTime?: string;
  }>({});
  const [selectedSlot, setSelectedSlot] = useState<MobileSlotSelection | null>(null);
  const [posterOpen, setPosterOpen] = useState(false);

  const loadDay = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminCalendarData('ALL', selectedDateStr);
      if (res.success && res.data) {
        setDayData(res.data);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedDateStr]);

  useEffect(() => {
    loadDay();
  }, [loadDay]);

  // Strip de 7 días centrada desde hoy
  const quickDays = useMemo(() => {
    const base = new Date(`${initialDateStr}T12:00:00`);
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(base, i);
      return {
        dateStr: format(d, 'yyyy-MM-dd'),
        dayShort: i === 0 ? 'Hoy' : i === 1 ? 'Mañ' : format(d, 'EEE', { locale: es }).replace('.', ''),
        dayNum: format(d, 'd'),
      };
    });
  }, [initialDateStr]);

  const allSlots: FlattenedSlot[] = useMemo(() => {
    const items: FlattenedSlot[] = [];
    for (const c of dayData) {
      if (selectedCourtId !== 'ALL' && c.court.id !== selectedCourtId) continue;
      for (const s of c.slots || []) {
        items.push({
          courtId: c.court.id,
          courtName: c.court.name,
          time: s.time,
          endTime: s.endTime,
          status: s.status,
          booking: s.booking,
          isReleased: s.isReleased,
        });
      }
    }
    return items.sort((a, b) => a.time.localeCompare(b.time) || a.courtName.localeCompare(b.courtName));
  }, [dayData, selectedCourtId]);

  const bookedCount = useMemo(() => allSlots.filter((s) => s.status !== 'FREE').length, [allSlots]);
  const freeCount = useMemo(() => allSlots.filter((s) => s.status === 'FREE').length, [allSlots]);

  const visibleSlots = useMemo(() => {
    if (filterMode === 'BOOKED') return allSlots.filter((s) => s.status !== 'FREE');
    if (filterMode === 'FREE') return allSlots.filter((s) => s.status === 'FREE');
    return allSlots;
  }, [allSlots, filterMode]);

  const shiftDate = (delta: number) => {
    const d = new Date(`${selectedDateStr}T12:00:00`);
    setSelectedDateStr(format(addDays(d, delta), 'yyyy-MM-dd'));
  };

  const openQuickBook = (slot?: FlattenedSlot) => {
    if (slot) {
      setBookingPreset({
        courtId: slot.courtId,
        startTime: slot.time,
        endTime: slot.endTime,
      });
    } else {
      setBookingPreset({
        courtId: selectedCourtId !== 'ALL' ? selectedCourtId : courts[0]?.id,
      });
    }
    setBookingSheetOpen(true);
  };

  const readableDate = useMemo(() => {
    const d = new Date(`${selectedDateStr}T12:00:00`);
    return format(d, "EEEE d 'de' MMMM", { locale: es });
  }, [selectedDateStr]);

  return (
    <div className="space-y-3.5">
      {/* Cabecera de fecha + refresh */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => shiftDate(-1)}
            className="p-2 rounded-xl bg-card border border-border active:scale-95"
            aria-label="Día anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <label className="relative flex items-center gap-1.5 px-3 py-2 rounded-xl bg-card border border-border text-xs font-black capitalize cursor-pointer min-w-0">
            <Calendar className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" />
            <span className="truncate">{readableDate}</span>
            <input
              type="date"
              value={selectedDateStr}
              onChange={(e) => e.target.value && setSelectedDateStr(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
          </label>
          <button
            type="button"
            onClick={() => shiftDate(1)}
            className="p-2 rounded-xl bg-card border border-border active:scale-95"
            aria-label="Día siguiente"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPosterOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 via-pink-500 to-purple-600 text-white text-[11px] font-black shadow-xs active:scale-95"
            title="Crear placa de turnos libres para Instagram / WhatsApp"
          >
            <InstagramIcon className="w-3.5 h-3.5" />
            <span>IG</span>
          </button>
          <button
            type="button"
            onClick={loadDay}
            disabled={loading}
            className="p-2 rounded-xl bg-card border border-border active:scale-95 shrink-0"
            aria-label="Actualizar turnos"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[var(--color-primary)]' : ''}`} />
          </button>
        </div>
      </div>

      {/* Strip de 7 días */}
      <div className="grid grid-cols-7 gap-1">
        {quickDays.map((d) => {
          const isSelected = d.dateStr === selectedDateStr;
          return (
            <button
              key={d.dateStr}
              type="button"
              onClick={() => setSelectedDateStr(d.dateStr)}
              className={`py-2 rounded-2xl flex flex-col items-center justify-center transition-all active:scale-95 border ${
                isSelected
                  ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent shadow-md'
                  : 'bg-card border-border text-foreground'
              }`}
            >
              <span className={`text-[9px] font-bold uppercase ${isSelected ? 'opacity-90' : 'text-muted-foreground'}`}>
                {d.dayShort}
              </span>
              <span className="text-sm font-black leading-tight mt-0.5">{d.dayNum}</span>
            </button>
          );
        })}
      </div>

      {/* 3 KPIs rápidos */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setFilterMode('BOOKED')}
          className={`p-3 rounded-2xl border text-left transition-all ${
            filterMode === 'BOOKED'
              ? 'border-blue-500 bg-blue-500/10'
              : 'bg-card border-border'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
            Dados
          </span>
          <span className="text-xl font-black text-blue-600 dark:text-blue-400">{bookedCount}</span>
        </button>
        <button
          type="button"
          onClick={() => setFilterMode('FREE')}
          className={`p-3 rounded-2xl border text-left transition-all ${
            filterMode === 'FREE'
              ? 'border-emerald-500 bg-emerald-500/10'
              : 'bg-card border-border'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
            Libres
          </span>
          <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">{freeCount}</span>
        </button>
        <button
          type="button"
          onClick={() => setFilterMode('ALL')}
          className={`p-3 rounded-2xl border text-left transition-all ${
            filterMode === 'ALL'
              ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
              : 'bg-card border-border'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
            Total
          </span>
          <span className="text-xl font-black text-foreground">{allSlots.length}</span>
        </button>
      </div>

      {/* Filtro por Cancha */}
      {courts.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCourtId('ALL')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-black shrink-0 border transition-all ${
              selectedCourtId === 'ALL'
                ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                : 'bg-card border-border text-muted-foreground'
            }`}
          >
            Todas ({courts.length})
          </button>
          {courts.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCourtId(c.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-black shrink-0 border transition-all ${
                selectedCourtId === c.id
                  ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                  : 'bg-card border-border text-muted-foreground'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* Segmentador Todos / Dados / Libres */}
      <div className="grid grid-cols-3 p-1 rounded-2xl bg-muted/70 border border-border">
        {([
          { id: 'ALL', label: `Todos (${allSlots.length})` },
          { id: 'BOOKED', label: `Dados (${bookedCount})` },
          { id: 'FREE', label: `Libres (${freeCount})` },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterMode(tab.id)}
            className={`py-2 rounded-xl text-[11px] font-black transition-all ${
              filterMode === tab.id
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Lista de Turnos */}
      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-18 rounded-2xl bg-card border border-border animate-pulse" />
          ))}
        </div>
      ) : visibleSlots.length === 0 ? (
        <div className="py-14 px-5 text-center rounded-3xl bg-card border border-dashed border-border space-y-2">
          <Clock className="w-8 h-8 mx-auto text-muted-foreground/50" />
          <p className="text-sm font-black">
            {filterMode === 'FREE'
              ? 'No quedan turnos libres'
              : filterMode === 'BOOKED'
                ? 'Todavía no hay turnos dados'
                : 'Sin horarios configurados para este día'}
          </p>
          <p className="text-xs text-muted-foreground">
            Podés cambiar de fecha o probar con otra cancha.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {visibleSlots.map((slot) => {
            const key = `${slot.courtId}-${slot.time}`;
            if (slot.status === 'FREE') {
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-card border border-emerald-500/30 shadow-2xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-1.5 h-10 rounded-full bg-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black font-mono">{slot.time}</span>
                        <span className="text-[11px] text-muted-foreground font-semibold">
                          – {slot.endTime}
                        </span>
                        {slot.isReleased && (
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                            Liberado
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-muted-foreground truncate">
                        {slot.courtName} · <span className="text-emerald-600 dark:text-emerald-400">Disponible</span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openQuickBook(slot)}
                    className="px-3.5 py-2 rounded-xl font-black text-xs shrink-0 active:scale-95 transition-transform shadow-xs"
                    style={{
                      backgroundColor: 'var(--color-primary)',
                      color: 'var(--color-primary-foreground)',
                    }}
                  >
                    + Reservar
                  </button>
                </div>
              );
            }

            const playerName = slot.booking?.user
              ? `${slot.booking.user.name || ''} ${slot.booking.user.lastName || ''}`.trim()
              : 'Ocupado';

            let barColor = 'bg-blue-500';
            let badgeText = 'Confirmado';
            let badgeClass = 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400';
            let StatusIcon = CheckCircle2;

            if (slot.status === 'PENDING') {
              barColor = 'bg-amber-500';
              badgeText = 'Pendiente';
              badgeClass = 'bg-amber-500/15 text-amber-600 dark:text-amber-400';
              StatusIcon = AlertCircle;
            } else if (slot.status === 'FIXED') {
              barColor = 'bg-purple-500';
              badgeText = 'Fijo';
              badgeClass = 'bg-purple-500/15 text-purple-600 dark:text-purple-400';
              StatusIcon = Repeat;
            } else if (slot.status === 'CLASS') {
              barColor = 'bg-cyan-500';
              badgeText = 'Clase';
              badgeClass = 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400';
              StatusIcon = GraduationCap;
            } else if (slot.status === 'BLOCKED') {
              barColor = 'bg-slate-500';
              badgeText = 'Bloqueo';
              badgeClass = 'bg-slate-500/15 text-slate-500';
              StatusIcon = Lock;
            }

            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  setSelectedSlot({
                    courtId: slot.courtId,
                    courtName: slot.courtName,
                    dateStr: selectedDateStr,
                    time: slot.time,
                    endTime: slot.endTime,
                    status: slot.status,
                    booking: slot.booking,
                  })
                }
                className="w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-card border border-border active:scale-[0.99] transition-all shadow-2xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-1.5 h-11 rounded-full shrink-0 ${barColor}`} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black font-mono">{slot.time}</span>
                      <span className="text-[11px] font-bold text-muted-foreground truncate">
                        {slot.courtName}
                      </span>
                    </div>
                    <p className="text-sm font-black text-foreground truncate">{playerName}</p>
                    {slot.booking?.user?.phone && (
                      <p className="text-[11px] text-muted-foreground truncate">
                        {slot.booking.user.phone}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${badgeClass}`}>
                    <StatusIcon className="w-3 h-3" /> {badgeText}
                  </span>
                  {slot.booking?.totalAmount > 0 && (
                    <span className="text-[11px] font-black text-foreground font-mono">
                      ${Number(slot.booking.totalAmount).toLocaleString('es-AR')}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Botón Flotante + Reservar */}
      <button
        type="button"
        onClick={() => openQuickBook()}
        className="fixed bottom-20 right-4 md:right-[calc(50%-15rem)] z-30 h-13 px-5 rounded-full font-black text-xs shadow-2xl flex items-center gap-2 active:scale-95 transition-transform"
        style={{
          backgroundColor: 'var(--color-primary)',
          color: 'var(--color-primary-foreground)',
        }}
      >
        <Plus className="w-5 h-5 stroke-[2.8]" /> Reservar
      </button>

      {/* Bottom Sheet Reserva */}
      <MobileBookingSheet
        open={bookingSheetOpen}
        onClose={() => setBookingSheetOpen(false)}
        onSuccess={loadDay}
        courts={courts}
        initialCourtId={bookingPreset.courtId}
        initialDateStr={selectedDateStr}
        initialStartTime={bookingPreset.startTime}
        initialEndTime={bookingPreset.endTime}
      />

      {/* Bottom Sheet Detalle / Acciones de Turno */}
      <MobileSlotActionSheet
        slot={selectedSlot}
        courts={courts}
        onClose={() => setSelectedSlot(null)}
        onUpdated={loadDay}
      />

      {/* Generador de Placa IG / WhatsApp */}
      <FreeSlotsPosterModal
        open={posterOpen}
        onClose={() => setPosterOpen(false)}
        initialDateStr={selectedDateStr}
      />
    </div>
  );
}
