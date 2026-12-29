import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { PosterCourtSlots } from '@/actions/free-slots-poster';

export type PosterFormat = 'story' | 'feed';
export type PosterTemplate = 'dark_sport' | 'club_blur' | 'light_minimal';
export type PosterTimeBand = 'all' | 'morning' | 'afternoon' | 'night';
export type PosterGroupBy = 'by_court' | 'by_time';

export interface PosterRenderOptions {
  dateStr: string;
  format: PosterFormat;
  template: PosterTemplate;
  groupBy: PosterGroupBy;
  headline: string;
  promoText: string;
  showPrice: boolean;
  showAddress: boolean;
  showWhatsapp: boolean;
  showInstagram: boolean;
  showBookingUrl: boolean;
  courts: PosterCourtSlots[];
  branding: {
    clubName: string;
    clubLogo: string;
    sportEmoji: string;
    primaryColor: string;
    primaryForeground: string;
    secondaryColor: string;
    bgImage: string;
    whatsappPhone: string;
    bookingUrl: string;
    instagramHandle: string;
    clubAddress: string;
  };
}

export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function matchesTimeBand(timeStr: string, band: PosterTimeBand): boolean {
  if (band === 'all') return true;
  const mins = timeToMinutes(timeStr);
  // Turnos trasnoche (00:00 - 04:00) se consideran noche
  if (band === 'morning') return mins >= 6 * 60 && mins < 13 * 60;
  if (band === 'afternoon') return mins >= 13 * 60 && mins < 19 * 60;
  if (band === 'night') return mins >= 19 * 60 || mins < 4 * 60;
  return true;
}

export function filterPosterCourts(
  courts: PosterCourtSlots[],
  opts: {
    selectedCourtIds: string[];
    timeBand: PosterTimeBand;
    hidePastToday: boolean;
    dateStr: string;
    nowMinutes?: number;
    todayDateStr?: string;
  }
): PosterCourtSlots[] {
  const now = new Date();
  const todayStr = opts.todayDateStr || format(now, 'yyyy-MM-dd');
  const currentMins = opts.nowMinutes ?? now.getHours() * 60 + now.getMinutes();
  const isToday = opts.dateStr === todayStr;

  return courts
    .filter((c) => opts.selectedCourtIds.includes(c.courtId))
    .map((c) => ({
      ...c,
      slots: c.slots.filter((s) => {
        if (!matchesTimeBand(s.time, opts.timeBand)) return false;
        if (isToday && opts.hidePastToday) {
          const m = timeToMinutes(s.time);
          // Permitir horarios trasnoche (00:00 - 03:59) como futuro del mismo día operativo
          const effectiveMins = m < 4 * 60 ? m + 24 * 60 : m;
          if (effectiveMins <= currentMins) return false;
        }
        return true;
      }),
    }))
    .filter((c) => c.slots.length > 0);
}

