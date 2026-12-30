'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { changeAutoPassword, getAutoPasswordPromptState } from '@/actions/user-auth';
import { CheckCircle2, KeyRound, Loader2, Lock, ShieldAlert, X } from 'lucide-react';

const DISMISSED_KEY = 'onlypadel_auto_password_prompt_dismissed';

export default function AutoPasswordChangePrompt({ clubName = 'el club' }: { clubName?: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function checkState() {
      if (typeof window === 'undefined') return;
      if (
        pathname.startsWith('/admin') ||
        pathname.startsWith('/superadmin') ||
        pathname.startsWith('/platform') ||
        pathname.startsWith('/login')
      ) {
        return;
      }

      if (window.sessionStorage.getItem(DISMISSED_KEY) === '1') {
        return;
      }

      const res = await getAutoPasswordPromptState();
      if (cancelled) return;

      if (res.shouldPrompt) {
        window.setTimeout(() => {
          if (!cancelled) setOpen(true);
        }, 900);
      }
    }

    void checkState();

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  function dismiss() {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(DISMISSED_KEY, '1');
    }
    setOpen(false);
    setShowForm(false);
    setError('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');

    const res = await changeAutoPassword(newPassword, confirmPassword);
    setBusy(false);

    if (res.success) {
      setSuccess(true);
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(DISMISSED_KEY);
      }
      window.setTimeout(() => {
        setOpen(false);
        setShowForm(false);
        setSuccess(false);
        setNewPassword('');
        setConfirmPassword('');
      }, 1500);
    } else {
      setError(res.error || 'No se pudo cambiar la contraseña.');
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auto-password-prompt-title"
    >
      <div className="relative w-full max-w-sm overflow-hidden rounded-[2rem] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl">
        <button
          type="button"
          onClick={dismiss}
          disabled={busy}
          aria-label="Cerrar"
          className="absolute right-4 top-4 z-10 rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="p-6 pt-7">
          {success ? (
            <div className="text-center py-4 space-y-3">
              <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto" />
              <h2 className="text-xl font-black text-slate-900 dark:text-white">
                ¡Contraseña actualizada!
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tu cuenta en {clubName} ya está protegida con tu nueva clave personal.
              </p>
            </div>
          ) : (
            <>
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-950/40">
                <ShieldAlert className="h-9 w-9 text-amber-500" />
              </div>

              <div className="text-center">
                <p className="mb-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-amber-600 dark:text-amber-400">
                  Seguridad de tu cuenta
                </p>
                <h2
                  id="auto-password-prompt-title"
                  className="text-xl font-black tracking-tight text-slate-900 dark:text-white"
                >
                  Tu clave fue creada de manera automática
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                  ¿Deseás cambiarla por una más segura?
                </p>
              </div>

              {error && (
                <div className="mt-4 rounded-xl border border-red-100 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 px-3 py-2.5 text-center text-xs font-semibold text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              {showForm ? (
                <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-slate-400" /> Nueva contraseña
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                      autoFocus
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-slate-400" /> Repetí la nueva contraseña
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirmá tu nueva clave"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 px-4 py-3.5 text-sm font-black text-white transition-all active:scale-[0.98] disabled:opacity-60"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Guardando...
                      </>
                    ) : (
                      'Guardar nueva contraseña'
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={dismiss}
                    disabled={busy}
                    className="w-full rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    Más tarde
                  </button>
                </form>
              ) : (
                <div className="mt-5 space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 px-4 py-3.5 text-sm font-black text-white transition-all active:scale-[0.98]"
                  >
                    <KeyRound className="h-4 w-4" />
                    Sí, cambiar contraseña
                  </button>
                  <button
                    type="button"
                    onClick={dismiss}
                    className="w-full rounded-2xl px-4 py-3 text-sm font-bold text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    Ahora no
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
