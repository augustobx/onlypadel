'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  X, Phone, MessageCircle, CalendarClock, Trash2, Unlock,
  MapPin, Clock, Loader2, GraduationCap, Repeat, Lock, CheckCircle2, AlertCircle
} from 'lucide-react';
import {
  cancelAdminBooking,
  getAdminCalendarData,
  releaseFixedBookingOccurrence,
  rescheduleAdminBooking,
} from '@/actions/admin-calendar';
import type { MobileCourtOption } from './MobileBookingSheet';

export interface MobileSlotSelection {
  courtId: string;
  courtName: string;
  dateStr: string;
  time: string;
  endTime: string;
  status: string;
  booking: any;
}

interface MobileSlotActionSheetProps {
  slot: MobileSlotSelection | null;
  courts: MobileCourtOption[];
  onClose: () => void;
  onUpdated: () => void;
}

export default function MobileSlotActionSheet({
  slot,
  courts,
  onClose,
  onUpdated,
}: MobileSlotActionSheetProps) {
  const [mode, setMode] = useState<'detail' | 'reschedule'>('detail');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Reprogramar
  const [targetCourtId, setTargetCourtId] = useState('');
  const [targetDateStr, setTargetDateStr] = useState('');
  const [targetTime, setTargetTime] = useState('');
  const [targetEndTime, setTargetEndTime] = useState('');
  const [availableSlots, setAvailableSlots] = useState<{ time: string; endTime: string }[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  useEffect(() => {
    if (!slot) return;
    setMode('detail');
    setFeedback('');
    setTargetCourtId(slot.courtId);
    setTargetDateStr(slot.dateStr);
    setTargetTime('');
    setTargetEndTime('');
  }, [slot]);

  useEffect(() => {
    if (!slot || mode !== 'reschedule' || !targetCourtId || !targetDateStr) return;
    let active = true;
    setLoadingSlots(true);
    getAdminCalendarData(targetCourtId, targetDateStr)
      .then((res) => {
        if (!active) return;
        const free =
          res.success && res.data?.[0]?.slots
            ? res.data[0].slots
                .filter((s: any) => s.status === 'FREE')
                .map((s: any) => ({ time: s.time, endTime: s.endTime }))
            : [];
        setAvailableSlots(free);
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [slot, mode, targetCourtId, targetDateStr]);

  if (!slot) return null;

  const b = slot.booking;
  const playerName = b?.user
    ? `${b.user.name || ''} ${b.user.lastName || ''}`.trim() || 'Sin nombre'
    : 'Bloqueo';
  const rawPhone = b?.user?.phone || '';
  const digitsPhone = rawPhone.replace(/\D/g, '');
  const isFixed = slot.status === 'FIXED' || b?.isFixed;
  const isClass = slot.status === 'CLASS' || b?.isClass;
  const isBlocked = slot.status === 'BLOCKED';
  const canReschedule = !isFixed && !isClass && !isBlocked && Boolean(b?.id);

  const handleCancelBooking = async (notifyReleased: boolean) => {
    if (!b?.id) return;
    if (!window.confirm(isBlocked ? '¿Quitar este bloqueo?' : '¿Cancelar esta reserva?')) return;
    setBusy(true);
    setFeedback('');
    const res = await cancelAdminBooking(b.id, notifyReleased);
    setBusy(false);
    if (res.success) {
      onUpdated();
      onClose();
    } else {
      setFeedback(res.error || 'No se pudo cancelar.');
    }
  };

  const handleReleaseFixedToday = async () => {
    const fixedId = b?.fixedBookingId || b?.id;
    if (!fixedId) return;
    if (!window.confirm(`¿Liberar este turno fijo solo para el ${slot.dateStr} y publicarlo como disponible?`)) return;
    setBusy(true);
    setFeedback('');
    const res = await releaseFixedBookingOccurrence({
      fixedBookingId: fixedId,
      courtId: slot.courtId,
      dates: [slot.dateStr],
      startTimeStr: slot.time,
      endTimeStr: slot.endTime,
      notifyApp: true,
    });
    setBusy(false);
    if (res.success) {
      onUpdated();
      onClose();
    } else {
      setFeedback(res.error || 'No se pudo liberar el turno fijo.');
    }
  };

  const handleConfirmReschedule = async () => {
    if (!b?.id || !targetCourtId || !targetDateStr || !targetTime) {
      setFeedback('Elegí fecha, cancha y horario destino.');
      return;
    }
    setBusy(true);
    setFeedback('');
    const res = await rescheduleAdminBooking({
      bookingId: b.id,
      newCourtId: targetCourtId,
      newDateStr: targetDateStr,
      newStartTimeStr: targetTime,
      newEndTimeStr: targetEndTime || undefined,
    });
    setBusy(false);
    if (res.success) {
      onUpdated();
      onClose();
    } else {
      setFeedback(res.error || 'No se pudo reprogramar.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end justify-center animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[var(--card,#ffffff)] text-[var(--card-foreground,#0f172a)] rounded-t-3xl border-t border-[var(--border,#e2e8f0)] max-h-[90dvh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-2.5 pb-3 px-5 border-b border-[var(--border,#e2e8f0)] shrink-0">
          <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 mb-1">
                {slot.status === 'CONFIRMED' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3 h-3" /> Confirmado
                  </span>
                )}
                {slot.status === 'PENDING' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    <AlertCircle className="w-3 h-3" /> Pendiente
                  </span>
                )}
                {isFixed && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-500/15 text-purple-600 dark:text-purple-400">
                    <Repeat className="w-3 h-3" /> Abono Fijo
                  </span>
                )}
                {isClass && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
                    <GraduationCap className="w-3 h-3" /> Clase
                  </span>
                )}
                {isBlocked && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-500/20 text-slate-600 dark:text-slate-300">
                    <Lock className="w-3 h-3" /> Bloqueo
                  </span>
                )}
              </div>
              <h2 className="text-lg font-black truncate">{playerName}</h2>
              <p className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {slot.courtName}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {slot.time} – {slot.endTime} hs</span>
              </p>
            </div>
            <button type="button" onClick={onClose} className="p-2 rounded-xl bg-muted">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5 space-y-4 pb-8">
          {feedback && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-bold">
              ⚠️ {feedback}
            </div>
          )}

          {mode === 'detail' ? (
            <>
              {/* Info adicional */}
              <div className="rounded-2xl bg-muted/50 border border-border p-3.5 space-y-2 text-xs">
                {rawPhone && !isClass && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground font-semibold">Teléfono</span>
                    <span className="font-bold">{rawPhone}</span>
                  </div>
                )}
                {b?.totalAmount !== undefined && Number(b.totalAmount) > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground font-semibold">Importe</span>
                    <span className="font-black text-emerald-600 dark:text-emerald-400">
                      ${Number(b.totalAmount).toLocaleString('es-AR')}
                    </span>
                  </div>
                )}
                {b?.description && (
                  <div className="pt-1 border-t border-border/60">
                    <span className="text-muted-foreground font-semibold block mb-0.5">Detalle</span>
                    <p className="font-medium text-foreground">{b.description}</p>
                  </div>
                )}
              </div>

              {/* Contacto 1-tap */}
              {digitsPhone && !isClass && !isBlocked && (
                <div className="grid grid-cols-2 gap-2.5">
                  <a
                    href={`https://wa.me/${digitsPhone}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-3 px-4 rounded-2xl bg-[#25D366] text-white font-black text-xs flex items-center justify-center gap-2 active:scale-95 transition-transform"
                  >
                    <MessageCircle className="w-4 h-4" /> WhatsApp
                  </a>
                  <a
                    href={`tel:${digitsPhone}`}
                    className="py-3 px-4 rounded-2xl bg-muted border border-border text-foreground font-black text-xs flex items-center justify-center gap-2 active:scale-95 transition-transform"
                  >
                    <Phone className="w-4 h-4" /> Llamar
                  </a>
                </div>
              )}

              {/* Acciones operativas */}
              <div className="space-y-2.5 pt-1">
                {canReschedule && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setMode('reschedule')}
                    className="w-full py-3.5 px-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <CalendarClock className="w-4 h-4" /> Reprogramar Turno
                  </button>
                )}

                {isFixed && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleReleaseFixedToday}
                    className="w-full py-3.5 px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
                    Liberar Turno Fijo Solo Hoy
                  </button>
                )}

                {isClass && (
                  <Link
                    href="/admin/clases"
                    className="w-full py-3.5 px-4 rounded-2xl bg-cyan-600 text-white font-black text-xs flex items-center justify-center gap-2"
                  >
                    <GraduationCap className="w-4 h-4" /> Gestionar Clase
                  </Link>
                )}

                {!isFixed && !isClass && b?.id && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCancelBooking(!isBlocked)}
                    className="w-full py-3.5 px-4 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-black text-xs flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                    {isBlocked ? 'Quitar Bloqueo' : 'Cancelar y Liberar Turno'}
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground">Nueva Cancha</label>
                  <select
                    value={targetCourtId}
                    onChange={(e) => {
                      setTargetCourtId(e.target.value);
                      setTargetTime('');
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
                  <label className="text-[11px] font-bold text-muted-foreground">Nueva Fecha</label>
                  <input
                    type="date"
                    value={targetDateStr}
                    onChange={(e) => {
                      setTargetDateStr(e.target.value);
                      setTargetTime('');
                    }}
                    className="w-full h-11 px-3 rounded-2xl bg-muted/50 border border-border text-xs font-bold outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-muted-foreground">Nuevo Horario Libre</label>
                {loadingSlots ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground py-3">
                    <Loader2 className="w-4 h-4 animate-spin" /> Cargando disponibles...
                  </div>
                ) : availableSlots.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2 max-h-44 overflow-y-auto">
                    {availableSlots.map((s) => (
                      <button
                        key={s.time}
                        type="button"
                        onClick={() => {
                          setTargetTime(s.time);
                          setTargetEndTime(s.endTime);
                        }}
                        className={`py-2.5 rounded-xl text-xs font-black border ${
                          targetTime === s.time
                            ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                            : 'bg-muted/40 border-border'
                        }`}
                      >
                        {s.time}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-amber-500 font-semibold">No hay turnos libres en esa fecha/cancha.</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setMode('detail')}
                  className="py-3 rounded-2xl bg-muted font-bold text-xs"
                >
                  Volver
                </button>
                <button
                  type="button"
                  disabled={busy || !targetTime}
                  onClick={handleConfirmReschedule}
                  className="py-3 rounded-2xl font-black text-xs disabled:opacity-50 flex items-center justify-center gap-1.5"
                  style={{
                    backgroundColor: 'var(--color-primary)',
                    color: 'var(--color-primary-foreground)',
                  }}
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirmar Cambio
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
