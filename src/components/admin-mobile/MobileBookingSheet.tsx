'use client';

import { useEffect, useState } from 'react';
import { X, Calendar, Clock, MapPin, Loader2, Lock, Repeat, CheckCircle2 } from 'lucide-react';
import { createAdminBooking, getAdminCalendarData } from '@/actions/admin-calendar';
import AdminPlayerPicker, { type AdminPlayer } from '@/components/AdminPlayerPicker';

export interface MobileCourtOption {
  id: string;
  name: string;
}

interface MobileBookingSheetProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  courts: MobileCourtOption[];
  initialCourtId?: string;
  initialDateStr: string;
  initialStartTime?: string;
  initialEndTime?: string;
}

export default function MobileBookingSheet({
  open,
  onClose,
  onSuccess,
  courts,
  initialCourtId,
  initialDateStr,
  initialStartTime,
  initialEndTime,
}: MobileBookingSheetProps) {
  const [type, setType] = useState<'RESERVA' | 'FIJO' | 'BLOQUEO'>('RESERVA');
  const [courtId, setCourtId] = useState(initialCourtId || courts[0]?.id || '');
  const [dateStr, setDateStr] = useState(initialDateStr);
  const [startTime, setStartTime] = useState(initialStartTime || '');
  const [endTime, setEndTime] = useState(initialEndTime || '');
  const [freeSlots, setFreeSlots] = useState<{ time: string; endTime: string }[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [selectedPlayer, setSelectedPlayer] = useState<AdminPlayer | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'TRANSFER' | 'MERCADOPAGO' | 'PENDING'>('CASH');
  const [amountPaid, setAmountPaid] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setType('RESERVA');
    setCourtId(initialCourtId || courts[0]?.id || '');
    setDateStr(initialDateStr);
    setStartTime(initialStartTime || '');
    setEndTime(initialEndTime || '');
    setSelectedPlayer(null);
    setBlockReason('');
    setPaymentMethod('CASH');
    setAmountPaid('');
    setError('');
  }, [open, initialCourtId, initialDateStr, initialStartTime, initialEndTime, courts]);

  useEffect(() => {
    if (!open || !courtId || !dateStr) return;
    let active = true;
    setLoadingSlots(true);
    getAdminCalendarData(courtId, dateStr)
      .then((res) => {
        if (!active) return;
        const slots =
          res.success && res.data?.[0]?.slots
            ? res.data[0].slots
                .filter((s: any) => s.status === 'FREE')
                .map((s: any) => ({ time: s.time, endTime: s.endTime }))
            : [];
        setFreeSlots(slots);
        if (!initialStartTime && slots.length > 0 && !slots.some((s: any) => s.time === startTime)) {
          setStartTime(slots[0].time);
          setEndTime(slots[0].endTime);
        }
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [open, courtId, dateStr]);

  if (!open) return null;

  const handleSlotPick = (slot: { time: string; endTime: string }) => {
    setStartTime(slot.time);
    setEndTime(slot.endTime);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!courtId || !dateStr || !startTime) {
      setError('Seleccioná cancha, fecha y horario.');
      return;
    }

    if (type !== 'BLOQUEO' && !selectedPlayer) {
      setError('Buscá o registrá un jugador antes de confirmar.');
      return;
    }

    let computedEnd = endTime;
    if (!computedEnd) {
      const d = new Date(`${dateStr}T${startTime}:00-03:00`);
      d.setMinutes(d.getMinutes() + 90);
      computedEnd = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }

    setSubmitting(true);
    const res = await createAdminBooking({
      courtId,
      dateStr,
      startTimeStr: startTime,
      endTimeStr: computedEnd,
      type,
      userId: type !== 'BLOQUEO' ? selectedPlayer?.id : undefined,
      clientName:
        type === 'BLOQUEO'
          ? blockReason.trim() || 'Bloqueo de cancha'
          : `${selectedPlayer?.name || ''} ${selectedPlayer?.lastName || ''}`.trim(),
      clientPhone: type !== 'BLOQUEO' ? selectedPlayer?.phone || undefined : undefined,
      paymentMethod: type === 'RESERVA' ? paymentMethod : undefined,
      amountPaid: type === 'RESERVA' ? Number(amountPaid) || 0 : undefined,
      notes: type === 'BLOQUEO' ? blockReason.trim() || 'Bloqueo' : 'Cargado desde Admin Móvil',
    });

    setSubmitting(false);
    if (res.success) {
      onSuccess();
      onClose();
    } else {
      setError(res.error || 'No se pudo guardar el turno.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end justify-center animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[var(--card,#ffffff)] text-[var(--card-foreground,#0f172a)] rounded-t-3xl border-t border-[var(--border,#e2e8f0)] max-h-[92dvh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Handle + Header */}
        <div className="pt-2.5 pb-3 px-5 border-b border-[var(--border,#e2e8f0)] shrink-0">
          <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3" />
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-black tracking-tight">Nueva Reserva</h2>
              <p className="text-xs text-muted-foreground">Carga rápida desde celular</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-muted hover:opacity-80"
              aria-label="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4 pb-8">
          {error && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold">
              ⚠️ {error}
            </div>
          )}

          {/* Tipo */}
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'RESERVA', label: 'Reserva', icon: CheckCircle2 },
              { id: 'FIJO', label: 'Abono Fijo', icon: Repeat },
              { id: 'BLOQUEO', label: 'Bloqueo', icon: Lock },
            ] as const).map((item) => {
              const Icon = item.icon;
              const active = type === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setType(item.id)}
                  className={`py-2.5 px-2 rounded-2xl border text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
                    active
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent shadow-sm'
                      : 'bg-muted/50 text-muted-foreground border-border'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Cancha y Fecha */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> Cancha
              </label>
              <select
                value={courtId}
                onChange={(e) => {
                  setCourtId(e.target.value);
                  setStartTime('');
                  setEndTime('');
                }}
                className="w-full h-11 px-3 rounded-2xl bg-muted/50 border border-border text-xs font-bold outline-none"
              >
                {courts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> Fecha
              </label>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => {
                  setDateStr(e.target.value);
                  setStartTime('');
                  setEndTime('');
                }}
                className="w-full h-11 px-3 rounded-2xl bg-muted/50 border border-border text-xs font-bold outline-none"
                required
              />
            </div>
          </div>

          {/* Horarios Libres */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> Horario Disponible
              </label>
              {startTime && (
                <span className="text-[11px] font-black text-[var(--color-primary)]">
                  {startTime} {endTime ? `– ${endTime}` : ''} hs
                </span>
              )}
            </div>

            {loadingSlots ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-3">
                <Loader2 className="w-4 h-4 animate-spin" /> Buscando horarios libres...
              </div>
            ) : freeSlots.length > 0 ? (
              <div className="grid grid-cols-3 gap-2 max-h-40 overflow-y-auto pr-1">
                {freeSlots.map((slot) => {
                  const isSel = startTime === slot.time;
                  return (
                    <button
                      key={slot.time}
                      type="button"
                      onClick={() => handleSlotPick(slot)}
                      className={`py-2.5 px-2 rounded-xl text-xs font-black border transition-all ${
                        isSel
                          ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent shadow-sm'
                          : 'bg-muted/40 border-border text-foreground hover:border-[var(--color-primary)]'
                      }`}
                    >
                      {slot.time}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs font-semibold text-amber-600 dark:text-amber-400">
                No hay turnos libres en esa cancha para la fecha seleccionada.
              </div>
            )}
          </div>

          {/* Jugador o Motivo de bloqueo */}
          {type === 'BLOQUEO' ? (
            <div className="space-y-1.5">
              <label className="text-xs font-bold">Motivo del bloqueo</label>
              <input
                type="text"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Ej: Lluvia, Mantenimiento, Torneo..."
                className="w-full h-11 px-3.5 rounded-2xl bg-muted/50 border border-border text-sm font-medium outline-none"
                required
              />
            </div>
          ) : (
            <AdminPlayerPicker
              selectedPlayer={selectedPlayer}
              onSelect={setSelectedPlayer}
              required
            />
          )}

          {/* Pago (solo reserva normal) */}
          {type === 'RESERVA' && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground">Medio de pago</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as any)}
                  className="w-full h-11 px-3 rounded-2xl bg-muted/50 border border-border text-xs font-bold outline-none"
                >
                  <option value="CASH">💵 Efectivo</option>
                  <option value="TRANSFER">🏦 Transferencia</option>
                  <option value="MERCADOPAGO">💳 MercadoPago</option>
                  <option value="PENDING">⏳ Pendiente</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground">Monto ($)</label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  placeholder="0"
                  className="w-full h-11 px-3 rounded-2xl bg-muted/50 border border-border text-sm font-bold outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !startTime}
            className="w-full h-13 py-3.5 rounded-2xl font-black text-sm shadow-lg flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50"
            style={{
              backgroundColor: 'var(--color-primary)',
              color: 'var(--color-primary-foreground)',
            }}
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Guardando...
              </>
            ) : type === 'BLOQUEO' ? (
              'Confirmar Bloqueo'
            ) : type === 'FIJO' ? (
              'Crear Abono Fijo (6 meses)'
            ) : (
              'Confirmar Reserva'
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
