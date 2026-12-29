'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { client } from '@passwordless-id/webauthn';
import { loginUser } from '@/actions/user-auth';
import {
  beginPasskeyAuthentication,
  finishPasskeyAuthentication,
} from '@/actions/passkey-auth';
import type { TenantBranding } from '@/lib/branding';
import BrandBackground from '@/components/BrandBackground';
import { Fingerprint, IdCard, Lock, Loader2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

export default function LoginUsuarioClient({ branding }: { branding: TenantBranding }) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [passkeysSupported, setPasskeysSupported] = useState(false);
  const [nextPath, setNextPath] = useState('/');
  const router = useRouter();

  const hasClubLogo = /^(https?:\/\/|\/|data:image\/)/i.test(branding.clubLogo || '');

  useEffect(() => {
    setPasskeysSupported(
      typeof window !== 'undefined' &&
      'PublicKeyCredential' in window &&
      !!navigator.credentials
    );
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('next') || '/';
      if (param.startsWith('/') && !param.startsWith('//')) {
        setNextPath(param);
      }
    }
  }, []);

  async function handlePasskeyLogin() {
    setPasskeyLoading(true);
    setError('');

    try {
      const start = await beginPasskeyAuthentication();
      if (!start.success) {
        setError(start.error);
        return;
      }

      const authentication = await client.authenticate({
        challenge: start.challenge,
        domain: start.rpId,
        hints: ['client-device'],
        userVerification: 'required',
        timeout: 60_000,
      });

      const result = await finishPasskeyAuthentication(
        start.challengeId,
        authentication
      );

      if (!result.success) {
        setError(result.error);
        return;
      }

      router.push(nextPath);
      router.refresh();
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'AbortError') {
        setError('Ingreso biométrico cancelado.');
      } else {
        console.error('Passkey login error:', err);
        setError('No se pudo usar el ingreso biométrico. Podés entrar con tu contraseña.');
      }
    } finally {
      setPasskeyLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError('');

    const formData = new FormData(e.currentTarget);
    const result = await loginUser(formData);

    if (result.success) {
      router.push(nextPath);
      router.refresh();
    } else {
      setError(result.error || 'Credenciales inválidas.');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen relative flex items-center justify-center bg-[var(--background,#f8fafc)] p-4 overflow-hidden">
      <BrandBackground
        imageUrl={branding.loginBgImage || branding.appBgImage}
        blurPx={branding.loginBgBlur}
        overlayPercent={branding.loginBgOverlay}
        fixed
      />

      <div className="relative z-10 w-full max-w-md bg-[var(--card,#ffffff)]/95 backdrop-blur-xl text-[var(--card-foreground,#0f172a)] rounded-3xl shadow-2xl border border-[var(--border,#e2e8f0)] p-7 sm:p-8">
        <div className="text-center mb-7">
          {hasClubLogo ? (
            <div className="w-20 h-20 rounded-2xl bg-white/95 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-700/70 shadow-md flex items-center justify-center mx-auto mb-4 p-2">
              <Image
                src={branding.clubLogo}
                alt={branding.clubName}
                width={68}
                height={68}
                unoptimized
                className="max-w-full max-h-full object-contain"
              />
            </div>
          ) : (
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 text-3xl shadow-md"
              style={{
                backgroundColor: branding.primaryColor,
                color: branding.primaryForeground,
              }}
            >
              {branding.sportEmoji}
            </div>
          )}
          <h1 className="text-2xl font-black text-foreground tracking-tight">
            {branding.loginTitle}
          </h1>
          <p className="text-sm font-medium text-muted-foreground mt-1.5">
            {branding.loginSubtitle}
          </p>
        </div>

        {error && (
          <div className="mb-5 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/40 p-3 rounded-xl text-sm font-bold text-center">
            ⚠️ {error}
          </div>
        )}

        {passkeysSupported && (
          <>
            <button
              type="button"
              onClick={handlePasskeyLogin}
              disabled={passkeyLoading || loading}
              className="w-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-black py-4 rounded-2xl transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-60 flex items-center justify-center gap-2.5"
            >
              {passkeyLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Verificando...
                </>
              ) : (
                <>
                  <Fingerprint className="w-5 h-5" />
                  Ingresar con Face ID / biometría
                </>
              )}
            </button>

            <div className="mt-3 flex items-start justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>Usá la passkey que activaste previamente en tu dispositivo.</span>
            </div>

            <div className="flex items-center gap-3 my-6">
              <div className="h-px flex-1 bg-border" />
              <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                o con contraseña
              </span>
              <div className="h-px flex-1 bg-border" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <label className="text-xs font-bold text-foreground flex items-center gap-2">
              <IdCard className="w-4 h-4 text-muted-foreground" /> DNI, Teléfono o Email
            </label>
            <input
              type="text"
              name="identifier"
              required
              autoComplete="username"
              placeholder="Tu DNI, teléfono o email"
              className="w-full p-4 bg-muted/50 border border-border text-foreground rounded-2xl font-medium focus:ring-2 focus:ring-[var(--color-primary)] outline-none transition-all"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground flex items-center gap-2">
                <Lock className="w-4 h-4 text-muted-foreground" /> Contraseña
              </label>
              <Link href="/recuperar-clave" className="text-xs text-[var(--color-primary)] font-bold hover:underline">
                ¿Olvidaste tu clave?
              </Link>
            </div>
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              className="w-full p-4 bg-muted/50 border border-border text-foreground rounded-2xl font-medium focus:ring-2 focus:ring-[var(--color-primary)] outline-none transition-all"
            />
          </div>

          <button
            type="submit"
            disabled={loading || passkeyLoading}
            className="w-full font-black py-4 rounded-2xl transition-all hover:opacity-95 active:scale-[0.98] disabled:opacity-60 flex items-center justify-center shadow-lg"
            style={{
              backgroundColor: branding.primaryColor,
              color: branding.primaryForeground,
            }}
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 mr-2 animate-spin" /> Ingresando...
              </>
            ) : (
              'Entrar a mi cuenta'
            )}
          </button>

          <div className="text-center mt-5 space-y-2">
            <p className="text-sm text-muted-foreground">
              ¿No tenés cuenta?{' '}
              <Link href="/registro" className="text-[var(--color-primary)] font-bold hover:underline">
                Registrate aquí
              </Link>
            </p>
            <p className="text-sm text-muted-foreground">
              <Link href="/" className="font-medium hover:underline">
                Volver a {branding.topbarName}
              </Link>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