export function buildFreeSlotsCaption(options: PosterRenderOptions): string {
  const d = new Date(`${options.dateStr}T12:00:00`);
  const dayLabel = format(d, "EEEE d 'de' MMMM", { locale: es });
  const capitalizedDay = dayLabel.charAt(0).toUpperCase() + dayLabel.slice(1);

  const lines: string[] = [];
  lines.push(`${options.branding.sportEmoji || '🎾'} *${options.headline.toUpperCase()} — ${options.branding.clubName}*`);
  lines.push(`📅 ${capitalizedDay}`);

  if (options.promoText.trim()) {
    lines.push(`🔥 ${options.promoText.trim()}`);
  }
  lines.push('');

  if (options.groupBy === 'by_court') {
    for (const c of options.courts) {
      if (c.slots.length === 0) continue;
      const times = c.slots.map((s) => `${s.time} hs`).join(' · ');
      const priceSuffix =
        options.showPrice && c.price > 0 ? ` ($${c.price.toLocaleString('es-AR')})` : '';
      lines.push(`🏟️ *${c.courtName}*${priceSuffix}: ${times}`);
    }
  } else {
    const byTime = new Map<string, string[]>();
    for (const c of options.courts) {
      for (const s of c.slots) {
        const list = byTime.get(s.time) || [];
        list.push(c.courtName);
        byTime.set(s.time, list);
      }
    }
    const sortedTimes = Array.from(byTime.keys()).sort();
    for (const t of sortedTimes) {
      const names = byTime.get(t)!;
      lines.push(`⏰ *${t} hs* — ${names.join(', ')}`);
    }
  }

  lines.push('');
  if (options.showBookingUrl && options.branding.bookingUrl) {
    lines.push(`📲 Reservá online: https://${options.branding.bookingUrl.replace(/^https?:\/\//, '')}`);
  }
  if (options.showWhatsapp && options.branding.whatsappPhone) {
    lines.push(`💬 WhatsApp: ${options.branding.whatsappPhone}`);
  }
  if (options.showInstagram && options.branding.instagramHandle) {
    lines.push(`📸 ${options.branding.instagramHandle}`);
  }
  if (options.showAddress && options.branding.clubAddress) {
    lines.push(`📍 ${options.branding.clubAddress}`);
  }

  return lines.join('\n');
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(16, 185, 129, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timeout);
      resolve(null);
    };
    img.src = src;
  });
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 1 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}…`;
}

function sanitizeHex(color?: string): string {
  const val = (color || '').trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(val)) return val;
  return '#10b981';
}

export async function renderFreeSlotsPoster(
  canvas: HTMLCanvasElement,
  options: PosterRenderOptions
): Promise<void> {
  const W = 1080;
  const H = options.format === 'story' ? 1920 : 1350;
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isLight = options.template === 'light_minimal';
  const primary = sanitizeHex(options.branding.primaryColor);
  const primaryFg = options.branding.primaryForeground || '#ffffff';
  const secondary = sanitizeHex(options.branding.secondaryColor || '#0ea5e9');

  const [logoImg, bgImg] = await Promise.all([
    loadImageSafe(options.branding.clubLogo),
    options.template === 'club_blur' ? loadImageSafe(options.branding.bgImage) : Promise.resolve(null),
  ]);

  // =========================================================
  // 1. FONDO SEGÚN PLANTILLA
  // =========================================================
  if (isLight) {
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#f8fafc');
    bgGrad.addColorStop(0.55, '#ffffff');
    bgGrad.addColorStop(1, '#eef2f7');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Glow superior suave con color primario
    const topGlow = ctx.createRadialGradient(W * 0.85, H * 0.08, 30, W * 0.85, H * 0.08, 620);
    topGlow.addColorStop(0, hexToRgba(primary, 0.22));
    topGlow.addColorStop(1, hexToRgba(primary, 0));
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, W, H);

    const botGlow = ctx.createRadialGradient(W * 0.15, H * 0.92, 30, W * 0.15, H * 0.92, 540);
    botGlow.addColorStop(0, hexToRgba(secondary, 0.16));
    botGlow.addColorStop(1, hexToRgba(secondary, 0));
    ctx.fillStyle = botGlow;
    ctx.fillRect(0, 0, W, H);
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#050814');
    bgGrad.addColorStop(0.5, '#0b1224');
    bgGrad.addColorStop(1, '#040711');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    if (options.template === 'club_blur' && bgImg) {
      ctx.save();
      const imgRatio = bgImg.width / bgImg.height;
      const canvasRatio = W / H;
      let drawW = W;
      let drawH = H;
      let drawX = 0;
      let drawY = 0;
      if (imgRatio > canvasRatio) {
        drawH = H * 1.12;
        drawW = drawH * imgRatio;
        drawX = (W - drawW) / 2;
        drawY = (H - drawH) / 2;
      } else {
        drawW = W * 1.12;
        drawH = drawW / imgRatio;
        drawX = (W - drawW) / 2;
        drawY = (H - drawH) / 2;
      }
      ctx.filter = 'blur(16px)';
      ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
      ctx.restore();

      const overlay = ctx.createLinearGradient(0, 0, 0, H);
      overlay.addColorStop(0, 'rgba(4, 7, 17, 0.78)');
      overlay.addColorStop(0.45, 'rgba(6, 11, 24, 0.68)');
      overlay.addColorStop(1, 'rgba(4, 7, 17, 0.88)');
      ctx.fillStyle = overlay;
      ctx.fillRect(0, 0, W, H);
    }

    // Luces radiales con la paleta del club
    const g1 = ctx.createRadialGradient(W * 0.16, H * 0.12, 20, W * 0.16, H * 0.12, 600);
    g1.addColorStop(0, hexToRgba(primary, 0.34));
    g1.addColorStop(1, hexToRgba(primary, 0));
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W * 0.88, H * 0.84, 20, W * 0.88, H * 0.84, 580);
    g2.addColorStop(0, hexToRgba(secondary, 0.24));
    g2.addColorStop(1, hexToRgba(secondary, 0));
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Líneas geométricas sutiles estilo cancha de pádel
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 2;
    ctx.strokeRect(44, 44, W - 88, H - 88);
    ctx.beginPath();
    ctx.moveTo(44, H / 2);
    ctx.lineTo(W - 44, H / 2);
    ctx.stroke();
    ctx.restore();
  }

  // Barra de acento superior
  const barGrad = ctx.createLinearGradient(0, 0, W, 0);
  barGrad.addColorStop(0, primary);
  barGrad.addColorStop(1, secondary);
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, W, 14);

  // =========================================================
  // 2. HEADER (ZONA SEGURA DE STORIES ARRIBA)
  // =========================================================
  const padX = 72;
  const contentW = W - padX * 2;
  const isStory = options.format === 'story';
  let cursorY = isStory ? 148 : 74;

  const textMain = isLight ? '#0f172a' : '#ffffff';
  const textMuted = isLight ? '#475569' : '#94a3b8';

  // Logo + Nombre del club
  const logoSize = isStory ? 116 : 92;
  const logoBoxX = padX;
  const logoBoxY = cursorY;

  ctx.save();
  drawRoundedRect(ctx, logoBoxX, logoBoxY, logoSize, logoSize, 26);
  ctx.fillStyle = isLight ? '#ffffff' : 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.16)';
  ctx.stroke();

  if (logoImg) {
    ctx.clip();
    const innerPad = 12;
    const avail = logoSize - innerPad * 2;
    const scale = Math.min(avail / logoImg.width, avail / logoImg.height);
    const dw = logoImg.width * scale;
    const dh = logoImg.height * scale;
    ctx.drawImage(logoImg, logoBoxX + (logoSize - dw) / 2, logoBoxY + (logoSize - dh) / 2, dw, dh);
  } else {
    ctx.font = `700 ${Math.round(logoSize * 0.52)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = primary;
    ctx.fillText(options.branding.sportEmoji || '🎾', logoBoxX + logoSize / 2, logoBoxY + logoSize / 2 + 4);
  }
  ctx.restore();

  // Nombre del club + @instagram al lado del logo
  const titleX = logoBoxX + logoSize + 28;
  const titleMaxW = W - padX - titleX;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = textMain;
  ctx.font = `900 ${isStory ? 44 : 38}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.fillText(truncateText(ctx, options.branding.clubName, titleMaxW), titleX, logoBoxY + (isStory ? 50 : 42));

  const igLine = options.showInstagram && options.branding.instagramHandle
    ? options.branding.instagramHandle
    : options.branding.bookingUrl;
  ctx.fillStyle = isLight ? '#334155' : hexToRgba('#ffffff', 0.72);
  ctx.font = `700 ${isStory ? 26 : 23}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.fillText(truncateText(ctx, igLine, titleMaxW), titleX, logoBoxY + (isStory ? 92 : 78));

  cursorY += logoSize + (isStory ? 44 : 30);

  // Pill de fecha + Título grande
  const d = new Date(`${options.dateStr}T12:00:00`);
  const formattedDate = format(d, "EEEE d 'de' MMMM", { locale: es }).toUpperCase();

  ctx.font = `800 ${isStory ? 24 : 21}px system-ui, -apple-system, sans-serif`;
  const datePillText = `📅  ${formattedDate}`;
  const datePillW = Math.min(contentW, ctx.measureText(datePillText).width + 52);
  const datePillH = isStory ? 54 : 46;

  drawRoundedRect(ctx, padX, cursorY, datePillW, datePillH, 999);
  ctx.fillStyle = primary;
  ctx.fill();

  ctx.fillStyle = primaryFg;
  ctx.textBaseline = 'middle';
  ctx.fillText(datePillText, padX + 26, cursorY + datePillH / 2 + 1);

  cursorY += datePillH + (isStory ? 26 : 18);

  // Headline principal
  ctx.fillStyle = textMain;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `900 ${isStory ? 74 : 62}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  const headlineText = (options.headline || 'TURNOS LIBRES').trim().toUpperCase();
  ctx.fillText(truncateText(ctx, headlineText, contentW), padX, cursorY + (isStory ? 62 : 52));
  cursorY += isStory ? 82 : 68;

  // Promo / bajada editable
  if (options.promoText.trim()) {
    ctx.fillStyle = isLight ? '#0f172a' : primary;
    ctx.font = `700 ${isStory ? 28 : 24}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(truncateText(ctx, options.promoText.trim(), contentW), padX, cursorY + 24);
    cursorY += isStory ? 44 : 36;
  } else {
    cursorY += 12;
  }

  // =========================================================
  // 3. ÁREA CENTRAL DE TURNOS LIBRES (AUTO-ADAPTABLE)
  // =========================================================
  const footerHeight = isStory ? 260 : 196;
  const footerBottomMargin = isStory ? 130 : 48;
  const bodyBottomY = H - footerHeight - footerBottomMargin;
  const availH = Math.max(240, bodyBottomY - cursorY - 20);

  const totalFreeSlots = options.courts.reduce((acc, c) => acc + c.slots.length, 0);

  if (totalFreeSlots === 0) {
    drawRoundedRect(ctx, padX, cursorY + 20, contentW, 220, 32);
    ctx.fillStyle = isLight ? '#ffffff' : 'rgba(255, 255, 255, 0.06)';
    ctx.fill();
    ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textMain;
    ctx.font = '800 34px system-ui, -apple-system, sans-serif';
    ctx.fillText('No hay turnos libres para los filtros elegidos', W / 2, cursorY + 115);
    ctx.fillStyle = textMuted;
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('Probá cambiar la fecha, franja horaria o canchas.', W / 2, cursorY + 165);
    ctx.textAlign = 'left';
  } else if (options.groupBy === 'by_court') {
    const activeCourts = options.courts.filter((c) => c.slots.length > 0);
    const numCourts = activeCourts.length;
    const cardGap = numCourts >= 5 ? 16 : 22;
    const maxCardH = Math.floor((availH - cardGap * (numCourts - 1)) / numCourts);

    // Compactación inteligente si hay muchas canchas o muchos horarios
    const compact = numCourts >= 4 || maxCardH < 175;
    const pillH = compact ? 52 : 62;
    const pillFont = compact ? 25 : 29;
    const pillGapX = compact ? 12 : 16;
    const pillGapY = compact ? 10 : 14;
    const cardPadX = compact ? 28 : 34;
    const cardPadY = compact ? 20 : 26;
    const headerRowH = compact ? 42 : 52;

    let y = cursorY + 10;

    for (const court of activeCourts) {
      // Calcular cuántas filas de pills entran
      const innerW = contentW - cardPadX * 2;
      const pillsPerRow = compact ? 5 : 4;
      const pillW = Math.floor((innerW - pillGapX * (pillsPerRow - 1)) / pillsPerRow);
      const maxRowsPossible = Math.max(
        1,
        Math.floor((maxCardH - cardPadY * 2 - headerRowH + pillGapY) / (pillH + pillGapY))
      );
      const neededRows = Math.ceil(court.slots.length / pillsPerRow);
      const rows = Math.min(neededRows, maxRowsPossible);
      const cardH = Math.min(
        maxCardH,
        cardPadY * 2 + headerRowH + rows * pillH + Math.max(0, rows - 1) * pillGapY
      );

      // Tarjeta de cancha
      ctx.save();
      drawRoundedRect(ctx, padX, y, contentW, cardH, 28);
      if (isLight) {
        ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 8;
        ctx.fillStyle = '#ffffff';
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      }
      ctx.fill();
      ctx.restore();

      drawRoundedRect(ctx, padX, y, contentW, cardH, 28);
      ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.13)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Barra lateral de acento en la tarjeta
      drawRoundedRect(ctx, padX + 10, y + 18, 8, cardH - 36, 999);
      ctx.fillStyle = primary;
      ctx.fill();

      // Título de la cancha + precio opcional
      const headerY = y + cardPadY + (compact ? 22 : 26);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = textMain;
      ctx.font = `900 ${compact ? 28 : 34}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(truncateText(ctx, court.courtName, innerW * 0.65), padX + cardPadX + 10, headerY);

      if (options.showPrice && court.price > 0) {
        const priceStr = `$${court.price.toLocaleString('es-AR')}`;
        ctx.textAlign = 'right';
        ctx.fillStyle = isLight ? '#059669' : primary;
        ctx.font = `800 ${compact ? 24 : 28}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillText(priceStr, padX + contentW - cardPadX, headerY);
        ctx.textAlign = 'left';
      } else {
        const countLabel = `${court.slots.length} ${court.slots.length === 1 ? 'libre' : 'libres'}`;
        ctx.textAlign = 'right';
        ctx.fillStyle = textMuted;
        ctx.font = `700 ${compact ? 20 : 22}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(countLabel, padX + contentW - cardPadX, headerY);
        ctx.textAlign = 'left';
      }

      // Pills de horarios
      const maxSlotsToDraw = rows * pillsPerRow;
      const overflow = court.slots.length > maxSlotsToDraw;
      const visibleSlots = overflow ? court.slots.slice(0, maxSlotsToDraw - 1) : court.slots;
      const startPillsY = y + cardPadY + headerRowH;

      visibleSlots.forEach((slot, idx) => {
        const r = Math.floor(idx / pillsPerRow);
        const col = idx % pillsPerRow;
        const px = padX + cardPadX + col * (pillW + pillGapX);
        const py = startPillsY + r * (pillH + pillGapY);

        drawRoundedRect(ctx, px, py, pillW, pillH, 16);
        if (slot.isReleased) {
          ctx.fillStyle = hexToRgba(primary, isLight ? 0.2 : 0.28);
          ctx.fill();
          ctx.strokeStyle = primary;
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillStyle = isLight ? '#f1f5f9' : 'rgba(255, 255, 255, 0.1)';
          ctx.fill();
          ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.14)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = textMain;
        ctx.font = `900 ${pillFont}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillText(slot.time, px + pillW / 2, py + pillH / 2 + 1);
      });

      if (overflow) {
        const idx = maxSlotsToDraw - 1;
        const r = Math.floor(idx / pillsPerRow);
        const col = idx % pillsPerRow;
        const px = padX + cardPadX + col * (pillW + pillGapX);
        const py = startPillsY + r * (pillH + pillGapY);
        const remaining = court.slots.length - (maxSlotsToDraw - 1);

        drawRoundedRect(ctx, px, py, pillW, pillH, 16);
        ctx.fillStyle = primary;
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = primaryFg;
        ctx.font = `900 ${pillFont - 2}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(`+${remaining} más`, px + pillW / 2, py + pillH / 2 + 1);
      }

      ctx.textAlign = 'left';
      y += cardH + cardGap;
    }
  } else {
    // Agrupado por horario
    const timeMap = new Map<string, string[]>();
    for (const c of options.courts) {
      for (const s of c.slots) {
        const arr = timeMap.get(s.time) || [];
        arr.push(c.courtName);
        timeMap.set(s.time, arr);
      }
    }
    const sortedEntries = Array.from(timeMap.entries()).sort(([a], [b]) => a.localeCompare(b));
    const cols = sortedEntries.length > 8 ? 3 : 2;
    const gap = 18;
    const cellW = Math.floor((contentW - gap * (cols - 1)) / cols);
    const maxRows = Math.ceil(sortedEntries.length / cols);
    const cellH = Math.min(132, Math.max(84, Math.floor((availH - gap * (maxRows - 1)) / maxRows)));
    const visibleCount = Math.min(
      sortedEntries.length,
      cols * Math.max(1, Math.floor((availH + gap) / (cellH + gap)))
    );

    const startY = cursorY + 14;
    for (let i = 0; i < visibleCount; i++) {
      const [time, courtNames] = sortedEntries[i];
      const r = Math.floor(i / cols);
      const col = i % cols;
      const cx = padX + col * (cellW + gap);
      const cy = startY + r * (cellH + gap);

      drawRoundedRect(ctx, cx, cy, cellW, cellH, 24);
      ctx.fillStyle = isLight ? '#ffffff' : 'rgba(15, 23, 42, 0.76)';
      ctx.fill();
      ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isLight ? '#0f172a' : primary;
      ctx.font = `900 ${cellH < 100 ? 32 : 40}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillText(`${time} hs`, cx + 26, cy + cellH * 0.38);

      ctx.fillStyle = textMuted;
      ctx.font = `700 ${cellH < 100 ? 18 : 22}px system-ui, -apple-system, sans-serif`;
      const subtitle =
        courtNames.length === 1 ? courtNames[0] : `${courtNames.length} canchas libres`;
      ctx.fillText(truncateText(ctx, subtitle, cellW - 52), cx + 26, cy + cellH * 0.72);
    }
  }

  // =========================================================
  // 4. FOOTER CTA (ZONA SEGURA INFERIOR PARA STICKER LINK IG)
  // =========================================================
  const footerY = H - footerHeight - footerBottomMargin + 16;
  const footerCardH = footerHeight - 24;

  drawRoundedRect(ctx, padX, footerY, contentW, footerCardH, 32);
  ctx.fillStyle = isLight ? '#0f172a' : 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.strokeStyle = hexToRgba(primary, 0.45);
  ctx.lineWidth = 2.5;
  ctx.stroke();

  let fy = footerY + (isStory ? 44 : 34);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#94a3b8';
  ctx.font = `800 ${isStory ? 22 : 19}px system-ui, -apple-system, sans-serif`;
  ctx.fillText('RESERVÁ ONLINE AL INSTANTE', W / 2, fy);

  if (options.showBookingUrl && options.branding.bookingUrl) {
    fy += isStory ? 54 : 44;
    const urlText = options.branding.bookingUrl.replace(/^https?:\/\//, '');
    ctx.font = `900 ${isStory ? 36 : 30}px system-ui, -apple-system, sans-serif`;
    const pillW = Math.min(contentW - 60, ctx.measureText(urlText).width + 72);
    const pillH = isStory ? 66 : 54;
    drawRoundedRect(ctx, (W - pillW) / 2, fy - pillH / 2, pillW, pillH, 999);
    ctx.fillStyle = primary;
    ctx.fill();

    ctx.fillStyle = primaryFg;
    ctx.fillText(truncateText(ctx, urlText, pillW - 36), W / 2, fy + 2);
  }

  // Línea de metadatos (WhatsApp · Instagram · Dirección)
  const metaParts: string[] = [];
  if (options.showWhatsapp && options.branding.whatsappPhone) {
    metaParts.push(`💬 ${options.branding.whatsappPhone}`);
  }
  if (options.showInstagram && options.branding.instagramHandle) {
    metaParts.push(`📸 ${options.branding.instagramHandle}`);
  }
  if (options.showAddress && options.branding.clubAddress) {
    metaParts.push(`📍 ${options.branding.clubAddress}`);
  }

  if (metaParts.length > 0) {
    fy = footerY + footerCardH - (isStory ? 38 : 30);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 ${isStory ? 23 : 20}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(truncateText(ctx, metaParts.join('   ·   '), contentW - 48), W / 2, fy);
  }

  ctx.textAlign = 'left';
}
