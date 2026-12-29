'use client';

import {
  Bell,
  BellOff,
  CheckCircle2,
  Download,
  Loader2,
  Send,
  Share,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type { useAdminPwa } from '@/hooks/useAdminPwa';

type AdminPwaState = ReturnType<typeof useAdminPwa>;

interface AdminPwaModalProps {
  open: boolean;
  onClose: () => void;
  clubName: string;
  pwa: AdminPwaState;
}

export default function AdminPwaModal({ open, onClose, clubName, pwa }: AdminPwaModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-card text-card-foreground border border-border shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-950 text-white flex items-center justify-between gap-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--color-primary)',
                color: 'var(--color-primary-foreground)',
              }}
            >
              <Smartphone className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-black truncate">{clubName} · App Admin</h2>
              <p className="text-[11px] text-slate-400">Instalación y alertas en este dispositivo</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {pwa.feedback && (
            <div
              className={`p-3 rounded-2xl text-xs font-bold border ${
                pwa.feedback.type === 'ok'
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : pwa.feedback.type === 'err'
                  ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                  : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30'
              }`}
            >
              {pwa.feedback.text}
            </div>
          )}

          {/* BLOQUE 1: INSTALACIÓN PWA */}
          <div className="p-4 rounded-2xl border border-border bg-muted/30 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-[var(--color-primary)]" />
                <span className="text-xs font-black uppercase tracking-wider">1. App Instalable</span>
              </div>
              {pwa.isStandalone ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" /> Instalada
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  Navegador
                </span>
              )}
            </div>

            {pwa.isStandalone ? (
              <p className="text-xs text-muted-foreground leading-relaxed">
                Ya estás usando el <strong>Panel Admin instalado como App</strong> en este dispositivo.
              </p>
            ) : pwa.canNativeInstall ? (
              <div className="space-y-2.5">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Instalá el panel de administración como app independiente en tu pantalla de inicio para abrirlo en 1 toque.
                </p>
                <button
                  type="button"
                  disabled={pwa.actionBusy}
                  onClick={() => void pwa.installApp()}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-transform"
                  style={{
                    backgroundColor: 'var(--color-primary)',
                    color: 'var(--color-primary-foreground)',
                  }}
                >
                  {pwa.actionBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  Instalar App Admin ahora
                </button>
              </div>
            ) : pwa.isIos ? (
              <div className="space-y-2 text-xs text-muted-foreground leading-relaxed">
                <p className="font-bold text-foreground">En iPhone / iPad (Safari):</p>
                <ol className="list-decimal list-inside space-y-1 text-[11px]">
                  <li>
                    Tocá el botón <strong className="inline-flex items-center gap-0.5 text-foreground"><Share className="w-3 h-3" /> Compartir</strong> abajo en Safari.
                  </li>
                  <li>
                    Elegí <strong className="text-foreground">&ldquo;Añadir a pantalla de inicio&rdquo;</strong> y tocá <strong>Añadir</strong>.
                  </li>
                  <li>
                    Abrí el ícono <strong className="text-foreground">{clubName} Admin</strong> desde tu pantalla y activá las notificaciones abajo.
                  </li>
                </ol>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground leading-relaxed">
                Desde el menú del navegador (<strong>⋮</strong> o ícono de instalación en la barra de direcciones), elegí <strong>&ldquo;Instalar aplicación&rdquo;</strong> o <strong>&ldquo;Agregar a pantalla de inicio&rdquo;</strong>.
              </p>
            )}
          </div>

          {/* BLOQUE 2: NOTIFICACIONES PUSH EN ESTE DISPOSITIVO */}
          <div className="p-4 rounded-2xl border border-border bg-muted/30 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {pwa.isSubscribed ? (
                  <Bell className="w-4 h-4 text-emerald-500" />
                ) : (
                  <BellOff className="w-4 h-4 text-muted-foreground" />
                )}
                <span className="text-xs font-black uppercase tracking-wider">2. Notificaciones Push</span>
              </div>
              {pwa.deviceCount > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-card border border-border text-muted-foreground">
                  {pwa.deviceCount} {pwa.deviceCount === 1 ? 'dispositivo' : 'dispositivos'}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-card border border-border">
              <div className="min-w-0">
                <p className="text-xs font-black">
                  {pwa.loading
                    ? 'Verificando estado...'
                    : pwa.isSubscribed
                    ? 'Alertas activas en este equipo'
                    : 'Alertas desactivadas'}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Nuevas reservas, turnos liberados y torneos al instante.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={pwa.isSubscribed}
                disabled={pwa.loading || pwa.actionBusy}
                onClick={() => {
                  if (pwa.isSubscribed) void pwa.unsubscribePush();
                  else void pwa.subscribePush();
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  pwa.isSubscribed ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                } ${pwa.loading || pwa.actionBusy ? 'opacity-50' : ''}`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    pwa.isSubscribed ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {pwa.permission === 'denied' && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl p-2.5">
                ⚠️ Las notificaciones están bloqueadas en este navegador. Habilitalas desde el ícono del candado / ajustes del sitio y tocá el interruptor nuevamente.
              </p>
            )}

            {pwa.isIos && !pwa.isStandalone && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-2.5">
                📱 En iPhone/iPad las notificaciones Push requieren abrir la app instalada desde la pantalla de inicio (Paso 1).
              </p>
            )}

            {pwa.isSubscribed && (
              <button
                type="button"
                disabled={pwa.testing}
                onClick={() => void pwa.sendTestPush()}
                className="w-full py-2.5 px-4 rounded-xl bg-card hover:bg-muted border border-border text-xs font-black flex items-center justify-center gap-2 transition-colors active:scale-95"
              >
                {pwa.testing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                )}
                Enviar notificación de prueba a este equipo
              </button>
            )}

            <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
              Cada persona del equipo que instale esta app y active el interruptor recibirá las alertas en su propio celular o PC.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
