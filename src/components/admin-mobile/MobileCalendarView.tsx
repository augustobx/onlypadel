'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  format,
  isSameMonth,
} from 'date-fns';
import { es } from 'date-fns/locale';
import {
  ChevronLeft, ChevronRight, Plus, Clock, CheckCircle2, AlertCircle,
  Repeat, Lock, GraduationCap, Loader2
} from 'lucide-react';
import { getMonthlyStats } from '@/actions/monthly-calendar';
import { getAdminCalendarData } from '@/actions/admin-calendar';
import MobileBookingSheet, { type MobileCourtOption } from './MobileBookingSheet';
import MobileSlotActionSheet, { type MobileSlotSelection } from './MobileSlotActionSheet';

export default function MobileCalendarView({
  courts,
  initialDateStr,
}: {
  courts: MobileCourtOption[];
  initialDateStr: string;
}) {
  const [currentMonth, setCurrentMonth] = useState(() => new Date(`${initialDateStr}T12:00:00`));
  const [selectedDateStr, setSelectedDateStr] = useState(initialDateStr);
  const [monthStats, setMonthStats] = useState<Record<string, number>>({});
  const [loadingMonth, setLoadingMonth] = useState(true);

  const [dayData, setDayData] = useState<any[]>([]);
  const [loadingDay, setLoadingDay] = useState(true);
  const [filterMode, setFilterMode] = useState<'ALL' | 'BOOKED' | 'FREE'>('ALL');
  const [courtFilter, setCourtFilter] = useState('ALL');

  const [bookingSheetOpen, setBookingSheetOpen] = useState(false);
  const [bookingPreset, setBookingPreset] = useState<{ courtId?: string; startTime?: string; endTime?: string }>({});
  const [selectedSlot, setSelectedSlot] = useState<MobileSlotSelection | null>(null);

  const loadMonth = useCallback(async () => {
    setLoadingMonth(true);
    try {
      const res = await getMonthlyStats(currentMonth.getFullYear(), currentMonth.getMonth() + 1);
      if (res.success && res.data) {
        setMonthStats(res.data);
      }
    } finally {
      setLoadingMonth(false);
    }
  }, [currentMonth]);

  const loadDay = useCallback(async () => {
    setLoadingDay(true);
    try {
      const res = await getAdminCalendarData('ALL', selectedDateStr);
      if (res.success && res.data) {
        setDayData(res.data);
      }
    } finally {
      setLoadingDay(false);
    }
  }, [selectedDateStr]);

  useEffect(() => {
    loadMonth();
  }, [loadMonth]);

  useEffect(() => {
    loadDay();
  }, [loadDay]);

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 1 });
    const days: Date[] = [];
    let d = start;
    while (d <= end) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [currentMonth]);

  const allSlots = useMemo(() => {
    const items: any[] = [];
    for (const c of dayData) {
      if (courtFilter !== 'ALL' && c.court.id !== courtFilter) continue;
      for (const s of c.slots || []) {
        items.push({
          courtId: c.court.id,
          courtName: c.court.name,
          time: s.time,
          endTime: s.endTime,
          status: s.status,
          booking: s.booking,
        });
      }
    }
    return items.sort((a, b) => a.time.localeCompare(b.time) || a.courtName.localeCompare(b.courtName));
  }, [dayData, courtFilter]);

  const visibleSlots = useMemo(() => {
    if (filterMode === 'BOOKED') return allSlots.filter((s) => s.status !== 'FREE');
    if (filterMode === 'FREE') return allSlots.filter((s) => s.status === 'FREE');
    return allSlots;
  }, [allSlots, filterMode]);

  const bookedCount = useMemo(() => allSlots.filter((s) => s.status !== 'FREE').length, [allSlots]);
  const freeCount = useMemo(() => allSlots.filter((s) => s.status === 'FREE').length, [allSlots]);

  const handleRefreshAll = () => {
    loadMonth();
    loadDay();
  };

  return (
    <div className="space-y-4">
      {/* Calendario Mensual Táctil */}
      <div className="rounded-3xl bg-card border border-border p-3.5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
            className="p-2 rounded-xl bg-muted/70 active:scale-95"
            aria-label="Mes anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="text-center">
            <h1 className="text-sm font-black capitalize">
              {format(currentMonth, 'MMMM yyyy', { locale: es })}
            </h1>
            {loadingMonth && (
              <p className="text-[10px] text-muted-foreground">Actualizando ocupación...</p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCurrentMonth(new Date(`${initialDateStr}T12:00:00`));
                setSelectedDateStr(initialDateStr);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-muted/70 text-[10px] font-black"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
              className="p-2 rounded-xl bg-muted/70 active:scale-95"
              aria-label="Mes siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Días semana */}
        <div className="grid grid-cols-7 gap-1 text-center">
          {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((wd) => (
            <span key={wd} className="text-[10px] font-bold uppercase text-muted-foreground py-1">
              {wd}
            </span>
          ))}
        </div>

        {/* Grilla días */}
        <div className="grid grid-cols-7 gap-1">
          {calendarDays.map((day) => {
            const dStr = format(day, 'yyyy-MM-dd');
            const inMonth = isSameMonth(day, currentMonth);
            const isSelected = dStr === selectedDateStr;
            const isToday = dStr === initialDateStr;
            const count = monthStats[dStr] || 0;

            return (
              <button
                key={dStr}
                type="button"
                onClick={() => setSelectedDateStr(dStr)}
                className={`h-12 rounded-2xl flex flex-col items-center justify-center relative transition-all active:scale-95 border ${
                  isSelected
                    ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent shadow-md'
                    : isToday
                      ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)]/40 text-foreground'
                      : inMonth
                        ? 'bg-muted/30 border-transparent text-foreground'
                        : 'bg-transparent border-transparent text-muted-foreground/40'
                }`}
              >
                <span className="text-xs font-black leading-none">{format(day, 'd')}</span>
                {count > 0 && (
                  <span
                    className={`mt-1 px-1.5 rounded-full text-[9px] font-black leading-tight ${
                      isSelected
                        ? 'bg-black/20 text-current'
                        : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Detalle del Día Seleccionado */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black capitalize">
              {format(new Date(`${selectedDateStr}T12:00:00`), "EEEE d 'de' MMMM", { locale: es })}
            </h2>
            <p className="text-[11px] text-muted-foreground font-semibold">
              {bookedCount} dados · {freeCount} libres
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setBookingPreset({ courtId: courtFilter !== 'ALL' ? courtFilter : courts[0]?.id });
              setBookingSheetOpen(true);
            }}
            className="px-3 py-2 rounded-xl font-black text-xs flex items-center gap-1 shadow-xs active:scale-95"
            style={{
              backgroundColor: 'var(--color-primary)',
              color: 'var(--color-primary-foreground)',
            }}
          >
            <Plus className="w-4 h-4" /> Reservar
          </button>
        </div>

        {/* Filtros rápidos */}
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
                filterMode === tab.id ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {courts.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setCourtFilter('ALL')}
              className={`px-3 py-1.5 rounded-full text-[11px] font-black shrink-0 border ${
                courtFilter === 'ALL'
                  ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                  : 'bg-card border-border text-muted-foreground'
              }`}
            >
              Todas
            </button>
            {courts.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCourtFilter(c.id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-black shrink-0 border ${
                  courtFilter === c.id
                    ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                    : 'bg-card border-border text-muted-foreground'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}

        {/* Turnos del día */}
        {loadingDay ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--color-primary)]" /> Cargando turnos...
          </div>
        ) : visibleSlots.length === 0 ? (
          <div className="py-10 text-center rounded-2xl bg-card border border-dashed border-border text-xs font-semibold text-muted-foreground">
            <Clock className="w-6 h-6 mx-auto mb-1.5 opacity-40" />
            Sin turnos para mostrar con este filtro.
          </div>
        ) : (
          <div className="space-y-2">
            {visibleSlots.map((slot) => {
              const key = `${slot.courtId}-${slot.time}`;
              if (slot.status === 'FREE') {
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-card border border-emerald-500/30"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-1.5 h-8 rounded-full bg-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-black font-mono">
                          {slot.time} – {slot.endTime}
                        </p>
                        <p className="text-[11px] font-bold text-muted-foreground truncate">
                          {slot.courtName} · Libre
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setBookingPreset({
                          courtId: slot.courtId,
                          startTime: slot.time,
                          endTime: slot.endTime,
                        });
                        setBookingSheetOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-xl font-black text-[11px] shrink-0"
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

              const StatusIcon =
                slot.status === 'PENDING'
                  ? AlertCircle
                  : slot.status === 'FIXED'
                    ? Repeat
                    : slot.status === 'CLASS'
                      ? GraduationCap
                      : slot.status === 'BLOCKED'
                        ? Lock
                        : CheckCircle2;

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
                  className="w-full text-left flex items-center justify-between gap-2 p-3 rounded-2xl bg-card border border-border active:scale-[0.99]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-1.5 h-9 rounded-full bg-blue-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-black font-mono">
                        {slot.time} · <span className="font-sans font-bold text-muted-foreground">{slot.courtName}</span>
                      </p>
                      <p className="text-xs font-black truncate">{playerName}</p>
                    </div>
                  </div>
                  <StatusIcon className="w-4 h-4 text-muted-foreground shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      <MobileBookingSheet
        open={bookingSheetOpen}
        onClose={() => setBookingSheetOpen(false)}
        onSuccess={handleRefreshAll}
        courts={courts}
        initialCourtId={bookingPreset.courtId}
        initialDateStr={selectedDateStr}
        initialStartTime={bookingPreset.startTime}
        initialEndTime={bookingPreset.endTime}
      />

      <MobileSlotActionSheet
        slot={selectedSlot}
        courts={courts}
        onClose={() => setSelectedSlot(null)}
        onUpdated={handleRefreshAll}
      />
    </div>
  );
}
