'use client';

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { Calendar as CalendarIcon, MapPin, Clock, ArrowRight, CheckCircle2, User, Phone, Lock, Loader2, CreditCard, Share2, Download, ExternalLink, Sparkles, Check, Users, MessageCircle, Zap, LogIn, UserPlus, KeyRound, ShieldAlert } from 'lucide-react';
import { getAvailableSlots } from '@/actions/public-bookings';
import { createBooking, getConfirmedBookingDetails } from '@/actions/bookings';
import { createPaymentPreference } from '@/actions/payments';
import { createOpenMatchFromBooking } from '@/actions/community-matches';
import { clearBookingRequestKey, getOrCreateBookingRequestKey } from '@/lib/booking-request';
import { getReadableForeground, normalizeHexColor } from '@/lib/color';
import { getGoogleCalendarUrl, downloadIcsFile } from '@/lib/calendar-export';
import { shareBooking } from '@/lib/share-booking';
import { getActiveReleasedShifts, removeReleasedShift, type ReleasedShift } from '@/actions/released-shifts';
import { loginUser, registerUser, getUserSession } from '@/actions/user-auth';

interface SlotData {
  time: string;
  status: string;
}

interface CourtOption {
  id: string;
  name: string;
  surface?: string | null;
}

import ClubAnnouncementBoard from '@/components/ClubAnnouncementBoard';
import BrandBackground from '@/components/BrandBackground';

interface PublicSettings {
  splashDuration?: number;
  bubbleDuration?: number;
  splashLogo?: string | null;
  splashName?: string | null;
  splashSubtitle?: string | null;
  splashBgImage?: string | null;
  splashBgBlur?: number;
  splashBgOverlay?: number;
  splashLogoSize?: 'sm' | 'md' | 'lg' | null;
  appBgImage?: string | null;
  appBgBlur?: number;
  appBgOverlay?: number;
  heroTitle?: string | null;
  heroSubtitle?: string | null;
  clubLogoDark?: string | null;
  clubName?: string | null;
  sportEmoji?: string | null;
  pwaEnabled?: boolean;
  bubbleActive?: boolean;
  bubbleText?: string | null;
  bubbleColor?: string | null;
  announcementActive?: boolean;
  announcementBadge?: string | null;
  announcementTitle?: string | null;
  announcementText?: string | null;
  announcementLink?: string | null;
  announcementLinkText?: string | null;
  announcementVariant?: string | null;
  announcementDuration?: number;
  announcementAutoClose?: boolean;
  requireDeposit?: boolean;
  usersModuleEnabled?: boolean;
  requireDepositForRegistered?: boolean;
  clubLogo?: string | null;
  splashMode?: 'logo' | 'blurred_bg' | 'full_image' | null;
  splashFullImage?: string | null;
  contactPhone?: string | null;
  courtPhone?: string | null;
  apiPhone?: string | null;
  autoWhatsapp?: boolean;
  requireLoginToBook?: boolean;
}

interface UserSession {
  id?: string;
  name?: string | null;
  lastName?: string | null;
  phone?: string | null;
  dni?: string | null;
  email?: string | null;
}

const BOOKING_DRAFT_KEY = 'onlypadel.booking-draft.v1';

function formatLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function BookingFlow({ courts, sysSettings, session, today }: { courts: CourtOption[], sysSettings?: PublicSettings | null, session?: UserSession | null, today: string }) {

  // VARIABLES DINÁMICAS DESDE LA BASE DE DATOS
  const splashDuration = sysSettings?.splashDuration ?? 1800;
  const bubbleDuration = sysSettings?.bubbleDuration || 3000;
  const splashLogo = sysSettings?.clubLogoDark || sysSettings?.clubLogo || sysSettings?.splashLogo || "";
  const hasSplashLogo = /^(https?:\/\/|\/|data:image\/)/i.test(splashLogo);
  const splashMode = sysSettings?.splashMode || (sysSettings?.splashFullImage ? 'full_image' : 'logo');
  const splashFullImage = sysSettings?.splashFullImage || "";
  const hasSplashFullImage = splashMode === 'full_image' && /^(https?:\/\/|\/|data:image\/)/i.test(splashFullImage);
  const splashBgImage = sysSettings?.splashBgImage || sysSettings?.appBgImage || "";
  const hasSplashBlurredBg = splashMode === 'blurred_bg' && /^(https?:\/\/|\/|data:image\/)/i.test(splashBgImage);
  const splashBgBlur = sysSettings?.splashBgBlur ?? 12;
  const splashBgOverlay = sysSettings?.splashBgOverlay ?? 60;
  const splashLogoSize = sysSettings?.splashLogoSize || 'md';
  const splashLogoSizeCls = splashLogoSize === 'sm' ? 'w-20 h-20 md:w-24 md:h-24' : splashLogoSize === 'lg' ? 'w-36 h-36 md:w-40 md:h-40' : 'w-28 h-28 md:w-32 md:h-32';
  const clubName = sysSettings?.clubName || "Club de Pádel";
  const splashName = sysSettings?.splashName || clubName;
  const splashSubtitle = sysSettings?.splashSubtitle || clubName;
  const heroTitle = sysSettings?.heroTitle || "Reservá tu Cancha";
  const heroSubtitle = sysSettings?.heroSubtitle || "Elegí día, horario y preparate para jugar.";
  const appBgImage = sysSettings?.appBgImage || "";
  const appBgBlur = sysSettings?.appBgBlur ?? 10;
  const appBgOverlay = sysSettings?.appBgOverlay ?? 55;
  const sportEmoji = sysSettings?.sportEmoji && sysSettings.sportEmoji !== "?" ? sysSettings.sportEmoji : "🎾";

  // ESTADOS Y REFS
  const slotsRef = useRef<HTMLDivElement>(null);
  const bookingFormRef = useRef<HTMLFormElement>(null);
  const retryWhenOnlineRef = useRef(false);
  const completedRef = useRef(false);
  const [showSplash, setShowSplash] = useState(sysSettings?.pwaEnabled !== false && splashDuration > 0);
  const [showBubble, setShowBubble] = useState(sysSettings?.bubbleActive || false);
  const [showFloatingAnnouncement, setShowFloatingAnnouncement] = useState(true);

  const [step, setStep] = useState(1);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date(`${today}T12:00:00`));
  const [selectedCourt, setSelectedCourt] = useState<string>('');
  const [slots, setSlots] = useState<SlotData[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>('');
  const [draftReady, setDraftReady] = useState(false);

  // ESTADO DE USUARIO Y LOGIN OBLIGATORIO
  const [userSession, setUserSession] = useState<UserSession | null>(session || null);
  const [releasedShifts, setReleasedShifts] = useState<ReleasedShift[]>([]);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [authIdentifier, setAuthIdentifier] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authRegisterData, setAuthRegisterData] = useState({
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

  // ESTADO: Solo Nombre y Teléfono (Sin email)
  const [formData, setFormData] = useState({ 
    name: session ? `${session.name || ''} ${session.lastName || ''}`.trim() : '', 
    phone: session?.phone || '' 
  });
  const [paymentFeedback, setPaymentFeedback] = useState<'approved' | 'rejected' | 'pending' | null>(null);
  const [timeFilter, setTimeFilter] = useState<'ALL' | 'MORNING' | 'AFTERNOON' | 'NIGHT'>('ALL');
  const [shareToast, setShareToast] = useState('');
  const [confirmedDetails, setConfirmedDetails] = useState<{
    courtName: string;
    dateFormatted: string;
    slotTime: string;
    playerName: string;
    bookingId?: string;
  } | null>(null);

  // Estados para compartir con la Comunidad
  const [showCommunityModal, setShowCommunityModal] = useState(false);
  const [communitySlotsNeeded, setCommunitySlotsNeeded] = useState(1);
  const [communityLevel, setCommunityLevel] = useState('');
  const [communityPosition, setCommunityPosition] = useState<string>('');
  const [communityDescription, setCommunityDescription] = useState('');
  const [communitySubmitting, setCommunitySubmitting] = useState(false);
  const [communitySuccess, setCommunitySuccess] = useState(false);
  const [communityError, setCommunityError] = useState('');

  // Escuchar retornos de Mercado Pago (?status=success, etc.) y cargar turnos liberados
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // 1. Cargar turnos liberados activos
    const loadReleased = () => {
      getActiveReleasedShifts().then((shifts) => {
        setReleasedShifts(shifts);
      }).catch(() => {});
    };
    loadReleased();
    const releasedTimer = setInterval(loadReleased, 30000);

    // 2. Recuperar último comprobante guardado localmente
    try {
      const savedConfirmed = window.sessionStorage.getItem('last_confirmed_booking');
      if (savedConfirmed) {
        setConfirmedDetails(JSON.parse(savedConfirmed));
      }
    } catch {}

    // 3. Revisar parámetros de retorno (Mercado Pago o redirecciones)
    const params = new URLSearchParams(window.location.search);
    const status = params.get('status') || params.get('collection_status');
    const bookingIdParam = params.get('booking_id') || params.get('external_reference');

    if (bookingIdParam) {
      getConfirmedBookingDetails(bookingIdParam).then(res => {
        if (res.success && res.data) {
          setConfirmedDetails(res.data);
          try {
            window.sessionStorage.setItem('last_confirmed_booking', JSON.stringify(res.data));
          } catch {}
        }
      }).catch(() => {});
    }

    if (status === 'success' || status === 'approved') {
      setPaymentFeedback('approved');
      setStep(3);
      window.history.replaceState({}, '', window.location.pathname);
    } else if (status === 'failure' || status === 'rejected') {
      setPaymentFeedback('rejected');
      setError('El pago de la seña fue cancelado o rechazado en Mercado Pago.');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (status === 'pending' || status === 'in_process') {
      setPaymentFeedback('pending');
      setStep(3);
      window.history.replaceState({}, '', window.location.pathname);
    }

    return () => clearInterval(releasedTimer);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.sessionStorage.getItem(BOOKING_DRAFT_KEY);
        if (raw) {
          const draft = JSON.parse(raw) as { date?: string; courtId?: string; slot?: string; formData?: { name: string; phone: string }; step?: number };
          const canRestoreSelection = Boolean(
            draft.date && draft.date >= today && draft.slot && draft.courtId
            && courts.some((court) => court.id === draft.courtId),
          );
          if (session) {
            setFormData({
              name: `${session.name || ''} ${session.lastName || ''}`.trim(),
              phone: session.phone || '',
            });
          } else if (draft.formData) {
            setFormData(draft.formData);
          }
          if (canRestoreSelection && draft.date && draft.courtId && draft.slot) {
            setSelectedDate(new Date(`${draft.date}T12:00:00`));
            setSlotsLoading(true);
            setSelectedCourt(draft.courtId);
            setSelectedSlot(draft.slot);
            if (draft.step === 2) setStep(2);
          } else {
            window.sessionStorage.removeItem(BOOKING_DRAFT_KEY);
          }
        }
      } catch {
        // Si el borrador está dañado, iniciamos un flujo limpio.
      } finally {
        setDraftReady(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [courts, today, session]);

  useEffect(() => {
    if (!draftReady || step === 3 || completedRef.current) return;
    const date = formatLocalDateStr(selectedDate);
    window.sessionStorage.setItem(BOOKING_DRAFT_KEY, JSON.stringify({ date, courtId: selectedCourt, slot: selectedSlot, formData, step }));
  }, [draftReady, selectedDate, selectedCourt, selectedSlot, formData, step]);

  // Calculate if deposit is required for this specific user
  const clientRequireDeposit = (() => {
    if (sysSettings?.requireDeposit === false) return false;
    if (sysSettings?.usersModuleEnabled && sysSettings?.requireDepositForRegistered === false && session) return false;
    return true;
  })();

  const upcomingDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() + i);
    return d;
  });

  // EFECTO DEL SPLASH
  useEffect(() => {
    if (!showSplash) return;
    const timer = setTimeout(() => setShowSplash(false), Math.min(Math.max(splashDuration, 400), 5000));
    return () => clearTimeout(timer);
  }, [showSplash, splashDuration]);

  // EFECTO DE LA BURBUJA CENTRADA (Desaparece según el bubbleDuration)
  useEffect(() => {
    if (sysSettings?.bubbleActive) {
      const timer = setTimeout(() => setShowBubble(false), bubbleDuration);
      return () => clearTimeout(timer);
    }
  }, [sysSettings?.bubbleActive, bubbleDuration]);

  useEffect(() => {
    if (selectedCourt && selectedDate) {
      let active = true;
      const dateStr = formatLocalDateStr(selectedDate);

      // Auto-scroll a la sección de horarios
      setTimeout(() => {
        slotsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);

      getAvailableSlots(selectedCourt, dateStr)
        .then(res => {
          if (!active) return;
          setSlots(res.success && res.data ? res.data as SlotData[] : []);
          if (!res.success) setError(res.error || 'No pudimos consultar los horarios.');
          if (step !== 3) {
            setSelectedSlot((current) => {
              if (!current) return '';
              const isAvailable = res.success && res.data?.some((slot) => slot.time === current && slot.status === 'AVAILABLE');
              if (!isAvailable) {
                if (step === 2) {
                  setStep(1);
                  setError('El turno seleccionado ya no se encuentra disponible. Por favor elegí otro horario.');
                }
                return '';
              }
              return current;
            });
          }
        })
        .catch(() => {
          if (active) {
            setSlots([]);
            setError('No pudimos consultar la agenda. Revisá tu conexión e intentá nuevamente.');
          }
        })
        .finally(() => { if (active) setSlotsLoading(false); });
      return () => { active = false; };
    }
  }, [selectedCourt, selectedDate, step]);

  const handleNextStep = () => {
    if (step === 1 && selectedCourt && selectedSlot) setStep(2);
  };

  const handleInlineLogin = async () => {
    if (!authIdentifier.trim() || !authPassword.trim()) {
      setAuthError('Ingresá tu DNI, teléfono o email y tu contraseña.');
      return;
    }
    setAuthLoading(true);
    setAuthError('');
    try {
      const fd = new FormData();
      fd.set('identifier', authIdentifier.trim());
      fd.set('password', authPassword.trim());
      const res = await loginUser(fd);
      if (res.success) {
        const sess = await getUserSession();
        if (sess) {
          setUserSession(sess);
          setFormData({
            name: `${sess.name || ''} ${sess.lastName || ''}`.trim(),
            phone: sess.phone || '',
          });
        }
      } else {
        setAuthError(res.error || 'Credenciales incorrectas');
      }
    } catch {
      setAuthError('Error de conexión al iniciar sesión');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleInlineRegister = async () => {
    if (!authRegisterData.name.trim() || !authRegisterData.lastName.trim() || !authRegisterData.dni.trim() || !authRegisterData.phone.trim() || !authRegisterData.password.trim() || !authRegisterData.category.trim()) {
      setAuthError('Por favor completá todos los campos obligatorios, incluyendo tu categoría de juego.');
      return;
    }
    setAuthLoading(true);
    setAuthError('');
    try {
      const fd = new FormData();
      fd.set('name', authRegisterData.name.trim());
      fd.set('lastName', authRegisterData.lastName.trim());
      fd.set('dni', authRegisterData.dni.trim());
      fd.set('phone', authRegisterData.phone.trim());
      fd.set('email', authRegisterData.email.trim());
      fd.set('password', authRegisterData.password.trim());
      fd.set('category', authRegisterData.category.trim());
      const res = await registerUser(fd);
      if (res.success) {
        const sess = await getUserSession();
        if (sess) {
          setUserSession(sess);
          setFormData({
            name: `${sess.name || ''} ${sess.lastName || ''}`.trim(),
            phone: sess.phone || '',
          });
        }
      } else {
        setAuthError(res.error || 'No se pudo crear la cuenta');
      }
    } catch {
      setAuthError('Error de conexión al registrar cuenta');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleFinalSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (sysSettings?.requireLoginToBook && !userSession) {
      setError('Es obligatorio iniciar sesión o tener una cuenta registrada para confirmar este turno.');
      return;
    }

    if (!formData.name || !formData.phone) return;

    setSubmitting(true);
    setError('');

    try {
      const dateStr = formatLocalDateStr(selectedDate);
      const chosenCourt = courts.find(c => c.id === selectedCourt)?.name || 'Cancha Principal';
      const chosenDateFormatted = selectedDate.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
      const chosenSlot = selectedSlot;

      const bookingResult = await createBooking({
        courtId: selectedCourt,
        date: dateStr,
        time: selectedSlot,
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        requestKey: getOrCreateBookingRequestKey(selectedCourt, dateStr, selectedSlot),
      });

      if (!bookingResult.success || !bookingResult.data) {
        setError(bookingResult.error || 'Error al crear la reserva');
        setSubmitting(false);
        return;
      }

      const { bookingId, fee, requireDeposit } = bookingResult.data;
      retryWhenOnlineRef.current = false;
      completedRef.current = true;
      window.sessionStorage.removeItem(BOOKING_DRAFT_KEY);

      // Si este horario estaba publicado como turno liberado, quitarlo de la lista pública
      removeReleasedShift(selectedCourt, dateStr, selectedSlot).catch(() => {});

      // Guardar datos exactos para el resumen de éxito con bookingId
      const details = {
        courtName: chosenCourt,
        dateFormatted: chosenDateFormatted,
        slotTime: chosenSlot,
        playerName: formData.name.trim(),
        bookingId,
      };
      setConfirmedDetails(details);
      try {
        window.sessionStorage.setItem('last_confirmed_booking', JSON.stringify(details));
      } catch {}

      if (requireDeposit && fee > 0) {
        const paymentResult = await createPaymentPreference(bookingId);

        if (paymentResult.success && paymentResult.init_point) {
          window.location.href = paymentResult.init_point;
          return;
        } else {
          setError(paymentResult.error || 'No pudimos conectar con Mercado Pago para cobrar la seña. Por favor intentá nuevamente.');
          setSubmitting(false);
          return;
        }
      } else {
        clearBookingRequestKey();
        setStep(3);
        setSubmitting(false);
      }
    } catch (err) {
      console.error('Error en el flujo de reserva:', err);
      retryWhenOnlineRef.current = true;
      setError('La conexión se interrumpió. Estamos verificando la misma reserva para no duplicarla.');
      setSubmitting(false);
    }
  };

  const handleCommunityShareSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedDetails?.bookingId) {
      setCommunityError('No se encontró el turno reservado para compartir.');
      return;
    }

    setCommunitySubmitting(true);
    setCommunityError('');

    try {
      const res = await createOpenMatchFromBooking({
        bookingId: confirmedDetails.bookingId,
        slotsNeeded: communitySlotsNeeded,
        level: communityLevel.trim() || undefined,
        positionNeeded: (communityPosition as any) || undefined,
        description: communityDescription.trim() || undefined,
      });

      if (res.success) {
        setCommunitySuccess(true);
      } else {
        setCommunityError(res.error || 'No se pudo compartir el turno en la comunidad.');
      }
    } catch (err: any) {
      console.error('Error sharing booking to community:', err);
      setCommunityError('Error al conectar con la comunidad.');
    } finally {
      setCommunitySubmitting(false);
    }
  };

  useEffect(() => {
    const retry = () => {
      if (retryWhenOnlineRef.current && bookingFormRef.current) {
        retryWhenOnlineRef.current = false;
        bookingFormRef.current.requestSubmit();
      }
    };
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, []);

  // --- PANTALLA SPLASH DE INICIO ---
  if (showSplash) {
    if (hasSplashFullImage) {
      return (
        <div className="fixed inset-0 z-[100] bg-black flex flex-col items-center justify-between p-8 animate-in fade-in duration-300">
          <Image 
            src={splashFullImage} 
            alt={splashName} 
            fill 
            unoptimized 
            priority
            className="object-cover opacity-90 scale-105 animate-pulse" 
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/60 pointer-events-none" />
          
          <div className="relative z-10 w-full flex justify-center pt-8 animate-in slide-in-from-top-4 duration-500">
            <span className="text-xs font-black tracking-widest uppercase px-4 py-1.5 rounded-full bg-white/10 text-white backdrop-blur-md border border-white/20">
              {clubName}
            </span>
          </div>

          <div className="relative z-10 w-full flex flex-col items-center text-center pb-8 space-y-2 animate-in slide-in-from-bottom-4 duration-500">
            <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight drop-shadow-lg">
              {splashName}
            </h1>
            {splashSubtitle && splashSubtitle !== splashName && (
              <p className="text-xs font-bold tracking-widest uppercase text-white/80">{splashSubtitle}</p>
            )}
            <div className="w-8 h-8 border-3 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin mt-2"></div>
          </div>
        </div>
      );
    }

    return (
      <div className="fixed inset-0 z-[100] bg-[var(--background,#030712)] text-[var(--foreground,#f8fafc)] flex flex-col items-center justify-center p-6 animate-in fade-in duration-300 overflow-hidden">
        {hasSplashBlurredBg && (
          <BrandBackground
            imageUrl={splashBgImage}
            blurPx={splashBgBlur}
            overlayPercent={splashBgOverlay}
          />
        )}
        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="flex flex-col items-center animate-bounce">
            {hasSplashLogo ? (
              <Image 
                src={splashLogo} 
                alt={splashName} 
                width={160} 
                height={160} 
                unoptimized 
                className={`${splashLogoSizeCls} object-contain mb-6 rounded-3xl shadow-[0_0_50px_var(--color-primary,rgba(16,185,129,0.3))] bg-white/10 backdrop-blur-md p-2.5 border border-white/15`} 
              />
            ) : (
              <div className="w-24 h-24 bg-[var(--color-primary)] rounded-3xl flex items-center justify-center font-black text-[var(--color-primary-foreground)] text-5xl mb-6 shadow-[0_0_50px_var(--color-primary,rgba(16,185,129,0.4))]">
                {sportEmoji}
              </div>
            )}
          </div>
          <h1 className="text-3xl md:text-4xl font-black tracking-tight text-white mb-1.5 drop-shadow-md">
            {splashName}
          </h1>
          <p className="text-[var(--color-primary)] font-bold tracking-widest text-xs md:text-sm uppercase drop-shadow">
            {splashSubtitle}
          </p>
        </div>
      </div>
    );
  }

  // --- RENDER DE LA PWA ---
  return (
    <div className="w-full flex-1 flex flex-col relative bg-transparent">

      {/* HEADER HERO RENOVADO CON SOPORTE DE TEMAS ÉPICOS Y FONDO DESENFOCADO */}
      <div className="theme-hero-banner px-6 py-10 text-center relative z-10 rounded-b-[2.5rem] shadow-md border-b border-[var(--border,rgba(255,255,255,0.1))] overflow-hidden">
        {appBgImage && (
          <BrandBackground
            imageUrl={appBgImage}
            blurPx={Math.max(4, Math.round(appBgBlur * 0.75))}
            overlayPercent={Math.min(80, appBgOverlay + 10)}
          />
        )}
        <div className="relative z-10">
          <h2 className="text-3xl font-black tracking-tight text-white mb-2 drop-shadow">
            {heroTitle} {sportEmoji}
          </h2>
          <p className="text-slate-200 text-sm font-medium opacity-95 drop-shadow-xs">
            {heroSubtitle}
          </p>
        </div>
      </div>

      <div className="hide-scrollbar flex-1 space-y-7 overflow-y-auto p-5 pb-8 -mt-2">

        <ol className="grid grid-cols-3 gap-2 pt-3" aria-label="Progreso de la reserva">
          {['Disponibilidad', 'Tus datos', 'Confirmación'].map((label, index) => {
            const number = index + 1;
            const active = step === number;
            const complete = step > number;
            return <li key={label} className={`flex min-w-0 flex-col items-center gap-1 text-center text-[10px] font-black uppercase tracking-wide ${active ? 'text-[var(--foreground,#0f172a)] font-extrabold' : 'text-slate-400'}`}><span className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs ${active || complete ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-foreground)] shadow-sm' : 'border-[var(--border)] bg-[var(--card)] text-slate-400'}`}>{complete ? '✓' : number}</span><span className="truncate">{label}</span></li>;
          })}
        </ol>

        {/* PASO 1 */}
        {step === 1 && (
          <div className="space-y-7 animate-in fade-in slide-in-from-bottom-4 duration-500 pt-4">

            {/* AVISO DE TURNOS LIBERADOS */}
            {releasedShifts.length > 0 && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-amber-500/15 to-emerald-500/15 border-2 border-emerald-500/40 dark:border-emerald-500/30 shadow-lg relative overflow-hidden animate-in fade-in slide-in-from-top-2 duration-300">
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                    </span>
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" /> ¡Se liberó un turno!
                    </span>
                  </div>
                  <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded-full">
                    ¡Aprovechalo ya!
                  </span>
                </div>

                <div className="space-y-2">
                  {releasedShifts.map((shift) => (
                    <div
                      key={shift.id}
                      className="flex items-center justify-between bg-white/90 dark:bg-slate-900/90 p-3 rounded-xl border border-emerald-500/20 shadow-sm backdrop-blur-sm"
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <p className="font-black text-sm text-slate-900 dark:text-slate-100 flex items-center gap-1.5 truncate">
                          <span>{shift.courtName}</span>
                          <span className="text-emerald-500 font-bold">•</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-black">{shift.timeStr || shift.time} hs</span>
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
                          📅 {shift.dateStr.split('-').reverse().join('/')} {shift.reason ? `• ${shift.reason}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDate(new Date(`${shift.dateStr}T12:00:00`));
                          setSelectedCourt(shift.courtId);
                          setSelectedSlot(shift.timeStr || shift.time);
                          setStep(2);
                        }}
                        className="px-3.5 py-2 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 active:scale-95 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-1 shrink-0"
                      >
                        Reservar <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Fechas */}
            <div className="space-y-3">
              <label className="text-sm font-bold text-[var(--foreground)] flex items-center">
                <CalendarIcon className="w-4 h-4 mr-2 text-[var(--color-primary)]" /> ¿Qué día jugás?
              </label>
              <div className="flex space-x-3 overflow-x-auto pb-2 snap-x hide-scrollbar">
                {upcomingDays.map((date, i) => {
                  const isSelected = selectedDate.toDateString() === date.toDateString();
                  return (
                    <button
                      key={i}
                      onClick={() => {
                        setSelectedDate(date);
                        setError('');
                        if (selectedCourt) setSlotsLoading(true);
                      }}
                      className={`flex-shrink-0 w-16 p-3 rounded-2xl flex flex-col items-center justify-center transition-all snap-start shadow-sm border ${isSelected
                        ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-[var(--color-primary)] ring-4 ring-[var(--color-primary)]/20 font-black scale-105 z-10'
                        : 'bg-[var(--card)] text-[var(--foreground)] border-[var(--border)] hover:border-[var(--color-primary)]/60'
                        }`}
                    >
                      <span className="text-[10px] uppercase font-bold opacity-80 mb-1">
                        {date.toLocaleDateString('es-AR', { weekday: 'short' })}
                      </span>
                      <span className="text-2xl font-black leading-none">
                        {date.getDate()}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Canchas */}
            <div className="space-y-3">
              <label className="text-sm font-bold text-[var(--foreground)] flex items-center">
                <MapPin className="w-4 h-4 mr-2 text-[var(--color-primary)]" /> Elegí tu cancha
              </label>
              <div className="grid grid-cols-2 gap-3">
                {courts.map(court => (
                  <button
                    key={court.id}
                    onClick={() => {
                      setSelectedCourt(court.id);
                      setSelectedSlot('');
                      setError('');
                      setSlotsLoading(true);
                    }}
                    className={`p-4 rounded-2xl text-left transition-all border shadow-sm flex flex-col active:scale-[0.98] ${selectedCourt === court.id
                      ? 'bg-[var(--color-primary)] border-[var(--color-primary)] ring-2 ring-[var(--color-primary)] text-[var(--color-primary-foreground)] transform scale-[1.02]'
                      : 'bg-[var(--card)] text-[var(--card-foreground)] border-[var(--border)] hover:border-[var(--color-primary)]/60'
                      }`}
                  >
                    <span className="font-bold text-base">{court.name}</span>
                    <span className="text-[11px] uppercase opacity-60 mt-1 font-bold">{court.surface || 'Piso Sintético'}</span>
                  </button>
                ))}
              </div>
              {courts.length === 0 && (
                <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)]/50 p-6 text-center">
                  <MapPin className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-black text-[var(--foreground)]">No hay canchas disponibles</p>
                  <p className="mt-1 text-xs font-medium text-slate-400">Comunicate con el club para consultar horarios.</p>
                </div>
              )}
            </div>

            {/* Horarios FOMO (Grilla Visual de Ocupación) */}
            {selectedCourt && (
              <div className="space-y-3 animate-in fade-in slide-in-from-bottom-4 duration-500" ref={slotsRef}>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-bold text-[var(--foreground)] flex items-center">
                      <Clock className="w-4 h-4 mr-2 text-[var(--color-primary)]" /> Horarios disponibles
                    </label>
                    <div className="flex items-center space-x-2 text-[10px] font-bold text-slate-400 uppercase">
                      <span className="flex items-center"><span className="w-2 h-2 rounded-full bg-[var(--color-primary)] mr-1"></span>Libre</span>
                      <span className="flex items-center"><span className="w-2 h-2 rounded-full bg-slate-400 mr-1"></span>Ocupado</span>
                    </div>
                  </div>

                  {/* Filtro Rápido por Franja Horaria */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
                    {[
                      { id: 'ALL', label: '⚡ Todos' },
                      { id: 'MORNING', label: '☀️ Mañana' },
                      { id: 'AFTERNOON', label: '⛅ Tarde' },
                      { id: 'NIGHT', label: '🌙 Noche' },
                    ].map((tf) => (
                      <button
                        key={tf.id}
                        type="button"
                        onClick={() => setTimeFilter(tf.id as any)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                          timeFilter === tf.id
                            ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] shadow-sm scale-105'
                            : 'bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--color-primary)]/50'
                        }`}
                      >
                        {tf.label}
                      </button>
                    ))}
                  </div>
                </div>

                {slotsLoading ? (
                  <div className="flex justify-center p-8"><div className="w-8 h-8 border-4 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin"></div></div>
                ) : slots.length > 0 ? (
                  (() => {
                    const visibleSlots = slots.filter((slot) => {
                      if (timeFilter === 'ALL') return true;
                      const hour = parseInt(slot.time.split(':')[0], 10);
                      if (timeFilter === 'MORNING') return hour < 14;
                      if (timeFilter === 'AFTERNOON') return hour >= 14 && hour < 19;
                      if (timeFilter === 'NIGHT') return hour >= 19;
                      return true;
                    });

                    if (visibleSlots.length === 0) {
                      return (
                        <div className="p-6 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500 text-xs font-medium">
                          No encontramos horarios en la franja seleccionada. Probá tocando <strong>"⚡ Todos"</strong>.
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-2 gap-3">
                        {visibleSlots.map((slot, idx) => {
                          const isAvailable = slot.status === 'AVAILABLE';
                          const isSelected = selectedSlot === slot.time;

                          return (
                            <button
                              key={idx}
                              disabled={!isAvailable}
                              onClick={() => setSelectedSlot(slot.time)}
                              className={`relative p-3.5 rounded-2xl text-center font-bold text-sm transition-all border overflow-hidden flex flex-col items-center justify-center active:scale-[0.98]
                                ${isAvailable
                                  ? isSelected
                                    ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-[var(--color-primary)] ring-4 ring-[var(--color-primary)]/20 shadow-lg shadow-[var(--color-primary)]/30 transform scale-[1.02]'
                                    : 'bg-[var(--card)] text-[var(--card-foreground)] border-[var(--border)] shadow-sm hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'
                                  : 'bg-[var(--card)]/40 text-slate-500 border-[var(--border)]/40 cursor-not-allowed opacity-50'
                                }
                              `}
                            >
                              <span className="text-lg">{slot.time} hs</span>
                              <span className="text-[10px] uppercase tracking-wider mt-0.5 opacity-80">
                                {isAvailable ? (isSelected ? 'Seleccionado' : 'Disponible') :
                                  slot.status === 'FIXED' ? 'Abono Fijo' :
                                    slot.status === 'CLASS' ? 'Clase' :
                                      slot.status === 'BLOCKED' ? 'Cancha Cerrada' : 'Ocupado'}
                              </span>
                              {!isAvailable && (
                                <Lock className="absolute -right-2 -bottom-2 w-10 h-10 text-slate-400/30 opacity-50" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()
                ) : (
                  <div className="p-6 bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-center text-slate-500 text-sm font-medium">
                    No hay horarios configurados para este día.
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* --- PASO 2: DATOS DEL CLIENTE --- */}
        {step === 2 && (
          <form ref={bookingFormRef} onSubmit={handleFinalSubmit} className="space-y-6 animate-in slide-in-from-right-8 duration-500 pt-4">
            <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-lg flex justify-between items-center mb-6">
              <div>
                <p className="text-[10px] font-bold text-[var(--color-primary)] uppercase tracking-wider mb-1">Resumen de Reserva</p>
                <p className="text-sm font-bold">
                  {selectedDate.toLocaleDateString('es-AR', { day: '2-digit', month: 'short' }).replace(/^\w/, c => c.toUpperCase())} • {selectedSlot} hs
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Cancha</p>
                <p className="text-sm font-bold text-[var(--color-primary)]">
                  {courts.find(c => c.id === selectedCourt)?.name || 'Cancha'}
                </p>
              </div>
            </div>

            {error && (
              <div className="p-4 bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 rounded-2xl border border-rose-200 dark:border-rose-800 text-sm font-bold animate-in shake">
                {error}
              </div>
            )}

            {/* SI SE REQUIERE LOGIN OBLIGATORIO Y EL USUARIO NO TIENE SESIÓN INICIADA */}
            {sysSettings?.requireLoginToBook && !userSession ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xl space-y-4">
                <div className="text-center space-y-1">
                  <div className="inline-flex p-2.5 bg-amber-500/10 text-amber-600 rounded-2xl mb-1">
                    <Lock className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">Identificación obligatoria</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Este club requiere que inicies sesión o te registres para confirmar tu turno.
                  </p>
                </div>

                {/* Selector de Pestaña */}
                <div className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl text-xs font-black">
                  <button
                    type="button"
                    onClick={() => { setAuthTab('login'); setAuthError(''); }}
                    className={`py-2 rounded-xl transition-all ${authTab === 'login' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}
                  >
                    Ya tengo cuenta
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAuthTab('register'); setAuthError(''); }}
                    className={`py-2 rounded-xl transition-all ${authTab === 'register' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}
                  >
                    Crear cuenta
                  </button>
                </div>

                {authError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-bold border border-rose-200 dark:border-rose-900">
                    {authError}
                  </div>
                )}

                {authTab === 'login' ? (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">DNI, Teléfono o Email</label>
                      <input
                        type="text"
                        value={authIdentifier}
                        onChange={(e) => setAuthIdentifier(e.target.value)}
                        placeholder="Ej: 11 1234 5678 o 38123456"
                        className="w-full px-3.5 py-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider">Contraseña</label>
                        <a href="/recuperar-clave" target="_blank" className="text-[11px] font-bold text-[var(--color-primary)] hover:underline">¿Olvidaste tu clave?</a>
                      </div>
                      <input
                        type="password"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3.5 py-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={authLoading || !authIdentifier || !authPassword}
                      onClick={handleInlineLogin}
                      className="w-full py-3.5 bg-[var(--color-primary)] text-[var(--color-primary-foreground)] rounded-xl font-black text-sm shadow-md hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                      Ingresar y continuar
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Nombre</label>
                        <input
                          type="text"
                          value={authRegisterData.name}
                          onChange={(e) => setAuthRegisterData({ ...authRegisterData, name: e.target.value })}
                          placeholder="Juan"
                          className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Apellido</label>
                        <input
                          type="text"
                          value={authRegisterData.lastName}
                          onChange={(e) => setAuthRegisterData({ ...authRegisterData, lastName: e.target.value })}
                          placeholder="Pérez"
                          className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">DNI</label>
                        <input
                          type="text"
                          value={authRegisterData.dni}
                          onChange={(e) => setAuthRegisterData({ ...authRegisterData, dni: e.target.value })}
                          placeholder="38123456"
                          className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">WhatsApp / Cel</label>
                        <input
                          type="tel"
                          value={authRegisterData.phone}
                          onChange={(e) => setAuthRegisterData({ ...authRegisterData, phone: e.target.value })}
                          placeholder="11 1234 5678"
                          className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Email (opcional)</label>
                      <input
                        type="email"
                        value={authRegisterData.email}
                        onChange={(e) => setAuthRegisterData({ ...authRegisterData, email: e.target.value })}
                        placeholder="juan@ejemplo.com"
                        className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Categoría de Juego *</label>
                      <select
                        value={authRegisterData.category}
                        onChange={(e) => setAuthRegisterData({ ...authRegisterData, category: e.target.value })}
                        className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
                      >
                        <option value="8va">8va (Iniciación / Principiante)</option>
                        <option value="7ma">7ma (Intermedio Inicial)</option>
                        <option value="6ta">6ta (Intermedio)</option>
                        <option value="5ta">5ta (Intermedio Alto)</option>
                        <option value="4ta">4ta (Avanzado)</option>
                        <option value="3ra">3ra (Competitivo)</option>
                        <option value="2da">2da (Semi-Profesional)</option>
                        <option value="1ra">1ra (Profesional / Elite)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Contraseña</label>
                      <input
                        type="password"
                        value={authRegisterData.password}
                        onChange={(e) => setAuthRegisterData({ ...authRegisterData, password: e.target.value })}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={authLoading || !authRegisterData.name || !authRegisterData.lastName || !authRegisterData.dni || !authRegisterData.phone || !authRegisterData.password}
                      onClick={handleInlineRegister}
                      className="w-full py-3.5 bg-[var(--color-primary)] text-[var(--color-primary-foreground)] rounded-xl font-black text-sm shadow-md hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2"
                    >
                      {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                      Registrarme y continuar
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {userSession && (
                  <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 p-3 rounded-2xl flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-600 flex items-center justify-center font-bold text-xs">
                        ✓
                      </div>
                      <div>
                        <p className="text-xs font-black text-emerald-900 dark:text-emerald-200">
                          {formData.name}
                        </p>
                        <p className="text-[11px] font-semibold text-emerald-700/80 dark:text-emerald-400">
                          Tel: {formData.phone}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 bg-emerald-100 dark:bg-emerald-900/50 px-2 py-0.5 rounded-full">
                      Identificado
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Nombre y Apellido</label>
                  <div className="relative">
                    <User className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
                    <input
                      type="text"
                      required
                      placeholder="Ej: Juan Pérez"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full pl-12 pr-4 py-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 font-bold focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Teléfono de Contacto</label>
                  <div className="relative">
                    <Phone className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
                    <input
                      type="tel"
                      required
                      placeholder="Ej: 11 1234 5678"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full pl-12 pr-4 py-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-slate-100 font-bold focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                </div>
              </div>
            )}

            {clientRequireDeposit && (
              <div className="bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700/50 p-3 rounded-xl text-sm text-amber-800 dark:text-amber-200 font-medium flex items-start">
                <CreditCard className="w-5 h-5 mr-2 flex-shrink-0 mt-0.5 text-amber-500" />
                <span>Al confirmar serás redirigido a <strong>MercadoPago</strong> para pagar la seña. Tu turno se confirma automáticamente una vez acreditado el pago.</span>
              </div>
            )}
          </form>
        )}

        {/* --- PASO 3: ESPERANDO PAGO / ÉXITO --- */}
        {step === 3 && (() => {
          if (!confirmedDetails && !selectedSlot) {
            return (
              <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
                <Loader2 className="w-10 h-10 animate-spin text-[var(--color-primary)] mb-3" />
                <p className="text-slate-800 dark:text-slate-200 font-black text-base">Cargando comprobante de tu reserva...</p>
                <p className="text-xs text-slate-500 font-medium mt-1">Estamos recuperando la información confirmada por Mercado Pago.</p>
              </div>
            );
          }

          const displayCourtName = confirmedDetails?.courtName || courts.find(c => c.id === selectedCourt)?.name || 'Cancha Principal';
          const displayDateFormatted = confirmedDetails?.dateFormatted || (selectedSlot ? selectedDate.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }) : '');
          const displaySlotTime = confirmedDetails?.slotTime || selectedSlot || '';
          const bookingCode = confirmedDetails?.bookingId
            ? `#OP-${confirmedDetails.bookingId.slice(-4).toUpperCase()}`
            : `#OP-${(displaySlotTime.replace(':', '') || 'PAD')}${selectedDate.getDate()}`;

          // Armado de fechas para exportar a Calendarios
          const [hrs, mins] = displaySlotTime ? displaySlotTime.split(':').map(Number) : [18, 0];
          const startEvent = new Date(selectedDate);
          if (!isNaN(hrs)) startEvent.setHours(hrs, mins || 0, 0, 0);
          const endEvent = new Date(startEvent);
          endEvent.setMinutes(endEvent.getMinutes() + 90);

          const googleCalendarUrl = getGoogleCalendarUrl({
            title: `🎾 Pádel en ${clubName} (${displayCourtName})`,
            description: `Turno confirmado en ${displayCourtName}. Código de reserva: ${bookingCode}`,
            location: `${displayCourtName} - ${clubName}`,
            startDate: startEvent,
            endDate: endEvent,
          });

          const handleIcsDownload = () => {
            downloadIcsFile(
              {
                title: `🎾 Pádel en ${clubName} (${displayCourtName})`,
                description: `Turno confirmado en ${displayCourtName}. Código: ${bookingCode}`,
                location: `${displayCourtName} - ${clubName}`,
                startDate: startEvent,
                endDate: endEvent,
              },
              `turno-${displaySlotTime.replace(':', '')}.ics`
            );
          };

          const handleShareGroup = async () => {
            const res = await shareBooking({
              courtName: displayCourtName,
              dateStr: displayDateFormatted,
              timeStr: displaySlotTime,
              bookingCode,
              clubName,
              sportEmoji,
              playerName: confirmedDetails?.playerName || formData.name || 'Jugador 1',
            });
            if (res.method === 'clipboard') {
              setShareToast('¡Convocatoria copiada! Pegala en el grupo de WhatsApp de tu partido.');
              setTimeout(() => setShareToast(''), 4000);
            }
          };

          return (
            <div className="flex flex-col items-center justify-center text-center py-6 px-1 sm:px-4 animate-in zoom-in-95 duration-500 max-w-md mx-auto">
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-emerald-500/15 text-emerald-500 rounded-full flex items-center justify-center mb-4 shadow-inner relative ring-8 ring-emerald-500/5">
                <CheckCircle2 className="w-8 h-8 sm:w-10 sm:h-10" />
              </div>

              <h3 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-slate-100 mb-1">
                {paymentFeedback === 'approved' 
                  ? '¡Pago Aprobado y Turno Confirmado!' 
                  : `¡Reserva ${clientRequireDeposit ? 'registrada' : 'confirmada'}!`}
              </h3>

              <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm font-medium px-2 leading-relaxed mb-5">
                {paymentFeedback === 'approved'
                  ? `Tu seña fue acreditada con éxito en Mercado Pago. Te esperamos en la cancha. ${sportEmoji}`
                  : clientRequireDeposit
                  ? `Tu turno queda confirmado una vez acreditada la seña. ${sportEmoji}`
                  : `¡Tu lugar está asegurado! Te esperamos en la cancha. ${sportEmoji}`}
              </p>

              {/* TICKET DEPORTIVO DIGITAL */}
              <div className="w-full bg-gradient-to-b from-slate-900 to-slate-950 text-white p-5 sm:p-6 rounded-3xl border border-slate-800 shadow-xl relative overflow-hidden mb-5 text-left">
                {/* Badge de estado & Código */}
                <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-400">Turno Confirmado</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-400 bg-white/10 px-2.5 py-1 rounded-lg">
                    {bookingCode}
                  </span>
                </div>

                {/* Detalles de Cancha, Día y Hora */}
                <div className="py-4 space-y-3">
                  <div className="flex items-center text-slate-200">
                    <MapPin className="w-5 h-5 mr-3 text-[var(--color-primary)] flex-shrink-0" />
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Cancha</span>
                      <span className="font-bold text-base sm:text-lg">{displayCourtName}</span>
                    </div>
                  </div>
                  <div className="flex items-center text-slate-200">
                    <CalendarIcon className="w-5 h-5 mr-3 text-[var(--color-primary)] flex-shrink-0" />
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Fecha</span>
                      <span className="font-bold text-base sm:text-lg capitalize">{displayDateFormatted}</span>
                    </div>
                  </div>
                  <div className="flex items-center text-slate-200">
                    <Clock className="w-5 h-5 mr-3 text-[var(--color-primary)] flex-shrink-0" />
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Horario</span>
                      <span className="font-black text-lg sm:text-xl text-[var(--color-primary)]">{displaySlotTime} hs</span>
                    </div>
                  </div>
                </div>

                {/* Decoración Ticket Punch */}
                <div className="absolute -left-3 top-1/2 -translate-y-1/2 w-6 h-6 bg-slate-100 dark:bg-slate-900 rounded-full"></div>
                <div className="absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 bg-slate-100 dark:bg-slate-900 rounded-full"></div>
              </div>

              {/* FEEDBACK TOAST DE COMPARTIR */}
              {shareToast && (
                <div className="w-full mb-3 p-3 bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold rounded-xl flex items-center justify-center gap-2 animate-in fade-in slide-in-from-top-2">
                  <Check className="w-4 h-4" />
                  <span>{shareToast}</span>
                </div>
              )}

              {/* BOTONES DE ACCIÓN PROFESIONALES */}
              <div className="w-full space-y-2.5 mb-4">
                {/* 1. Compartir turno con la Comunidad OnlyPadel */}
                <button
                  type="button"
                  onClick={() => {
                    setCommunitySuccess(false);
                    setCommunityError('');
                    setShowCommunityModal(true);
                  }}
                  className="w-full flex items-center justify-center gap-2.5 bg-[var(--color-primary)] hover:opacity-90 text-[var(--color-primary-foreground)] font-black text-sm py-3.5 px-5 rounded-2xl shadow-md transition-all active:scale-[0.98]"
                >
                  <Users className="w-4 h-4" />
                  <span>🎾 Compartir turno con la Comunidad</span>
                </button>

                {/* 2. Enviar directamente al grupo de WhatsApp (sin selector de apps del SO) */}
                <button
                  type="button"
                  onClick={() => {
                    const text = `🎾 *¡Turno confirmado en ${clubName}!* 🎾\n\n` +
                      `🏟 *Cancha:* ${displayCourtName}\n` +
                      `📅 *Fecha:* ${displayDateFormatted}\n` +
                      `⏰ *Horario:* ${displaySlotTime} hs\n` +
                      `👤 *Organiza:* ${confirmedDetails?.playerName || formData.name}\n` +
                      `🔖 *Código:* ${bookingCode}\n\n` +
                      `¡Nos vemos en la cancha! 🏆`;
                    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
                    window.open(waUrl, '_blank');
                  }}
                  className="w-full flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba59] text-white font-bold text-xs py-3 px-4 rounded-2xl shadow-sm transition-all active:scale-[0.98]"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>📲 Enviar datos al grupo de WhatsApp</span>
                </button>

                {/* 2. Fila Calendarios: Google Calendar & Apple/Outlook (.ics) */}
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={googleCalendarUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs py-3 px-3 rounded-2xl border border-slate-200 dark:border-slate-700 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-blue-500" />
                    <span>Google Calendar</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleIcsDownload}
                    className="flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs py-3 px-3 rounded-2xl border border-slate-200 dark:border-slate-700 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Apple / Outlook (.ics)</span>
                  </button>
                </div>
              </div>

              {/* BOTÓN VOLVER AL INICIO */}
              <button 
                onClick={() => {
                  try {
                    window.sessionStorage.removeItem('last_confirmed_booking');
                    window.sessionStorage.removeItem(BOOKING_DRAFT_KEY);
                  } catch {}
                  window.location.href = '/';
                }} 
                className="font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white py-2.5 px-6 rounded-xl transition-colors text-xs"
              >
                Volver al inicio
              </button>
            </div>
          );
        })()}
      </div>

      {/* FOOTER FLOTANTE PWA */}
      {step < 3 && (
        <div className="z-50 shrink-0 border-t border-slate-200 bg-white/95 p-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
          {step === 1 ? (
            <button
              onClick={handleNextStep}
              disabled={!selectedCourt || !selectedSlot}
              className="w-full flex items-center justify-center bg-[var(--color-primary)] text-[var(--color-primary-foreground)] font-bold text-lg py-4 rounded-2xl shadow-lg shadow-[var(--color-primary)]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all hover:bg-[var(--color-primary)] active:scale-[0.98]"
            >
              Continuar <ArrowRight className="w-5 h-5 ml-2" />
            </button>
          ) : (
            <button
              onClick={handleFinalSubmit}
              disabled={submitting || (sysSettings?.requireLoginToBook && !userSession) || formData.name.trim().length < 2 || formData.phone.trim().length < 6}
              className="w-full flex items-center justify-center bg-slate-900 dark:bg-[var(--color-primary)] text-white font-bold text-lg py-4 rounded-2xl shadow-xl transition-all hover:bg-black dark:hover:bg-[var(--color-primary)] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Procesando...
                </>
              ) : (sysSettings?.requireLoginToBook && !userSession) ? (
                <>
                  <Lock className="w-5 h-5 mr-2" />
                  Identificate arriba para continuar
                </>
              ) : clientRequireDeposit ? (
                <>
                  <CreditCard className="w-5 h-5 mr-2" />
                  Pagar Seña y Reservar
                </>
              ) : (
                <>
                  Confirmar Reserva <ArrowRight className="w-5 h-5 ml-2" />
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* TABLÓN DE ANUNCIOS FLOTANTE POST-SPLASH CON CONTADOR CONFIGURABLE Y BOTÓN DE CIERRE */}
      {showFloatingAnnouncement && (sysSettings?.announcementActive || (sysSettings?.bubbleActive && sysSettings?.bubbleText)) && (
        <ClubAnnouncementBoard
          active={true}
          mode="floating"
          badge={sysSettings?.announcementBadge || 'COMUNICADO'}
          title={sysSettings?.announcementTitle || ''}
          text={sysSettings?.announcementText || sysSettings?.bubbleText || ''}
          link={sysSettings?.announcementLink || ''}
          linkText={sysSettings?.announcementLinkText || 'Ver más'}
          variant={sysSettings?.announcementVariant || 'theme'}
          duration={sysSettings?.announcementDuration || 5}
          autoClose={sysSettings?.announcementAutoClose ?? true}
          onClose={() => setShowFloatingAnnouncement(false)}
        />
      )}

      {/* MODAL PARA COMPARTIR TURNO CON LA COMUNIDAD */}
      {showCommunityModal && (
        <div className="fixed inset-0 z-[110] bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-[var(--color-primary)]/15 text-[var(--color-primary)]">
                  <Sparkles className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Compartir con la Comunidad
                  </h3>
                  <p className="text-xs text-slate-400">
                    Publicá tu turno en Turnos Armados y en el Muro
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCommunityModal(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            {communitySuccess ? (
              <div className="py-6 px-2 text-center space-y-4">
                <div className="w-16 h-16 mx-auto rounded-3xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center text-3xl shadow-inner">
                  🎾
                </div>
                <div className="space-y-1">
                  <h4 className="text-lg font-black text-slate-900 dark:text-white">
                    ¡Turno publicado en la Comunidad!
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                    Tu convocatoria ya está visible en Turnos Armados y en el Muro del club para que otros jugadores puedan sumarse.
                  </p>
                </div>
                <div className="flex flex-col gap-2 pt-2">
                  <a
                    href="/comunidad/turnos"
                    className="w-full py-3 rounded-2xl bg-[var(--color-primary)] text-white text-xs font-black shadow-md hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-1.5"
                  >
                    <span>Ver en Turnos Armados →</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowCommunityModal(false)}
                    className="w-full py-2.5 rounded-2xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition-colors"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCommunityShareSubmit} className="space-y-3.5 text-xs">
                {/* Resumen del Turno */}
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                  <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-200">
                    <span className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                      {confirmedDetails?.courtName}
                    </span>
                    <span className="text-[var(--color-primary)] font-black">
                      {confirmedDetails?.slotTime} hs
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                    {confirmedDetails?.dateFormatted}
                  </p>
                </div>

                {communityError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
                    {communityError}
                  </div>
                )}

                {/* ¿Cuántos faltan? */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    ¿Cuántos jugadores te faltan?
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[1, 2, 3].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setCommunitySlotsNeeded(num)}
                        className={`py-2 rounded-xl font-bold border transition-all ${
                          communitySlotsNeeded === num
                            ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)] shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        Falta {num}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Nivel y Posición */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300">
                      Nivel / Categoría
                    </label>
                    <input
                      type="text"
                      value={communityLevel}
                      onChange={(e) => setCommunityLevel(e.target.value)}
                      placeholder="Ej: 6ta pareja, 5ta..."
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 font-medium text-slate-800 dark:text-slate-100 focus:ring-1 focus:ring-[var(--color-primary)] outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300">
                      Posición Buscada
                    </label>
                    <select
                      value={communityPosition}
                      onChange={(e) => setCommunityPosition(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 font-medium text-slate-800 dark:text-slate-100 focus:ring-1 focus:ring-[var(--color-primary)] outline-none"
                    >
                      <option value="">Cualquiera</option>
                      <option value="DRIVE">Drive</option>
                      <option value="REVES">Revés</option>
                      <option value="AMBOS">Indistinto</option>
                    </select>
                  </div>
                </div>

                {/* Nota para la comunidad */}
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Mensaje / Nota para el Muro
                  </label>
                  <textarea
                    rows={2}
                    value={communityDescription}
                    onChange={(e) => setCommunityDescription(e.target.value)}
                    placeholder="Ej: Picadito parejo y con buena onda, nos falta uno para armar el partido..."
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 font-medium text-slate-800 dark:text-slate-100 resize-none focus:ring-1 focus:ring-[var(--color-primary)] outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowCommunityModal(false)}
                    className="px-4 py-2 rounded-xl text-slate-500 font-bold hover:bg-slate-100"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={communitySubmitting}
                    className="px-5 py-2.5 rounded-xl bg-[var(--color-primary)] hover:brightness-110 text-white font-bold shadow-md active:scale-95 transition-all flex items-center gap-1.5"
                  >
                    {communitySubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Publicar en la Comunidad 🚀
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* CSS Ocultar Scrollbar */}
      <style dangerouslySetInnerHTML={{
        __html: `
        .hide-scrollbar::-webkit-scrollbar { display: none; }
        .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}} />
    </div>
  );
}
