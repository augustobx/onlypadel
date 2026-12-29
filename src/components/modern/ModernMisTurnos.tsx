'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Ticket,
  Search,
  Calendar,
  Clock,
  MapPin,
  Share2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Plus,
} from 'lucide-react';
import {
  getBookingsByPhone,
  cancelPublicBooking,
  type ClientBookingTicket,
} from '@/actions/public-bookings';
import { shareBooking } from '@/lib/share-booking';

interface ModernMisTurnosProps {
  clubName: string;
  primaryColor: string;
  primaryForeground: string;
  authenticated: boolean;
  userPhone?: string | null;
  clientCancellations?: boolean;
  initialBookings: ClientBookingTicket[];
}

export default function ModernMisTurnos({
  clubName,
  primaryColor,
  primaryForeground,
  authenticated,
  userPhone,
  clientCancellations = true,
  initialBookings,
}: ModernMisTurnosProps) {
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [bookings, setBookings] = useState<ClientBookingTicket[]>(initialBookings);
  const [showPhoneSearch, setShowPhoneSearch] = useState(!authenticated);
  const [phone, setPhone] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchedByPhone, setSearchedByPhone] = useState(false);
  const [error, setError] = useState('');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  const upcoming = bookings
    .filter((b) => !b.isPast && b.status !== 'CANCELLED')
    .sort((a, b) => a.startIso.localeCompare(b.startIso));
  const past = bookings.filter((b) => b.isPast || b.status === 'CANCELLED');

  const visibleList = tab === 'upcoming' ? upcoming : past;

  const handlePhoneSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = phone.trim().replace(/\D/g, '');
    if (clean.length < 6) {
      setError('Ingresá un número de WhatsApp válido.');
      return;
    }
    setSearching(true);
    setError('');
    setSearchedByPhone(true);
    const res = await getBookingsByPhone(phone);
    setSearching(false);
    if (res.success && res.data) {
      setBookings(
        res.data.map((b: any) => ({
          id: b.id,
          courtName: b.courtName,
          courtSurface: '',
          dateStr: b.date,
          dateFormatted: b.date,
          time: b.time,
          endTime: '',
          status: b.status,
          totalAmount: Number(b.totalAmount || 0),
          isPast: Boolean(b.isPast),
          startIso: b.id,
        }))
      );
    } else {
      setError(res.error || 'No se pudieron consultar los turnos.');
    }
  };

  const handleCancel = async (bookingId: string) => {
    const phoneToUse = userPhone || phone;
    if (!phoneToUse) return;
    if (!window.confirm('¿Querés cancelar este turno?')) return;

    setCancellingId(bookingId);
    const res = await cancelPublicBooking(bookingId, phoneToUse);
    setCancellingId(null);
    if (res.success) {
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: 'CANCELLED' } : b))
      );
      setToast('Turno cancelado correctamente.');
      setTimeout(() => setToast(''), 3000);
    } else {
      setError(res.error || 'No se pudo cancelar el turno.');
    }
  };

  const handleShare = async (b: ClientBookingTicket) => {
    const res = await shareBooking({
      clubName,
      courtName: b.courtName,
      dateStr: b.dateFormatted,
      timeStr: b.time,
      playerName: 'Jugador',
    });
    if (res.success && res.method === 'clipboard') {
      setToast('¡Datos del turno copiados!');
      setTimeout(() => setToast(''), 2500);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight flex items-center gap-2">
            <Ticket className="w-6 h-6 text-[var(--color-primary)]" /> Mis Turnos
          </h1>
          <p className="text-xs font-medium text-muted-foreground">
            {authenticated ? 'Tus reservas activas e historial' : 'Consultá tus turnos por WhatsApp'}
          </p>
        </div>

        <Link
          href="/"
          className="px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-1 shadow-sm active:scale-95"
          style={{ backgroundColor: primaryColor, color: primaryForeground }}
        >
          <Plus className="w-4 h-4" /> Reservar
        </Link>
      </div>

      {toast && (
        <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-black text-center">
          ✓ {toast}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {/* Búsqueda por WhatsApp (abierta si no hay sesión, colapsable si hay sesión) */}
      {authenticated && (
        <button
          type="button"
          onClick={() => setShowPhoneSearch((v) => !v)}
          className="text-[11px] font-bold text-muted-foreground hover:text-foreground underline"
        >
          {showPhoneSearch ? 'Ocultar búsqueda por otro WhatsApp' : '¿Reservaste con otro número? Buscá por WhatsApp'}
        </button>
      )}

      {showPhoneSearch && (
        <form onSubmit={handlePhoneSearch} className="pro-glass-card rounded-2xl p-3.5 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="WhatsApp (ej: 3329 123456)"
              className="w-full h-11 pl-9 pr-3 rounded-xl bg-muted/50 border border-border text-xs font-bold outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              required
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-4 h-11 rounded-xl font-black text-xs shrink-0 flex items-center justify-center"
            style={{ backgroundColor: primaryColor, color: primaryForeground }}
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Buscar'}
          </button>
        </form>
      )}

      {/* Tabs Próximos / Historial */}
      {(authenticated || searchedByPhone) && (
        <>
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-muted/60 border border-border">
            <button
              type="button"
              onClick={() => setTab('upcoming')}
              className={`py-2.5 rounded-xl text-xs font-black transition-all ${
                tab === 'upcoming' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'
              }`}
            >
              Próximos ({upcoming.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('past')}
              className={`py-2.5 rounded-xl text-xs font-black transition-all ${
                tab === 'past' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'
              }`}
            >
              Historial ({past.length})
            </button>
          </div>

          {visibleList.length === 0 ? (
            <div className="pro-glass-card rounded-3xl py-14 px-6 text-center space-y-2">
              <Calendar className="w-10 h-10 mx-auto text-muted-foreground/40" />
              <p className="text-sm font-black">
                {tab === 'upcoming' ? 'No tenés turnos próximos' : 'Sin historial reciente'}
              </p>
              <p className="text-xs text-muted-foreground">
                {tab === 'upcoming'
                  ? 'Elegí día y horario para reservar tu próxima cancha.'
                  : 'Tus partidos jugados aparecerán acá.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleList.map((b) => {
                const isCancelled = b.status === 'CANCELLED';
                const canCancel = clientCancellations && !b.isPast && !isCancelled && Boolean(userPhone || phone);
                return (
                  <div
                    key={b.id}
                    className={`pro-glass-card rounded-3xl p-4 space-y-3 ${
                      isCancelled || b.isPast ? 'opacity-75' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            isCancelled
                              ? 'bg-rose-500/15 text-rose-500'
                              : b.status === 'PENDING'
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {isCancelled ? (
                            <XCircle className="w-3 h-3" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3" />
                          )}
                          {isCancelled
                            ? 'Cancelado'
                            : b.status === 'FIXED'
                              ? 'Abono Fijo'
                              : b.status === 'PENDING'
                                ? 'Pendiente'
                                : b.isPast
                                  ? 'Jugado'
                                  : 'Confirmado'}
                        </span>
                        <h3 className="font-display text-base font-extrabold mt-1.5 flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-[var(--color-primary)]" /> {b.courtName}
                        </h3>
                      </div>
                      <div className="text-right">
                        <span className="font-num text-xl font-extrabold text-[var(--color-primary)] block leading-none">
                          {b.time}
                        </span>
                        <span className="text-[11px] font-bold text-muted-foreground capitalize">
                          {b.dateFormatted}
                        </span>
                      </div>
                    </div>

                    {!isCancelled && !b.isPast && (
                      <div className="pro-ticket-divider pt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleShare(b)}
                          className="flex-1 py-2.5 rounded-xl bg-muted/60 hover:bg-muted text-xs font-black flex items-center justify-center gap-1.5 active:scale-95"
                        >
                          <Share2 className="w-3.5 h-3.5" /> Compartir
                        </button>
                        {canCancel && (
                          <button
                            type="button"
                            disabled={cancellingId === b.id}
                            onClick={() => handleCancel(b.id)}
                            className="px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs font-black active:scale-95"
                          >
                            {cancellingId === b.id ? '...' : 'Cancelar'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
