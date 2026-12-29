'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Calendar as CalendarIcon,
  MapPin,
  Clock,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  User,
  Phone,
  Lock,
  Loader2,
  CreditCard,
  Share2,
  Download,
  ExternalLink,
  Zap,
  Trophy,
  ChevronRight,
  ShieldCheck,
  Users,
  Sparkles,
  Ticket,
  LogIn,
  UserPlus,
} from 'lucide-react';
import {
  getAvailableSlots,
  getAvailableSlotsByDate,
  type ClientBookingTicket,
} from '@/actions/public-bookings';
import { createBooking, getConfirmedBookingDetails } from '@/actions/bookings';
import { createPaymentPreference } from '@/actions/payments';
import { createOpenMatchFromBooking } from '@/actions/community-matches';
import { getActiveReleasedShifts, removeReleasedShift, type ReleasedShift } from '@/actions/released-shifts';
import { loginUser, registerUser, getUserSession } from '@/actions/user-auth';
import { clearBookingRequestKey, getOrCreateBookingRequestKey } from '@/lib/booking-request';
import { getGoogleCalendarUrl, downloadIcsFile } from '@/lib/calendar-export';
import { shareBooking } from '@/lib/share-booking';
import BrandBackground from '@/components/BrandBackground';
import ClubAnnouncementBoard from '@/components/ClubAnnouncementBoard';
import type { TenantBranding } from '@/lib/branding';

interface CourtOption {
  id: string;
  name: string;
  surface?: string | null;
}

interface AggregatedSlot {
  time: string;
  courts: CourtOption[];
}

interface SingleCourtSlot {
  time: string;
  status: string;
}

interface UserSession {
  id?: string;
  name?: string | null;
  lastName?: string | null;
  phone?: string | null;
  dni?: string | null;
  email?: string | null;
  category?: string | null;
}

interface ActiveTournamentSummary {
  id: string;
  name: string;
  status: string;
}

interface ModernBookingProps {
  courts: CourtOption[];
  branding: TenantBranding;
  sysSettings: any;
  session?: UserSession | null;
  today: string;
  nextBooking?: ClientBookingTicket | null;
  activeTournament?: ActiveTournamentSummary | null;
}

function formatLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function ModernBookingExperience({
  courts,
  branding,
  sysSettings,
  session,
  today,
  nextBooking,
  activeTournament,
}: ModernBookingProps) {
  const splashDuration = branding.splashDuration ?? 1800;
  const splashLogo = branding.clubLogoDark || branding.clubLogo || '';
  const hasSplashLogo = /^(https?:\/\/|\/|data:image\/)/i.test(splashLogo);
  const splashLogoSizeCls =
    branding.splashLogoSize === 'sm'
      ? 'w-20 h-20'
      : branding.splashLogoSize === 'lg'
        ? 'w-36 h-36'
        : 'w-28 h-28';

  const [showSplash, setShowSplash] = useState(branding.pwaEnabled !== false && splashDuration > 0);
  const [showFloatingAnnouncement, setShowFloatingAnnouncement] = useState(true);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date(`${today}T12:00:00`));
  const [courtFilter, setCourtFilter] = useState<string>('ALL'); // 'ALL' o court.id
  const [timeFilter, setTimeFilter] = useState<'ALL' | 'MORNING' | 'AFTERNOON' | 'NIGHT'>('ALL');

  const [aggregatedSlots, setAggregatedSlots] = useState<AggregatedSlot[]>([]);
  const [singleCourtSlots, setSingleCourtSlots] = useState<SingleCourtSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);

  // Selección activa
  const [selectedTime, setSelectedTime] = useState('');
  const [selectedCourtId, setSelectedCourtId] = useState('');
  const [pickerTime, setPickerTime] = useState(''); // cuando hay >1 cancha libre en el mismo horario

  // Turnos liberados
  const [releasedShifts, setReleasedShifts] = useState<ReleasedShift[]>([]);

  // Sesión / Checkout
  const [userSession, setUserSession] = useState<UserSession | null>(session || null);
  const [formData, setFormData] = useState({
    name: session ? `${session.name || ''} ${session.lastName || ''}`.trim() : '',
    phone: session?.phone || '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [paymentFeedback, setPaymentFeedback] = useState<'approved' | 'rejected' | 'pending' | null>(null);
  const [shareToast, setShareToast] = useState('');

  // Login inline si requireLoginToBook
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [authIdentifier, setAuthIdentifier] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authReg, setAuthReg] = useState({
    name: '',
    lastName: '',
    dni: '',
    phone: '',
    email: '',
    password: '',
    category: '8va',
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Confirmación
  const [confirmedDetails, setConfirmedDetails] = useState<{
    courtName: string;
    dateFormatted: string;
    slotTime: string;
    playerName: string;
    bookingId?: string;
  } | null>(null);

  // Comunidad "Falta 1"
  const [showCommunityModal, setShowCommunityModal] = useState(false);
  const [communitySlotsNeeded, setCommunitySlotsNeeded] = useState(1);
  const [communityLevel, setCommunityLevel] = useState(session?.category || '');
  const [communityPosition, setCommunityPosition] = useState('');
  const [communityDescription, setCommunityDescription] = useState('');
  const [communitySubmitting, setCommunitySubmitting] = useState(false);
  const [communitySuccess, setCommunitySuccess] = useState(false);
  const [communityError, setCommunityError] = useState('');

  const dateStr = useMemo(() => formatLocalDateStr(selectedDate), [selectedDate]);
  const upcomingDays = useMemo(() => {
    const base = new Date(`${today}T12:00:00`);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return d;
    });
  }, [today]);

  // Splash timer
  useEffect(() => {
    if (!showSplash) return;
    const t = window.setTimeout(() => setShowSplash(false), splashDuration);
    return () => window.clearTimeout(t);
  }, [showSplash, splashDuration]);

  // Released shifts + MP return params
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const loadReleased = () => {
      getActiveReleasedShifts()
        .then((s) => setReleasedShifts(s))
        .catch(() => {});
    };
    loadReleased();
    const timer = window.setInterval(loadReleased, 30000);

    const params = new URLSearchParams(window.location.search);
    const status = params.get('status') || params.get('collection_status');
    const bookingIdParam = params.get('booking_id') || params.get('external_reference');
    if (bookingIdParam) {
      getConfirmedBookingDetails(bookingIdParam)
        .then((res) => {
          if (res.success && res.data) setConfirmedDetails(res.data);
        })
        .catch(() => {});
    }
    if (status === 'success' || status === 'approved') {
      setPaymentFeedback('approved');
      setStep(3);
      window.history.replaceState({}, '', window.location.pathname);
    } else if (status === 'failure' || status === 'rejected') {
      setPaymentFeedback('rejected');
      setError('El pago de la seña fue cancelado o rechazado.');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (status === 'pending' || status === 'in_process') {
      setPaymentFeedback('pending');
      setStep(3);
      window.history.replaceState({}, '', window.location.pathname);
    }

    return () => window.clearInterval(timer);
  }, []);

  // Cargar disponibilidad según filtro (Todas las canchas vs Cancha específica)
  useEffect(() => {
    let active = true;
    setLoadingSlots(true);
    setPickerTime('');

    if (courtFilter === 'ALL') {
      getAvailableSlotsByDate(dateStr)
        .then((res) => {
          if (!active) return;
          setAggregatedSlots(res.success && res.data ? (res.data as AggregatedSlot[]) : []);
        })
        .finally(() => {
          if (active) setLoadingSlots(false);
        });
    } else {
      getAvailableSlots(courtFilter, dateStr)
        .then((res) => {
          if (!active) return;
          setSingleCourtSlots(res.success && res.data ? (res.data as SingleCourtSlot[]) : []);
        })
        .finally(() => {
          if (active) setLoadingSlots(false);
        });
    }

    return () => {
      active = false;
    };
  }, [dateStr, courtFilter]);

  const filterByTimeOfDay = (time: string) => {
    if (timeFilter === 'ALL') return true;
    const hr = parseInt(time.split(':')[0], 10);
    if (timeFilter === 'MORNING') return hr < 14;
    if (timeFilter === 'AFTERNOON') return hr >= 14 && hr < 19;
    return hr >= 19;
  };

  const visibleAggregated = useMemo(
    () => aggregatedSlots.filter((s) => filterByTimeOfDay(s.time)),
    [aggregatedSlots, timeFilter]
  );
  const visibleSingle = useMemo(
    () => singleCourtSlots.filter((s) => filterByTimeOfDay(s.time)),
    [singleCourtSlots, timeFilter]
  );

  const selectedCourtObj = courts.find((c) => c.id === selectedCourtId);

  const triggerHaptic = () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(10);
      } catch {}
    }
  };

  const handleAggregatedSlotClick = (slot: AggregatedSlot) => {
    triggerHaptic();
    setError('');
    if (slot.courts.length === 1) {
      setSelectedTime(slot.time);
      setSelectedCourtId(slot.courts[0].id);
      setPickerTime('');
    } else {
      setPickerTime(slot.time);
      setSelectedTime(slot.time);
      setSelectedCourtId(slot.courts[0].id);
    }
  };

  const handleSingleSlotClick = (time: string) => {
    triggerHaptic();
    setError('');
    setSelectedTime(time);
    setSelectedCourtId(courtFilter);
  };

  const requireDepositApplies = useMemo(() => {
    if (!sysSettings?.requireDeposit) return false;
    if (userSession && sysSettings?.requireDepositForRegistered === false) return false;
    return Number(sysSettings?.reservationFee || 0) > 0;
  }, [sysSettings, userSession]);

  const handleInlineLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    const fd = new FormData();
    fd.set('identifier', authIdentifier);
    fd.set('password', authPassword);
    const res = await loginUser(fd);
    if (res.success) {
      const fresh = await getUserSession();
      if (fresh) {
        setUserSession(fresh);
        setFormData({
          name: `${fresh.name || ''} ${fresh.lastName || ''}`.trim(),
          phone: fresh.phone || '',
        });
      }
    } else {
      setAuthError(res.error || 'Credenciales inválidas.');
    }
    setAuthLoading(false);
  };

  const handleInlineRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    const fd = new FormData();
    Object.entries(authReg).forEach(([k, v]) => fd.set(k, v));
    const res = await registerUser(fd);
    if (res.success) {
      const fresh = await getUserSession();
      if (fresh) {
        setUserSession(fresh);
        setFormData({
          name: `${fresh.name || ''} ${fresh.lastName || ''}`.trim(),
          phone: fresh.phone || '',
        });
      }
    } else {
      setAuthError(res.error || 'No se pudo completar el registro.');
    }
    setAuthLoading(false);
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourtId || !selectedTime) return;
    if (!formData.name.trim() || !formData.phone.trim()) {
      setError('Completá tu nombre y WhatsApp.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const chosenCourt = selectedCourtObj?.name || 'Cancha';
      const chosenDateFormatted = selectedDate.toLocaleDateString('es-AR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      });

      const bookingResult = await createBooking({
        courtId: selectedCourtId,
        date: dateStr,
        time: selectedTime,
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        requestKey: getOrCreateBookingRequestKey(selectedCourtId, dateStr, selectedTime),
      });

      if (!bookingResult.success || !bookingResult.data) {
        setError(bookingResult.error || 'Error al crear la reserva.');
        setSubmitting(false);
        return;
      }

      const { bookingId, fee, requireDeposit } = bookingResult.data;
      removeReleasedShift(selectedCourtId, dateStr, selectedTime).catch(() => {});

      const details = {
        courtName: chosenCourt,
        dateFormatted: chosenDateFormatted,
        slotTime: selectedTime,
        playerName: formData.name.trim(),
        bookingId,
      };
      setConfirmedDetails(details);

      if (requireDeposit && fee > 0) {
        const paymentResult = await createPaymentPreference(bookingId);
        if (paymentResult.success && paymentResult.init_point) {
          window.location.href = paymentResult.init_point;
          return;
        }
        setError(paymentResult.error || 'No pudimos conectar con Mercado Pago.');
        setSubmitting(false);
        return;
      }

      clearBookingRequestKey();
      setStep(3);
      setSubmitting(false);
    } catch {
      setError('Se interrumpió la conexión. Intentá nuevamente.');
      setSubmitting(false);
    }
  };

  const handleShareBooking = async () => {
    if (!confirmedDetails) return;
    const res = await shareBooking({
      clubName: branding.clubName,
      sportEmoji: branding.sportEmoji,
      courtName: confirmedDetails.courtName,
      dateStr: confirmedDetails.dateFormatted,
      timeStr: confirmedDetails.slotTime,
      playerName: confirmedDetails.playerName,
    });
    if (res.success && res.method === 'clipboard') {
      setShareToast('¡Copiado al portapapeles!');
      setTimeout(() => setShareToast(''), 2500);
    }
  };

  const buildCalendarEvent = () => {
    const start = new Date(`${dateStr}T${confirmedDetails?.slotTime || selectedTime || '18:00'}:00-03:00`);
    const end = new Date(start.getTime() + 90 * 60 * 1000);
    return {
      title: `Pádel - ${confirmedDetails?.courtName || 'Cancha'} (${branding.clubName})`,
      description: `Turno confirmado en ${branding.clubName} para ${confirmedDetails?.playerName || 'Jugador'}.`,
      location: branding.clubName,
      startDate: start,
      endDate: end,
    };
  };

  const handleCommunitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedDetails?.bookingId) return;
    setCommunitySubmitting(true);
    setCommunityError('');
    const res = await createOpenMatchFromBooking({
      bookingId: confirmedDetails.bookingId,
      slotsNeeded: communitySlotsNeeded,
      level: communityLevel.trim() || undefined,
      positionNeeded: (communityPosition as any) || undefined,
      description: communityDescription.trim() || undefined,
    });
    setCommunitySubmitting(false);
    if (res.success) {
      setCommunitySuccess(true);
    } else {
      setCommunityError(res.error || 'No se pudo compartir.');
    }
  };

  // --- SPLASH SCREEN ---
  if (showSplash) {
    if (branding.splashMode === 'full_image' && branding.splashFullImage) {
      return (
        <div className="fixed inset-0 z-[100] bg-black flex flex-col items-center justify-between p-8 animate-in fade-in duration-300">
          <Image src={branding.splashFullImage} alt={branding.splashName} fill unoptimized priority className="object-cover opacity-90" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/60" />
          <span className="relative z-10 text-xs font-black tracking-widest uppercase px-4 py-1.5 rounded-full bg-white/15 text-white backdrop-blur-md border border-white/20 mt-6">
            {branding.clubName}
          </span>
          <div className="relative z-10 text-center pb-8 space-y-2">
            <h1 className="font-display text-3xl font-extrabold text-white drop-shadow-lg">{branding.splashName}</h1>
            {branding.splashSubtitle && (
              <p className="text-xs font-bold tracking-widest uppercase text-white/80">{branding.splashSubtitle}</p>
            )}
            <div className="w-7 h-7 border-3 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin mx-auto mt-2" />
          </div>
        </div>
      );
    }

    return (
      <div className="fixed inset-0 z-[100] bg-[#030712] text-white flex flex-col items-center justify-center p-6 overflow-hidden animate-in fade-in duration-300">
        {branding.splashMode === 'blurred_bg' && (branding.splashBgImage || branding.appBgImage) && (
          <BrandBackground
            imageUrl={branding.splashBgImage || branding.appBgImage}
            blurPx={branding.splashBgBlur}
            overlayPercent={branding.splashBgOverlay}
          />
        )}
        <div className="relative z-10 flex flex-col items-center text-center">
          {hasSplashLogo ? (
            <Image
              src={splashLogo}
              alt={branding.splashName}
              width={160}
              height={160}
              unoptimized
              className={`${splashLogoSizeCls} object-contain mb-5 rounded-3xl bg-white/10 backdrop-blur-md p-3 border border-white/15 shadow-2xl animate-pulse`}
            />
          ) : (
            <div
              className="w-24 h-24 rounded-3xl flex items-center justify-center text-5xl mb-5 shadow-2xl"
              style={{ backgroundColor: branding.primaryColor, color: branding.primaryForeground }}
            >
              {branding.sportEmoji}
            </div>
          )}
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-white drop-shadow-md">
            {branding.splashName}
          </h1>
          <p className="text-xs font-bold tracking-widest uppercase mt-1" style={{ color: branding.primaryColor }}>
            {branding.splashSubtitle}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Tablón flotante de anuncios si está activo */}
      {sysSettings?.announcementActive && showFloatingAnnouncement && (
        <ClubAnnouncementBoard
          active={true}
          badge={sysSettings.announcementBadge}
          title={sysSettings.announcementTitle}
          text={sysSettings.announcementText}
          link={sysSettings.announcementLink}
          linkText={sysSettings.announcementLinkText}
          variant={sysSettings.announcementVariant}
          duration={sysSettings.announcementDuration}
          autoClose={sysSettings.announcementAutoClose}
          mode="floating"
          onClose={() => setShowFloatingAnnouncement(false)}
        />
      )}

      {/* PASO 1: HUB BENTO + RESERVA INSTANTÁNEA */}
      {step === 1 && (
        <div className="space-y-4 animate-in fade-in duration-300">
          {/* HERO BENTO COMPACTO */}
          <div className="relative rounded-[1.75rem] overflow-hidden p-5 border border-white/15 shadow-lg bg-slate-950 text-white">
            {branding.appBgImage ? (
              <BrandBackground
                imageUrl={branding.appBgImage}
                blurPx={Math.max(2, Math.round(branding.appBgBlur * 0.5))}
                overlayPercent={Math.min(78, branding.appBgOverlay + 12)}
              />
            ) : (
              <div
                className="absolute inset-0 opacity-90"
                style={{
                  background: `radial-gradient(circle at 85% 15%, ${branding.primaryColor}45 0%, transparent 55%), linear-gradient(135deg, #0b1224 0%, #050814 100%)`,
                }}
              />
            )}

            <div className="relative z-10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/12 backdrop-blur-md border border-white/15 text-[10px] font-black uppercase tracking-wider text-white/90">
                  <Sparkles className="w-3 h-3" style={{ color: branding.primaryColor }} />
                  {userSession?.name ? `Hola, ${userSession.name}` : branding.clubName}
                </span>
                {userSession?.category && (
                  <span
                    className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider"
                    style={{ backgroundColor: branding.primaryColor, color: branding.primaryForeground }}
                  >
                    Cat. {userSession.category}
                  </span>
                )}
              </div>
              <h1 className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight leading-tight drop-shadow">
                {branding.heroTitle} {branding.sportEmoji}
              </h1>
              <p className="text-xs text-slate-200/90 font-medium leading-relaxed">
                {branding.heroSubtitle}
              </p>
            </div>
          </div>

          {/* WIDGETS BENTO CONTEXTUALES (Próximo Turno + Torneo Activo) */}
          {(nextBooking || activeTournament) && (
            <div className={`grid gap-2.5 ${nextBooking && activeTournament ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {nextBooking && (
                <Link
                  href="/mis-turnos"
                  className="pro-glass-card rounded-2xl p-3.5 flex flex-col justify-between gap-2 active:scale-[0.98] transition-transform"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[var(--color-primary)] flex items-center gap-1">
                      <Ticket className="w-3.5 h-3.5" /> Próximo Turno
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="font-num text-base font-extrabold leading-tight">
                      {nextBooking.time} hs
                    </p>
                    <p className="text-[11px] font-bold text-muted-foreground truncate capitalize">
                      {nextBooking.dateFormatted} · {nextBooking.courtName}
                    </p>
                  </div>
                </Link>
              )}

              {activeTournament && sysSettings?.tournamentsEnabled && (
                <Link
                  href={`/torneos/${activeTournament.id}`}
                  className="rounded-2xl p-3.5 bg-gradient-to-br from-amber-500/20 via-amber-500/10 to-transparent border border-amber-500/35 flex flex-col justify-between gap-2 active:scale-[0.98] transition-transform"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <Trophy className="w-3.5 h-3.5" />
                      {activeTournament.status === 'ONGOING' ? 'En Vivo' : 'Torneo'}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-amber-500" />
                  </div>
                  <div>
                    <p className="text-xs font-black leading-snug line-clamp-2">{activeTournament.name}</p>
                  </div>
                </Link>
              )}
            </div>
          )}

          {/* LIVE PILL: TURNOS LIBERADOS */}
          {releasedShifts.length > 0 && (
            <div className="pro-glass-card rounded-2xl p-3.5 border-emerald-500/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                  </span>
                  <Zap className="w-3.5 h-3.5 fill-amber-400 text-amber-500" /> Turno Liberado
                </span>
                <span className="text-[10px] font-bold text-muted-foreground">¡Reservá en 1 toque!</span>
              </div>
              <div className="space-y-2">
                {releasedShifts.map((shift) => (
                  <div
                    key={shift.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-muted/50 border border-border/80"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-black truncate">
                        {shift.courtName} · <span className="font-num text-emerald-600 dark:text-emerald-400">{shift.timeStr || shift.time} hs</span>
                      </p>
                      <p className="text-[10px] font-semibold text-muted-foreground">
                        {shift.dateStr.split('-').reverse().join('/')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(new Date(`${shift.dateStr}T12:00:00`));
                        setSelectedCourtId(shift.courtId);
                        setSelectedTime(shift.timeStr || shift.time);
                        setStep(2);
                      }}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-black shrink-0 active:scale-95"
                      style={{ backgroundColor: branding.primaryColor, color: branding.primaryForeground }}
                    >
                      Reservar →
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SELECTOR DE DÍA (7 DÍAS) */}
          <div className="pro-glass-card rounded-[1.75rem] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-extrabold flex items-center gap-1.5">
                <CalendarIcon className="w-4 h-4 text-[var(--color-primary)]" /> Elegí el día
              </h2>
              <span className="text-[11px] font-bold text-muted-foreground capitalize">
                {selectedDate.toLocaleDateString('es-AR', { month: 'long' })}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {upcomingDays.map((date, idx) => {
                const isSelected = date.toDateString() === selectedDate.toDateString();
                const dayLabel =
                  idx === 0
                    ? 'Hoy'
                    : idx === 1
                      ? 'Mañ'
                      : date.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '');
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      triggerHaptic();
                      setSelectedDate(date);
                      setSelectedTime('');
                      setSelectedCourtId('');
                      setPickerTime('');
                    }}
                    className={`py-2.5 rounded-2xl flex flex-col items-center justify-center transition-all duration-150 active:scale-90 border ${
                      isSelected
                        ? 'border-transparent shadow-md scale-[1.03]'
                        : 'bg-muted/40 border-border/70 text-foreground hover:border-[var(--color-primary)]/50'
                    }`}
                    style={
                      isSelected
                        ? { backgroundColor: branding.primaryColor, color: branding.primaryForeground }
                        : undefined
                    }
                  >
                    <span className={`text-[9px] font-extrabold uppercase ${isSelected ? 'opacity-90' : 'text-muted-foreground'}`}>
                      {dayLabel}
                    </span>
                    <span className="font-num text-base font-extrabold leading-tight mt-0.5">
                      {date.getDate()}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* FILTRO POR CANCHA (TODAS POR DEFECTO) */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic();
                    setCourtFilter('ALL');
                    setSelectedTime('');
                    setSelectedCourtId('');
                  }}
                  className={`px-3.5 py-2 rounded-full text-xs font-black shrink-0 border transition-all active:scale-95 ${
                    courtFilter === 'ALL'
                      ? 'border-transparent shadow-xs'
                      : 'bg-muted/40 border-border text-muted-foreground'
                  }`}
                  style={
                    courtFilter === 'ALL'
                      ? { backgroundColor: branding.primaryColor, color: branding.primaryForeground }
                      : undefined
                  }
                >
                  ⚡ Todas las canchas
                </button>
                {courts.map((c) => {
                  const active = courtFilter === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic();
                        setCourtFilter(c.id);
                        setSelectedTime('');
                        setSelectedCourtId('');
                      }}
                      className={`px-3.5 py-2 rounded-full text-xs font-black shrink-0 border transition-all active:scale-95 ${
                        active ? 'border-transparent shadow-xs' : 'bg-muted/40 border-border text-muted-foreground'
                      }`}
                      style={
                        active
                          ? { backgroundColor: branding.primaryColor, color: branding.primaryForeground }
                          : undefined
                      }
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>

              {/* FILTRO DE FRANJA HORARIA */}
              <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-muted/50 border border-border/70">
                {([
                  { id: 'ALL', label: 'Todos' },
                  { id: 'MORNING', label: 'Mañana' },
                  { id: 'AFTERNOON', label: 'Tarde' },
                  { id: 'NIGHT', label: 'Noche' },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTimeFilter(f.id)}
                    className={`py-1.5 rounded-xl text-[11px] font-black transition-all ${
                      timeFilter === f.id
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* GRILLA DE HORARIOS CON SKELETON LOADERS */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                  Horarios disponibles
                </span>
                {!loadingSlots && courtFilter === 'ALL' && (
                  <span className="text-[11px] font-bold text-muted-foreground">
                    {visibleAggregated.length} {visibleAggregated.length === 1 ? 'horario' : 'horarios'}
                  </span>
                )}
              </div>

              {loadingSlots ? (
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div key={i} className="h-16 rounded-2xl bg-muted/60 animate-pulse" />
                  ))}
                </div>
              ) : courtFilter === 'ALL' ? (
                visibleAggregated.length === 0 ? (
                  <div className="py-10 px-4 text-center rounded-2xl bg-muted/30 border border-dashed border-border space-y-1">
                    <Clock className="w-7 h-7 mx-auto text-muted-foreground/40" />
                    <p className="text-xs font-black">No hay turnos libres en esta franja</p>
                    <p className="text-[11px] text-muted-foreground">Probá cambiando de día o tocando &quot;Todos&quot;.</p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      {visibleAggregated.map((slot) => {
                        const isSel = selectedTime === slot.time;
                        return (
                          <button
                            key={slot.time}
                            type="button"
                            onClick={() => handleAggregatedSlotClick(slot)}
                            className={`p-3 rounded-2xl border text-center transition-all duration-150 active:scale-95 flex flex-col items-center justify-center ${
                              isSel
                                ? 'border-transparent shadow-lg scale-[1.03]'
                                : 'bg-card/80 border-border hover:border-[var(--color-primary)]'
                            }`}
                            style={
                              isSel
                                ? { backgroundColor: branding.primaryColor, color: branding.primaryForeground }
                                : undefined
                            }
                          >
                            <span className="font-num text-base font-extrabold leading-none">
                              {slot.time}
                            </span>
                            <span className={`text-[10px] font-bold mt-1 ${isSel ? 'opacity-90' : 'text-emerald-600 dark:text-emerald-400'}`}>
                              {slot.courts.length === 1
                                ? slot.courts[0].name
                                : `${slot.courts.length} canchas`}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Selector rápido de cancha cuando el horario tiene 2+ canchas libres */}
                    {pickerTime && (() => {
                      const slotObj = visibleAggregated.find((s) => s.time === pickerTime);
                      if (!slotObj || slotObj.courts.length <= 1) return null;
                      return (
                        <div className="p-3.5 rounded-2xl bg-muted/50 border border-[var(--color-primary)]/40 space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
                          <p className="text-[11px] font-black flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                            Elegí tu cancha para las <span className="font-num">{pickerTime} hs</span>:
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            {slotObj.courts.map((c) => {
                              const active = selectedCourtId === c.id;
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic();
                                    setSelectedCourtId(c.id);
                                  }}
                                  className={`p-2.5 rounded-xl text-left border transition-all active:scale-95 ${
                                    active
                                      ? 'border-transparent shadow-sm'
                                      : 'bg-card border-border text-foreground'
                                  }`}
                                  style={
                                    active
                                      ? { backgroundColor: branding.primaryColor, color: branding.primaryForeground }
                                      : undefined
                                  }
                                >
                                  <p className="text-xs font-black truncate">{c.name}</p>
                                  <p className="text-[10px] opacity-75 truncate">{c.surface || 'Piso Sintético'}</p>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </>
                )
              ) : visibleSingle.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-2xl bg-muted/30 border border-dashed border-border space-y-1">
                  <Clock className="w-7 h-7 mx-auto text-muted-foreground/40" />
                  <p className="text-xs font-black">Sin horarios en esta franja</p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {visibleSingle.map((slot) => {
                    const isAvail = slot.status === 'AVAILABLE';
                    const isSel = isAvail && selectedTime === slot.time && selectedCourtId === courtFilter;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!isAvail}
                        onClick={() => handleSingleSlotClick(slot.time)}
                        className={`relative p-3 rounded-2xl border text-center transition-all flex flex-col items-center justify-center ${
                          isAvail
                            ? isSel
                              ? 'border-transparent shadow-lg scale-[1.03]'
                              : 'bg-card/80 border-border hover:border-[var(--color-primary)] active:scale-95'
                            : 'bg-muted/30 border-border/40 opacity-45 cursor-not-allowed'
                        }`}
                        style={
                          isSel
                            ? { backgroundColor: branding.primaryColor, color: branding.primaryForeground }
                            : undefined
                        }
                      >
                        <span className="font-num text-base font-extrabold leading-none">{slot.time}</span>
                        <span className="text-[9px] font-bold uppercase mt-1 opacity-80">
                          {isAvail
                            ? isSel
                              ? 'Elegido'
                              : 'Libre'
                            : slot.status === 'FIXED'
                              ? 'Fijo'
                              : slot.status === 'CLASS'
                                ? 'Clase'
                                : 'Ocupado'}
                        </span>
                        {!isAvail && <Lock className="w-3 h-3 absolute top-1.5 right-1.5 opacity-40" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* STICKY CTA INFERIOR SOBRE LA BOTTOM DOCK */}
          {selectedTime && selectedCourtId && (
            <div className="fixed bottom-[5.25rem] inset-x-0 z-30 px-4 flex justify-center pointer-events-none animate-in slide-in-from-bottom-3 duration-200">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic();
                  setStep(2);
                }}
                className="w-full max-w-md pointer-events-auto h-14 px-5 rounded-2xl shadow-2xl flex items-center justify-between font-black text-sm active:scale-[0.98] transition-transform"
                style={{ backgroundColor: branding.primaryColor, color: branding.primaryForeground }}
              >
                <div className="text-left leading-tight">
                  <p className="text-[10px] uppercase font-extrabold opacity-85">
                    {selectedCourtObj?.name || 'Cancha'} · {selectedDate.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' })}
                  </p>
                  <p className="font-num text-base font-extrabold">{selectedTime} hs</p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-black">
                  Continuar <ArrowRight className="w-4 h-4" />
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* PASO 2: CHECKOUT TRANSPARENTE */}
      {step === 2 && (
        <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-200">
          <button
            type="button"
            onClick={() => setStep(1)}
            className="inline-flex items-center gap-1.5 text-xs font-black text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-4 h-4" /> Cambiar horario
          </button>

          {/* Resumen Ticket */}
          <div className="pro-glass-card rounded-[1.75rem] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-widest text-[var(--color-primary)]">
                Resumen de tu Turno
              </span>
              <span className="font-num text-lg font-extrabold">{selectedTime} hs</span>
            </div>
            <div className="pro-ticket-divider pt-3 flex items-center justify-between text-xs">
              <div>
                <p className="font-black text-sm">{selectedCourtObj?.name || 'Cancha'}</p>
                <p className="text-muted-foreground capitalize font-semibold">
                  {selectedDate.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })}
                </p>
              </div>
              {requireDepositApplies && (
                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase text-muted-foreground block">Seña</span>
                  <span className="font-num text-base font-extrabold text-[var(--color-primary)]">
                    ${Number(sysSettings?.reservationFee || 0).toLocaleString('es-AR')}
                  </span>
                </div>
              )}
            </div>

            {/* Transparencia de seña / cancelación */}
            <div className="rounded-xl bg-muted/50 border border-border/80 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-muted-foreground">
              <ShieldCheck className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" />
              <span>
                {requireDepositApplies
                  ? `Confirmación inmediata abonando la seña de $${Number(sysSettings.reservationFee).toLocaleString('es-AR')} vía Mercado Pago.`
                  : 'Reserva inmediata sin seña online.'}{' '}
                {sysSettings?.clientCancellations !== false
                  ? 'Podés cancelar desde "Mis Turnos" si cambia tu plan.'
                  : 'Para cancelar o reprogramar comunicate con el club.'}
              </span>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold">
              ⚠️ {error}
            </div>
          )}

          {/* Login obligatorio si corresponde */}
          {sysSettings?.requireLoginToBook && !userSession ? (
            <div className="pro-glass-card rounded-[1.75rem] p-5 space-y-4">
              <div className="grid grid-cols-2 p-1 rounded-2xl bg-muted/60">
                <button
                  type="button"
                  onClick={() => { setAuthTab('login'); setAuthError(''); }}
                  className={`py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 ${
                    authTab === 'login' ? 'bg-card shadow-xs' : 'text-muted-foreground'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" /> Ingresar
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthTab('register'); setAuthError(''); }}
                  className={`py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 ${
                    authTab === 'register' ? 'bg-card shadow-xs' : 'text-muted-foreground'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" /> Registrarme
                </button>
              </div>

              {authError && (
                <p className="text-xs font-bold text-rose-500 text-center">⚠️ {authError}</p>
              )}

              {authTab === 'login' ? (
                <form onSubmit={handleInlineLogin} className="space-y-3">
                  <input
                    type="text"
                    required
                    placeholder="DNI, Teléfono o Email"
                    value={authIdentifier}
                    onChange={(e) => setAuthIdentifier(e.target.value)}
                    className="w-full h-12 px-4 rounded-2xl bg-muted/50 border border-border text-sm font-medium outline-none"
                  />
                  <input
                    type="password"
                    required
                    placeholder="Contraseña"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    className="w-full h-12 px-4 rounded-2xl bg-muted/50 border border-border text-sm font-medium outline-none"
                  />
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full h-12 rounded-2xl font-black text-sm flex items-center justify-center gap-2"
                    style={{ backgroundColor: branding.primaryColor, color: branding.primaryForeground }}
                  >
                    {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Ingresar y Continuar
                  </button>
                </form>
              ) : (
                <form onSubmit={handleInlineRegister} className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <input type="text" required placeholder="Nombre" value={authReg.name} onChange={(e) => setAuthReg((p) => ({ ...p, name: e.target.value }))} className="h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-medium" />
                    <input type="text" required placeholder="Apellido" value={authReg.lastName} onChange={(e) => setAuthReg((p) => ({ ...p, lastName: e.target.value }))} className="h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-medium" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input type="text" required inputMode="numeric" placeholder="DNI" value={authReg.dni} onChange={(e) => setAuthReg((p) => ({ ...p, dni: e.target.value }))} className="h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-medium" />
                    <input type="tel" required placeholder="WhatsApp" value={authReg.phone} onChange={(e) => setAuthReg((p) => ({ ...p, phone: e.target.value }))} className="h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-medium" />
                  </div>
                  <select value={authReg.category} onChange={(e) => setAuthReg((p) => ({ ...p, category: e.target.value }))} className="w-full h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-bold">
                    {['8va', '7ma', '6ta', '5ta', '4ta', '3ra', '2da', '1ra'].map((c) => (
                      <option key={c} value={c}>Categoría {c}</option>
                    ))}
                  </select>
                  <input type="password" required placeholder="Crear contraseña" value={authReg.password} onChange={(e) => setAuthReg((p) => ({ ...p, password: e.target.value }))} className="w-full h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-medium" />
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full h-12 rounded-2xl font-black text-sm flex items-center justify-center gap-2"
                    style={{ backgroundColor: branding.primaryColor, color: branding.primaryForeground }}
                  >
                    {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Crear Cuenta y Continuar
                  </button>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handleBookingSubmit} className="pro-glass-card rounded-[1.75rem] p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-muted-foreground" /> Tu Nombre
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ej: Martín González"
                  className="w-full h-12 px-4 rounded-2xl bg-muted/50 border border-border text-sm font-semibold outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-muted-foreground" /> WhatsApp
                </label>
                <input
                  type="tel"
                  required
                  inputMode="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="Ej: 341 555 1234"
                  className="w-full h-12 px-4 rounded-2xl bg-muted/50 border border-border text-sm font-semibold outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-14 rounded-2xl font-black text-sm shadow-xl flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-50"
                style={{ backgroundColor: branding.primaryColor, color: branding.primaryForeground }}
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" /> Confirmando...
                  </>
                ) : requireDepositApplies ? (
                  <>
                    <CreditCard className="w-4 h-4" /> Pagar Seña y Confirmar
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> Confirmar Reserva
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      )}

      {/* PASO 3: TICKET DEPORTIVO / BOARDING PASS */}
      {step === 3 && (
        <div className="space-y-4 animate-in zoom-in-95 fade-in duration-300">
          <div className="pro-glass-card rounded-[2rem] overflow-hidden shadow-2xl">
            <div
              className="p-6 text-center space-y-2"
              style={{
                background: `linear-gradient(135deg, ${branding.primaryColor}25 0%, transparent 100%)`,
              }}
            >
              <div
                className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center shadow-lg"
                style={{ backgroundColor: branding.primaryColor, color: branding.primaryForeground }}
              >
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <h2 className="font-display text-2xl font-extrabold">
                {paymentFeedback === 'pending' ? 'Pago en proceso' : '¡Turno Confirmado!'}
              </h2>
              <p className="text-xs font-semibold text-muted-foreground">
                Te esperamos en {branding.clubName}
              </p>
            </div>

            {confirmedDetails && (
              <div className="p-5 space-y-4">
                <div className="pro-ticket-divider pt-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-muted-foreground block">Cancha</span>
                    <span className="font-black text-sm">{confirmedDetails.courtName}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground block">Horario</span>
                    <span className="font-num font-extrabold text-base text-[var(--color-primary)]">
                      {confirmedDetails.slotTime} hs
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-muted-foreground block">Fecha</span>
                    <span className="font-bold capitalize">{confirmedDetails.dateFormatted}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground block">Jugador</span>
                    <span className="font-bold truncate block">{confirmedDetails.playerName}</span>
                  </div>
                </div>

                {shareToast && (
                  <p className="text-center text-xs font-black text-emerald-500">{shareToast}</p>
                )}

                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleShareBooking}
                    className="py-3 px-3 rounded-2xl bg-[#25D366]/15 border border-[#25D366]/35 text-[#15803d] dark:text-[#4ade80] font-black text-xs flex items-center justify-center gap-1.5 active:scale-95"
                  >
                    <Share2 className="w-4 h-4" /> Compartir
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadIcsFile(buildCalendarEvent())}
                    className="py-3 px-3 rounded-2xl bg-muted border border-border font-black text-xs flex items-center justify-center gap-1.5 active:scale-95"
                  >
                    <Download className="w-4 h-4" /> Calendario
                  </button>
                </div>

                <a
                  href={getGoogleCalendarUrl(buildCalendarEvent())}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 rounded-xl bg-muted/50 text-xs font-bold text-muted-foreground flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Agregar a Google Calendar
                </a>

                {sysSettings?.communityMatchesEnabled && userSession && confirmedDetails.bookingId && (
                  <button
                    type="button"
                    onClick={() => setShowCommunityModal(true)}
                    className="w-full py-3 rounded-2xl bg-violet-500/15 border border-violet-500/35 text-violet-600 dark:text-violet-300 font-black text-xs flex items-center justify-center gap-2"
                  >
                    <Users className="w-4 h-4" /> ¿Te falta 1? Publicar en Comunidad
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setSelectedTime('');
                    setSelectedCourtId('');
                    setPaymentFeedback(null);
                  }}
                  className="w-full py-3.5 rounded-2xl font-black text-xs"
                  style={{ backgroundColor: branding.primaryColor, color: branding.primaryForeground }}
                >
                  Sacar Otro Turno
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Compartir "Falta 1" */}
      {showCommunityModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end justify-center p-4" onClick={() => setShowCommunityModal(false)}>
          <div className="w-full max-w-md bg-card text-card-foreground rounded-3xl p-5 space-y-4 border border-border" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-base font-black">Publicar Partido Abierto</h3>
            {communitySuccess ? (
              <div className="space-y-3 text-center py-4">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <p className="text-sm font-black">¡Publicado en Comunidad!</p>
                <button type="button" onClick={() => setShowCommunityModal(false)} className="w-full py-3 rounded-2xl bg-muted font-bold text-xs">
                  Cerrar
                </button>
              </div>
            ) : (
              <form onSubmit={handleCommunitySubmit} className="space-y-3">
                {communityError && <p className="text-xs font-bold text-rose-500">{communityError}</p>}
                <div className="grid grid-cols-2 gap-2">
                  <select value={communitySlotsNeeded} onChange={(e) => setCommunitySlotsNeeded(Number(e.target.value))} className="h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-bold">
                    <option value={1}>Falta 1 jugador</option>
                    <option value={2}>Faltan 2 jugadores</option>
                    <option value={3}>Faltan 3 jugadores</option>
                  </select>
                  <input type="text" placeholder="Nivel (ej: 6ta/5ta)" value={communityLevel} onChange={(e) => setCommunityLevel(e.target.value)} className="h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-bold" />
                </div>
                <select value={communityPosition} onChange={(e) => setCommunityPosition(e.target.value)} className="w-full h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-bold">
                  <option value="">Posición indistinta</option>
                  <option value="DRIVE">Drive</option>
                  <option value="REVES">Revés</option>
                  <option value="AMBOS">Ambos</option>
                </select>
                <input type="text" placeholder="Nota opcional (ej: partido amistoso)" value={communityDescription} onChange={(e) => setCommunityDescription(e.target.value)} className="w-full h-11 px-3 rounded-xl bg-muted/50 border border-border text-xs font-medium" />
                <button type="submit" disabled={communitySubmitting} className="w-full py-3.5 rounded-2xl font-black text-xs" style={{ backgroundColor: branding.primaryColor, color: branding.primaryForeground }}>
                  {communitySubmitting ? 'Publicando...' : 'Publicar en Comunidad'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
