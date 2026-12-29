'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addDays, format } from 'date-fns';
import {
  Check,
  Copy,
  Download,
  Loader2,
  MapPin,
  RefreshCw,
  Save,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { InstagramIcon } from './InstagramIcon';
import {
  getFreeSlotsPosterData,
  savePosterSocialInfo,
  type FreeSlotsPosterPayload,
} from '@/actions/free-slots-poster';
import {
  buildFreeSlotsCaption,
  filterPosterCourts,
  renderFreeSlotsPoster,
  type PosterFormat,
  type PosterGroupBy,
  type PosterRenderOptions,
  type PosterTemplate,
  type PosterTimeBand,
} from '@/lib/marketing/free-slots-poster';

interface FreeSlotsPosterModalProps {
  open: boolean;
  onClose: () => void;
  initialDateStr?: string;
}

export default function FreeSlotsPosterModal({
  open,
  onClose,
  initialDateStr,
}: FreeSlotsPosterModalProps) {
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const tomorrowStr = useMemo(() => format(addDays(new Date(), 1), 'yyyy-MM-dd'), []);

  const [dateStr, setDateStr] = useState(initialDateStr || todayStr);
  const [payload, setPayload] = useState<FreeSlotsPosterPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Configuración visual
  const [posterFormat, setPosterFormat] = useState<PosterFormat>('story');
  const [template, setTemplate] = useState<PosterTemplate>('dark_sport');
  const [groupBy, setGroupBy] = useState<PosterGroupBy>('by_court');
  const [timeBand, setTimeBand] = useState<PosterTimeBand>('all');
  const [hidePastToday, setHidePastToday] = useState(true);
  const [selectedCourtIds, setSelectedCourtIds] = useState<string[]>([]);

  // Textos & visibilidad
  const [headline, setHeadline] = useState('TURNOS LIBRES');
  const [promoText, setPromoText] = useState('');
  const [showPrice, setShowPrice] = useState(false);
  const [showBookingUrl, setShowBookingUrl] = useState(true);
  const [showWhatsapp, setShowWhatsapp] = useState(true);
  const [showInstagram, setShowInstagram] = useState(true);
  const [showAddress, setShowAddress] = useState(true);

  // Campos de IG & Dirección editables + guardables
  const [instagramHandle, setInstagramHandle] = useState('');
  const [clubAddress, setClubAddress] = useState('');
  const [savingSocial, setSavingSocial] = useState(false);

  // Estado de acciones
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [canNativeShare, setCanNativeShare] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (open && initialDateStr) {
      setDateStr(initialDateStr);
    }
  }, [open, initialDateStr]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      setCanNativeShare(true);
    }
  }, []);

  const loadData = useCallback(async (targetDate: string) => {
    setLoading(true);
    setError(null);
    const res = await getFreeSlotsPosterData(targetDate);
    if (res.success) {
      setPayload(res.data);
      setSelectedCourtIds(res.data.courts.map((c) => c.courtId));
      setInstagramHandle(res.data.branding.instagramHandle || '');
      setClubAddress(res.data.branding.clubAddress || '');
    } else {
      setError(res.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadData(dateStr);
  }, [open, dateStr, loadData]);

  const filteredCourts = useMemo(() => {
    if (!payload) return [];
    return filterPosterCourts(payload.courts, {
      selectedCourtIds,
      timeBand,
      hidePastToday,
      dateStr,
      todayDateStr: todayStr,
    });
  }, [payload, selectedCourtIds, timeBand, hidePastToday, dateStr, todayStr]);

  const totalFreeSlots = useMemo(
    () => filteredCourts.reduce((acc, c) => acc + c.slots.length, 0),
    [filteredCourts]
  );

  const renderOptions: PosterRenderOptions | null = useMemo(() => {
    if (!payload) return null;
    const cleanIg = instagramHandle.trim();
    const formattedIg = cleanIg ? (cleanIg.startsWith('@') ? cleanIg : `@${cleanIg}`) : '';
    return {
      dateStr,
      format: posterFormat,
      template,
      groupBy,
      headline,
      promoText,
      showPrice,
      showAddress,
      showWhatsapp,
      showInstagram,
      showBookingUrl,
      courts: filteredCourts,
      branding: {
        ...payload.branding,
        instagramHandle: formattedIg,
        clubAddress: clubAddress.trim(),
      },
    };
  }, [
    payload,
    dateStr,
    posterFormat,
    template,
    groupBy,
    headline,
    promoText,
    showPrice,
    showAddress,
    showWhatsapp,
    showInstagram,
    showBookingUrl,
    filteredCourts,
    instagramHandle,
    clubAddress,
  ]);

  // Renderizar vista previa HD cada vez que cambia alguna opción
  useEffect(() => {
    if (!open || !renderOptions || !canvasRef.current) return;
    let cancelled = false;
    void (async () => {
      if (!canvasRef.current || cancelled) return;
      await renderFreeSlotsPoster(canvasRef.current, renderOptions);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, renderOptions]);

  if (!open) return null;

  const getPosterBlob = async (): Promise<Blob | null> => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/png', 1);
    });
  };

  const handleDownload = async () => {
    const blob = await getPosterBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `turnos-libres-${dateStr}-${posterFormat}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setActionToast('Imagen PNG HD descargada.');
    setTimeout(() => setActionToast(null), 2500);
  };

  const handleShare = async () => {
    if (!renderOptions) return;
    setSharing(true);
    try {
      const blob = await getPosterBlob();
      if (!blob) {
        setSharing(false);
        return;
      }
      const file = new File([blob], `turnos-libres-${dateStr}.png`, { type: 'image/png' });
      const caption = buildFreeSlotsCaption(renderOptions);

      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };

      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: `${renderOptions.branding.clubName} · Turnos Libres`,
          text: caption,
        });
        setActionToast('¡Placa lista para publicar!');
        setTimeout(() => setActionToast(null), 2500);
      } else {
        await handleDownload();
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        await handleDownload();
      }
    } finally {
      setSharing(false);
    }
  };

  const handleCopyCaption = async () => {
    if (!renderOptions) return;
    const caption = buildFreeSlotsCaption(renderOptions);
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      setActionToast('Texto copiado para WhatsApp / Instagram.');
      setTimeout(() => {
        setCopiedCaption(false);
        setActionToast(null);
      }, 2500);
    } catch {
      setActionToast('No se pudo copiar al portapapeles.');
    }
  };

  const handleSaveSocial = async () => {
    setSavingSocial(true);
    const res = await savePosterSocialInfo({ instagramHandle, clubAddress });
    setSavingSocial(false);
    if (res.success) {
      setInstagramHandle(res.instagramHandle || '');
      setClubAddress(res.clubAddress || '');
      setActionToast('Instagram y dirección guardados en tu club.');
      setTimeout(() => setActionToast(null), 2500);
    }
  };

  const toggleCourt = (courtId: string) => {
    setSelectedCourtIds((prev) =>
      prev.includes(courtId) ? prev.filter((id) => id !== courtId) : [...prev, courtId]
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-5xl max-h-[94dvh] rounded-t-3xl sm:rounded-3xl bg-card text-card-foreground border border-border shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-950 text-white border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 flex items-center justify-center shrink-0 shadow-md">
              <InstagramIcon className="w-5 h-5 text-white" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black truncate">
                Placa de Turnos Libres · IG & WhatsApp
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {loading
                  ? 'Cargando disponibilidad en tiempo real...'
                  : `${totalFreeSlots} ${totalFreeSlots === 1 ? 'turno libre' : 'turnos libres'} listos para publicar`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadData(dateStr)}
              disabled={loading}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
              title="Actualizar turnos"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Contenido principal */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-5">
          {/* COLUMNA IZQUIERDA: PREVIEW EN VIVO */}
          <div className="lg:col-span-5 flex flex-col items-center justify-start gap-3">
            <div className="w-full max-w-[290px] sm:max-w-[330px] rounded-2xl overflow-hidden border border-border bg-slate-950 shadow-xl relative">
              {loading && (
                <div className="absolute inset-0 z-10 bg-slate-950/75 flex items-center justify-center">
                  <Loader2 className="w-7 h-7 text-emerald-400 animate-spin" />
                </div>
              )}
              <canvas
                ref={canvasRef}
                className="w-full h-auto block"
                style={{ aspectRatio: posterFormat === 'story' ? '9 / 16' : '4 / 5' }}
              />
            </div>

            {actionToast && (
              <div className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold text-center">
                {actionToast}
              </div>
            )}

            {/* Botones principales de publicación */}
            <div className="w-full max-w-[330px] space-y-2">
              {canNativeShare && (
                <button
                  type="button"
                  disabled={loading || sharing}
                  onClick={() => void handleShare()}
                  className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-500 via-pink-500 to-purple-600 hover:opacity-95 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all"
                >
                  {sharing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                  Compartir a Instagram / WhatsApp
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleDownload()}
                  className="py-2.5 px-3 rounded-2xl text-xs font-black flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition-transform"
                  style={{
                    backgroundColor: 'var(--color-primary)',
                    color: 'var(--color-primary-foreground)',
                  }}
                >
                  <Download className="w-4 h-4" />
                  Descargar PNG
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleCopyCaption()}
                  className="py-2.5 px-3 rounded-2xl bg-muted hover:bg-muted/80 border border-border text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                >
                  {copiedCaption ? (
                    <Check className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  {copiedCaption ? 'Copiado' : 'Copiar texto'}
                </button>
              </div>
            </div>
          </div>

          {/* COLUMNA DERECHA: CONTROLES */}
          <div className="lg:col-span-7 space-y-4">
            {error && (
              <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold">
                {error}
              </div>
            )}

            {/* 1. Fecha */}
            <div className="p-3.5 rounded-2xl border border-border bg-muted/20 space-y-2.5">
              <p className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                1. Fecha y Franja Horaria
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDateStr(todayStr)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black border ${
                    dateStr === todayStr
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                      : 'bg-card border-border'
                  }`}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() => setDateStr(tomorrowStr)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black border ${
                    dateStr === tomorrowStr
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                      : 'bg-card border-border'
                  }`}
                >
                  Mañana
                </button>
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => e.target.value && setDateStr(e.target.value)}
                  className="h-8 px-2.5 rounded-xl bg-card border border-border text-xs font-bold"
                />
              </div>

              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {([
                  { id: 'all', label: 'Todo el día' },
                  { id: 'morning', label: 'Mañana' },
                  { id: 'afternoon', label: 'Tarde' },
                  { id: 'night', label: 'Noche' },
                ] as const).map((band) => (
                  <button
                    key={band.id}
                    type="button"
                    onClick={() => setTimeBand(band.id)}
                    className={`py-1.5 px-2 rounded-xl text-[11px] font-black border ${
                      timeBand === band.id
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-transparent'
                        : 'bg-card border-border text-muted-foreground'
                    }`}
                  >
                    {band.label}
                  </button>
                ))}
              </div>

              {dateStr === todayStr && (
                <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hidePastToday}
                    onChange={(e) => setHidePastToday(e.target.checked)}
                    className="rounded"
                  />
                  Ocultar horarios que ya pasaron hoy
                </label>
              )}
            </div>

            {/* 2. Formato y Plantilla */}
            <div className="p-3.5 rounded-2xl border border-border bg-muted/20 space-y-2.5">
              <p className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                2. Formato y Estilo Visual
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPosterFormat('story')}
                  className={`py-2 px-3 rounded-xl text-xs font-black border ${
                    posterFormat === 'story'
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                      : 'bg-card border-border'
                  }`}
                >
                  📱 Story / Estado (9:16)
                </button>
                <button
                  type="button"
                  onClick={() => setPosterFormat('feed')}
                  className={`py-2 px-3 rounded-xl text-xs font-black border ${
                    posterFormat === 'feed'
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] border-transparent'
                      : 'bg-card border-border'
                  }`}
                >
                  🖼️ Post Feed (4:5)
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'dark_sport', label: 'Pro Sport' },
                  { id: 'club_blur', label: 'Foto Club' },
                  { id: 'light_minimal', label: 'Minimal Claro' },
                ] as const).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setTemplate(tpl.id)}
                    className={`py-2 px-2 rounded-xl text-[11px] font-black border ${
                      template === tpl.id
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-transparent'
                        : 'bg-card border-border text-muted-foreground'
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setGroupBy('by_court')}
                  className={`py-1.5 px-2 rounded-xl text-[11px] font-black border ${
                    groupBy === 'by_court'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                      : 'bg-card border-border text-muted-foreground'
                  }`}
                >
                  Agrupar por Cancha
                </button>
                <button
                  type="button"
                  onClick={() => setGroupBy('by_time')}
                  className={`py-1.5 px-2 rounded-xl text-[11px] font-black border ${
                    groupBy === 'by_time'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                      : 'bg-card border-border text-muted-foreground'
                  }`}
                >
                  Agrupar por Horario
                </button>
              </div>
            </div>

            {/* 3. Canchas incluidas */}
            {payload && payload.courts.length > 1 && (
              <div className="p-3.5 rounded-2xl border border-border bg-muted/20 space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                  3. Canchas incluidas
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {payload.courts.map((c) => {
                    const active = selectedCourtIds.includes(c.courtId);
                    return (
                      <button
                        key={c.courtId}
                        type="button"
                        onClick={() => toggleCourt(c.courtId)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                          active
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                            : 'bg-card border-border text-muted-foreground opacity-60'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {c.courtName} ({c.slots.length})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. Textos, Redes y Datos visibles */}
            <div className="p-3.5 rounded-2xl border border-border bg-muted/20 space-y-3">
              <p className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                4. Textos y Datos del Club
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground">Título principal</label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="TURNOS LIBRES"
                    className="w-full h-9 px-3 rounded-xl bg-card border border-border text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground">Promo o bajada (opcional)</label>
                  <input
                    type="text"
                    value={promoText}
                    onChange={(e) => setPromoText(e.target.value)}
                    placeholder="Ej: ¡Últimos turnos! Reservá online"
                    className="w-full h-9 px-3 rounded-xl bg-card border border-border text-xs font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                    <InstagramIcon className="w-3 h-3" /> Instagram del club
                  </label>
                  <input
                    type="text"
                    value={instagramHandle}
                    onChange={(e) => setInstagramHandle(e.target.value)}
                    placeholder="@tuclubpadel"
                    className="w-full h-9 px-3 rounded-xl bg-card border border-border text-xs font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> Dirección del club
                  </label>
                  <input
                    type="text"
                    value={clubAddress}
                    onChange={(e) => setClubAddress(e.target.value)}
                    placeholder="Ej: Av. San Martín 1234"
                    className="w-full h-9 px-3 rounded-xl bg-card border border-border text-xs font-medium"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                  {[
                    { label: 'Precio', checked: showPrice, set: setShowPrice },
                    { label: 'Link Web', checked: showBookingUrl, set: setShowBookingUrl },
                    { label: 'WhatsApp', checked: showWhatsapp, set: setShowWhatsapp },
                    { label: 'Instagram', checked: showInstagram, set: setShowInstagram },
                    { label: 'Dirección', checked: showAddress, set: setShowAddress },
                  ].map((opt) => (
                    <label
                      key={opt.label}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-card border border-border cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={opt.checked}
                        onChange={(e) => opt.set(e.target.checked)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={savingSocial}
                  onClick={() => void handleSaveSocial()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-card hover:bg-muted border border-border text-[11px] font-black"
                  title="Guardar @instagram y dirección para próximas placas"
                >
                  {savingSocial ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                  Guardar IG / Dir.
                </button>
              </div>

              <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                En Instagram Stories dejá el sticker de enlace en la zona inferior: la placa ya respeta los márgenes seguros.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
