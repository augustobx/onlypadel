'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Bell, BellOff, Download, Loader2, Send, Smartphone } from 'lucide-react';
import { useAdminPwa } from '@/hooks/useAdminPwa';

export default function PushConfig() {
  const pwa = useAdminPwa();

  return (
    <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-sm bg-card text-card-foreground">
      <CardHeader className="bg-slate-50/70 dark:bg-slate-900/60 rounded-t-3xl border-b border-slate-200/60 dark:border-slate-800/60">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-white font-black text-lg">
            {pwa.isSubscribed ? (
              <Bell className="w-5 h-5 text-[var(--color-primary)]" />
            ) : (
              <BellOff className="w-5 h-5 text-slate-400" />
            )}
            App Admin y Notificaciones Push
          </CardTitle>
          {pwa.deviceCount > 0 && (
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
              {pwa.deviceCount} {pwa.deviceCount === 1 ? 'dispositivo activo' : 'dispositivos activos'}
            </span>
          )}
        </div>
        <CardDescription className="text-slate-500 dark:text-slate-400 text-xs">
          Cada persona del equipo que instale el Panel Admin puede activar alertas instantáneas en su celular o PC.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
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

        {/* Instalación PWA */}
        <div className="flex items-center justify-between gap-3 p-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/60 dark:bg-slate-800/60">
          <div className="flex items-center gap-3 min-w-0">
            <Smartphone className="w-5 h-5 text-[var(--color-primary)] shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-xs text-slate-800 dark:text-slate-200">
                {pwa.isStandalone ? 'App Admin instalada en este equipo' : 'Instalar Panel Admin como App (PWA)'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {pwa.isStandalone
                  ? 'Abriendo en modo aplicación independiente.'
                  : pwa.isIos
                  ? 'En Safari tocá Compartir → "Añadir a pantalla de inicio".'
                  : 'Instalala en tu celular o PC con acceso directo al panel.'}
              </p>
            </div>
          </div>
          {!pwa.isStandalone && pwa.canNativeInstall && (
            <button
              type="button"
              disabled={pwa.actionBusy}
              onClick={() => void pwa.installApp()}
              className="px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 shadow-xs"
              style={{
                backgroundColor: 'var(--color-primary)',
                color: 'var(--color-primary-foreground)',
              }}
            >
              <Download className="w-3.5 h-3.5" />
              Instalar
            </button>
          )}
        </div>

        {/* Switch de notificaciones */}
        <div className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/60 dark:bg-slate-800/60">
          <div>
            <p className="font-bold text-xs text-slate-800 dark:text-slate-200">Notificaciones en este dispositivo</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {pwa.loading
                ? 'Verificando...'
                : pwa.isSubscribed
                ? 'Recibiendo alertas de reservas, turnos liberados y torneos.'
                : 'Alertas pausadas en este equipo.'}
            </p>
          </div>

          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={pwa.isSubscribed}
              disabled={pwa.loading || pwa.actionBusy}
              onChange={(e) => {
                if (e.target.checked) void pwa.subscribePush();
                else void pwa.unsubscribePush();
              }}
            />
            <div
              className={`w-11 h-6 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all ${
                pwa.isSubscribed ? 'bg-[var(--color-primary)]' : 'bg-slate-300 dark:bg-slate-700'
              } ${pwa.loading || pwa.actionBusy ? 'opacity-50' : ''}`}
            />
          </label>
        </div>

        {pwa.isSubscribed && (
          <button
            type="button"
            disabled={pwa.testing}
            onClick={() => void pwa.sendTestPush()}
            className="w-full py-2.5 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-black flex items-center justify-center gap-2 transition-colors"
          >
            {pwa.testing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4 text-[var(--color-primary)]" />
            )}
            Enviar notificación de prueba a este dispositivo
          </button>
        )}

        <div className="bg-sky-500/10 dark:bg-sky-500/15 text-sky-900 dark:text-sky-200 text-xs p-4 rounded-2xl leading-relaxed border border-sky-500/25">
          <p className="font-bold mb-1.5 flex items-center gap-1.5 text-sky-800 dark:text-sky-300">
            💡 Multi-dispositivo para todo el equipo:
          </p>
          <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300 text-[11px]">
            <li>Cada encargado o socio puede iniciar sesión en el Panel Admin desde su celular o PC e instalar la app.</li>
            <li>Al activar el interruptor en su equipo, su dispositivo queda registrado de forma independiente.</li>
            <li>En iPhone/iPad (Safari), primero agregá el Panel Admin a la pantalla de inicio y luego activá las notificaciones desde el ícono instalado.</li>
          </ol>
        </div>
      </CardContent>
    </Card>
  );
}
