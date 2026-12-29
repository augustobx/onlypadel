'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { loginAdmin } from '@/actions/auth';
import {
  beginAdminPasskeyAuthentication,
  finishAdminPasskeyAuthentication,
} from '@/actions/admin-passkey-auth';
import { client } from '@passwordless-id/webauthn';
import type { TenantBranding } from '@/lib/branding';
import BrandBackground from '@/components/BrandBackground';
import { NanoLabsMark } from '@/components/intro/NanoLabsMark';
import { Icono } from '@/components/intro/Icono';
import { crearCielo } from '@/components/intro/escena/cielo';
import { crearEscena, type Escena, type Fase } from '@/components/intro/escena/particulas';
import '@/components/intro/base.css';
import '@/components/intro/login.css';
import { Fingerprint, Lock, User, Loader2 } from 'lucide-react';

const FASES: Fase[] = ['caos', 'isotipo', 'producto'];

export default function AdminLoginClient({ branding }: { branding: TenantBranding }) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [passkeysSupported, setPasskeysSupported] = useState(false);
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [fase, setFase] = useState<Fase>('caos');
  const [tarjetaVisible, setTarjetaVisible] = useState(false);
  const router = useRouter();

  const lienzoRef = useRef<HTMLCanvasElement>(null);
  const cieloRef = useRef<HTMLCanvasElement>(null);
  const escenaRef = useRef<Escena | null>(null);

  const isClubBlurred =
    branding.adminLoginStyle === 'club_blurred' &&
    Boolean(branding.loginBgImage || branding.appBgImage);

  const hasClubLogo = /^(https?:\/\/|\/|data:image\/)/i.test(branding.clubLogo || '');

  useEffect(() => {
    setPasskeysSupported(
      typeof window !== 'undefined' &&
        window.isSecureContext &&
        'PublicKeyCredential' in window &&
        !!navigator.credentials
    );
  }, []);

  useEffect(() => {
    if (isClubBlurred) return;
    const quieto =
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (lienzoRef.current) {
      const pedida = new URLSearchParams(window.location.search).get('escena') as Fase | null;
      const faseFija = pedida && FASES.includes(pedida) ? pedida : undefined;
      escenaRef.current = crearEscena(lienzoRef.current, {
        logoUrl: '/nanolabs/logo-nanolabs.svg',
        quieto,
        faseFija,
        onFase: setFase,
      });
    }
    const cieloInstance = cieloRef.current ? crearCielo(cieloRef.current, quieto) : null;
    const timer = setTimeout(() => setTarjetaVisible(true), quieto ? 0 : 900);

    return () => {
      clearTimeout(timer);
      escenaRef.current?.destruir();
      cieloInstance?.destruir();
    };
  }, [isClubBlurred]);

  function redirectAfterLogin() {
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    const prefersDesktop =
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem('onlypadel_admin_view') === 'desktop';
    const targetUrl = isMobileViewport && !prefersDesktop ? '/admin/m' : '/admin/dashboard';
    // Navegación completa para asegurar que el navegador cargue /admin/manifest.webmanifest
    // y el Service Worker /admin/sw.js con scope aislado /admin/.
    window.location.assign(targetUrl);
  }

  async function handlePasskeyLogin() {
    setPasskeyLoading(true);
    setError('');

    try {
      const start = await beginAdminPasskeyAuthentication();
      if (!start.success) {
        if (start.suspended) {
          router.push('/suspendido');
          return;
        }
        setError(start.error);
        return;
      }

      const authentication = await client.authenticate({
        challenge: start.challenge,
        domain: start.rpId,
        allowCredentials: start.allowCredentials,
        hints: ['client-device'],
        userVerification: 'required',
        timeout: 60_000,
      });

      const result = await finishAdminPasskeyAuthentication(
        start.challengeId,
        authentication
      );

      if (!result.success) {
        if (result.suspended) {
          router.push('/suspendido');
          return;
        }
        setError(result.error);
        return;
      }

      redirectAfterLogin();
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'AbortError') {
        setError('Ingreso biométrico cancelado o sin llave admin registrada en este dispositivo.');
      } else {
        console.error('Admin passkey login error:', err);
        setError('No se pudo usar la biometría. Podés ingresar con tu usuario y contraseña.');
      }
    } finally {
      setPasskeyLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError('');

    const formData = new FormData();
    formData.set('user', user);
    formData.set('pass', pass);

    const result = await loginAdmin(formData);

    if (result.success) {
      redirectAfterLogin();
    } else if (result.suspended) {
      router.push('/suspendido');
    } else {
      setError(result.error || 'Credenciales inválidas');
      setLoading(false);
    }
  }

  // Modo Fondo Desenfocado del Club (con firma Powered by NanoLabs)
  if (isClubBlurred) {
    return (
      <div className="min-h-screen relative flex flex-col items-center justify-center bg-slate-950 p-4 overflow-hidden">
        <BrandBackground
          imageUrl={branding.loginBgImage || branding.appBgImage}
          blurPx={branding.loginBgBlur}
          overlayPercent={branding.loginBgOverlay}
          fixed
        />

        <div className="relative z-10 w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/20 p-8">
          <div className="text-center mb-7">
            {hasClubLogo ? (
              <div className="w-20 h-20 rounded-2xl bg-white shadow-md border border-slate-100 flex items-center justify-center mx-auto mb-4 p-2">
                <Image
                  src={branding.clubLogo}
                  alt={branding.adminLoginTitle}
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
            <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {branding.adminLoginTitle}
            </h1>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mt-1.5">
              {branding.adminLoginSubtitle}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 p-3 rounded-xl text-sm font-bold text-center border border-red-200 dark:border-red-900/40">
                ⚠️ {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <User className="w-4 h-4 text-slate-400" /> Usuario o Email
              </label>
              <input
                type="text"
                name="user"
                value={user}
                onChange={(e) => setUser(e.target.value)}
                required
                autoComplete="username"
                placeholder="admin"
                className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-white rounded-2xl font-medium focus:ring-2 focus:ring-[var(--color-primary)] outline-none transition-all"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-slate-400" /> Contraseña
              </label>
              <input
                type="password"
                name="pass"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="••••••••"
                className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-white rounded-2xl font-medium focus:ring-2 focus:ring-[var(--color-primary)] outline-none transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={loading || passkeyLoading}
              className="w-full font-black py-4 rounded-2xl transition-all hover:opacity-95 active:scale-[0.98] flex items-center justify-center shadow-lg disabled:opacity-60"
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
                'Ingresar al Panel'
              )}
            </button>

            {passkeysSupported && (
              <button
                type="button"
                onClick={handlePasskeyLogin}
                disabled={passkeyLoading || loading}
                className="w-full py-3.5 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 font-bold text-sm transition-all hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {passkeyLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Verificando biometría...
                  </>
                ) : (
                  <>
                    <Fingerprint className="w-4 h-4" /> Ingresar con Face ID / biometría
                  </>
                )}
              </button>
            )}
          </form>
        </div>

        <div className="relative z-10 mt-6 inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-white/20 bg-black/40 backdrop-blur-md text-xs text-white/85">
          <NanoLabsMark size={18} />
          <span>
            Powered by <strong className="text-white font-semibold">NanoLabs</strong>
          </span>
        </div>
      </div>
    );
  }

  // Modo Estándar Oficial NanoLabs (Canvas 2D + Partículas + Identidad del Club)
  return (
    <div className="bhi bh2 bh3">
      <div className="bh2-fondo" aria-hidden="true" />
      <canvas ref={cieloRef} className="bh2-lienzo" aria-hidden="true" />
      <canvas ref={lienzoRef} className="bh2-lienzo" aria-hidden="true" />
      <div className="bh2-vineta" aria-hidden="true" />

      <header className="bh2-arriba">
        <span className="bh2-marca__area">{branding.clubName} · Panel de Gestión</span>
      </header>

      {fase === 'producto' && (
        <div className="bh3-nombre">
          <h2 className="bh3-nombre__titulo">{branding.adminLoginTitle}</h2>
          <p className="bh3-nombre__bajada">{branding.adminLoginSubtitle}</p>
        </div>
      )}

      <div className="bh2-relato" aria-live="polite">
        <p className="bh2-nanolabs">
          <NanoLabsMark size={22} />
          <span>
            Powered by <strong>NanoLabs</strong>
          </span>
        </p>
      </div>

      <main className={`bh2-tarjeta${tarjetaVisible ? ' bh2-tarjeta--visible' : ''}`}>
        <div className="bh2-tarjeta__cuerpo">
          <div className="bh2-tarjeta__cabeza">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              {hasClubLogo ? (
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '12px',
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '4px',
                    flexShrink: 0,
                  }}
                >
                  <Image
                    src={branding.clubLogo}
                    alt={branding.adminLoginTitle}
                    width={36}
                    height={36}
                    unoptimized
                    style={{ objectFit: 'contain', width: '100%', height: '100%' }}
                  />
                </div>
              ) : (
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #FF8A2B, #E25700)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '20px',
                    boxShadow: '0 4px 12px rgba(243, 115, 32, 0.35)',
                    flexShrink: 0,
                  }}
                >
                  {branding.sportEmoji}
                </div>
              )}
              <div>
                <h1 style={{ fontSize: '20px', fontWeight: 700, color: '#1E293B', lineHeight: '1.15' }}>
                  {branding.adminLoginTitle}
                </h1>
                <p style={{ fontSize: '12px', color: '#64748B', fontWeight: 600 }}>
                  Administración del Club
                </p>
              </div>
            </div>
          </div>

          <p className="bh2-tarjeta__bajada">{branding.adminLoginSubtitle}</p>

          {error && (
            <div className="bhi-alerta bhi-alerta--danger" role="alert">
              <Icono nombre="error" tamano={20} />
              <div>
                <strong>Error de acceso</strong>
                <span>{error}</span>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="bhi-campo">
              <label className="bhi-etiqueta" htmlFor="admin-login-user">
                Usuario o correo
              </label>
              <div className="bhi-input-contenedor">
                <span className="bhi-input-icono">
                  <Icono nombre="persona" tamano={18} />
                </span>
                <input
                  id="admin-login-user"
                  name="user"
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="admin"
                  value={user}
                  onChange={(e) => setUser(e.target.value)}
                  className="bhi-input"
                />
              </div>
            </div>

            <div className="bhi-campo">
              <label className="bhi-etiqueta" htmlFor="admin-login-pass">
                Contraseña
              </label>
              <div className="bhi-input-contenedor">
                <span className="bhi-input-icono">
                  <Icono nombre="candado" tamano={18} />
                </span>
                <input
                  id="admin-login-pass"
                  name="pass"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  className="bhi-input"
                />
              </div>
            </div>

            <button
              type="submit"
              className="bhi-boton bhi-boton--primario"
              disabled={loading || passkeyLoading}
            >
              {loading ? (
                <span className="bhi-girando" aria-hidden="true" />
              ) : (
                <Icono nombre="ingresar" tamano={20} />
              )}
              {loading ? 'Ingresando…' : 'Ingresar al Panel'}
            </button>

            {passkeysSupported && (
              <button
                type="button"
                onClick={handlePasskeyLogin}
                disabled={passkeyLoading || loading}
                className="bhi-boton bhi-boton--secundario"
                style={{ width: '100%', height: '44px', marginTop: '10px' }}
              >
                {passkeyLoading ? (
                  <span className="bhi-girando" aria-hidden="true" />
                ) : (
                  <Fingerprint className="w-[18px] h-[18px] shrink-0" />
                )}
                {passkeyLoading ? 'Verificando biometría…' : 'Ingresar con Face ID / biometría'}
              </button>
            )}

            <p className="bh2-seguro">
              <Icono nombre="candado" tamano={15} />
              Acceso restringido a administradores de {branding.clubName}
            </p>
          </form>
        </div>

        <div className="bh2-tarjeta__pie">
          <span>¿Problemas para ingresar? Contactá a soporte técnico de NanoLabs.</span>
        </div>
      </main>

      <p className="bh2-pie">NanoLabs · Sports Cloud · Multi-Tenant Platform</p>
    </div>
  );
}
