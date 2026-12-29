'use client';

import { skipRegistration } from "@/actions/user-auth";
import type { TenantBranding } from "@/lib/branding";
import BrandBackground from "@/components/BrandBackground";
import { ArrowRight, CalendarDays, CheckCircle2, Clock3, HelpCircle, ShieldCheck, Trophy } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

type UserWelcomeSplashProps = {
  registrationRequired?: boolean;
  branding?: TenantBranding;
};

export default function UserWelcomeSplash({
  registrationRequired = false,
  branding,
}: UserWelcomeSplashProps) {
  const [skipping, setSkipping] = useState(false);

  const clubName = branding?.clubName || 'Nuestro Club';
  const welcomeTitle = branding?.welcomeTitle || `Comunidad ${clubName}`;
  const welcomeSubtitle =
    branding?.welcomeSubtitle ||
    'Creá tu cuenta para reservar más fácil, guardar tu historial y participar del club.';
  const sportEmoji = branding?.sportEmoji || '🎾';
  const clubLogo = branding?.clubLogo || '';
  const hasClubLogo = /^(https?:\/\/|\/|data:image\/)/i.test(clubLogo);
  const bgImage = branding?.loginBgImage || branding?.appBgImage || '';

  const handleSkip = async () => {
    if (registrationRequired) return;
    setSkipping(true);
    await skipRegistration();
  };

  return (
    <div className="min-h-screen relative bg-background flex flex-col md:items-center md:justify-center md:py-8 overflow-hidden">
      <BrandBackground
        imageUrl={bgImage}
        blurPx={branding?.loginBgBlur ?? 12}
        overlayPercent={branding?.loginBgOverlay ?? 55}
        fixed
      />

      <div className="relative z-10 w-full max-w-md bg-card/95 backdrop-blur-xl text-card-foreground min-h-screen md:min-h-0 md:rounded-[2.5rem] md:shadow-2xl md:border md:border-border overflow-hidden flex flex-col items-center justify-center px-7 py-10 text-center">
        <a
          href="/manual-onlypadel.html"
          target="_blank"
          rel="noopener noreferrer"
          title="Manual de usuario y guía OnlyPadel"
          aria-label="Manual de usuario OnlyPadel"
          className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-muted/80 hover:bg-muted border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-all active:scale-95"
        >
          <HelpCircle className="w-4 h-4" />
        </a>
        <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[var(--color-primary)]/15 to-transparent pointer-events-none" />

        {hasClubLogo ? (
          <div className="relative w-24 h-24 bg-white/95 dark:bg-slate-900/90 border border-border rounded-3xl flex items-center justify-center mb-5 shadow-md p-2.5">
            <Image
              src={clubLogo}
              alt={clubName}
              width={80}
              height={80}
              unoptimized
              className="max-w-full max-h-full object-contain"
            />
          </div>
        ) : (
          <div
            className="relative w-20 h-20 rounded-3xl flex items-center justify-center mb-5 shadow-md text-4xl"
            style={{
              backgroundColor: branding?.primaryColor || 'var(--color-primary)',
              color: branding?.primaryForeground || 'var(--color-primary-foreground)',
            }}
          >
            {sportEmoji}
          </div>
        )}

        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-primary)]/25 bg-[var(--color-primary)]/10 px-3 py-1 text-[11px] font-black uppercase tracking-wide text-[var(--color-primary)] mb-3">
            <Clock3 className="w-3.5 h-3.5" />
            {clubName}
          </span>

          <h1 className="text-3xl font-black text-foreground mb-2 tracking-tight">
            {welcomeTitle}
          </h1>
          <p className="text-muted-foreground font-medium leading-relaxed text-sm">
            {welcomeSubtitle}
          </p>
        </div>

        <div className="relative mt-7 w-full rounded-2xl border border-border bg-muted/45 p-4 text-left space-y-3">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-500/10 p-2 rounded-xl">
              <CalendarDays className="w-5 h-5 text-emerald-500" />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">Historial de turnos</p>
              <p className="text-[11px] text-muted-foreground">Tus reservas siempre a mano.</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-amber-500/10 p-2 rounded-xl">
              <Trophy className="w-5 h-5 text-amber-500" />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">Torneos y actividad</p>
              <p className="text-[11px] text-muted-foreground">Conservá tu recorrido como jugador.</p>
            </div>
          </div>
        </div>

        <div className="relative mt-5 w-full flex items-start gap-2.5 rounded-2xl bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/20 px-4 py-3 text-left">
          <CheckCircle2 className="w-5 h-5 text-[var(--color-primary)] shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed text-muted-foreground">
            <strong className="text-foreground">Te lleva menos de un minuto.</strong>{" "}
            Solo necesitamos tus datos básicos para crear tu cuenta.
          </p>
        </div>

        {registrationRequired && (
          <div className="relative mt-3 w-full flex items-center justify-center gap-2 text-[11px] font-semibold text-muted-foreground">
            <ShieldCheck className="w-4 h-4 text-[var(--color-primary)]" />
            {clubName} requiere una cuenta para realizar reservas.
          </div>
        )}

        <div className="relative w-full space-y-3 mt-7">
          <Link
            href="/registro"
            className="w-full font-black py-4 rounded-2xl transition-all hover:opacity-95 active:scale-[0.98] flex items-center justify-center gap-2 shadow-lg"
            style={{
              backgroundColor: branding?.primaryColor || 'var(--color-primary)',
              color: branding?.primaryForeground || 'var(--color-primary-foreground)',
            }}
          >
            Registrarme ahora <ArrowRight className="w-5 h-5" />
          </Link>

          {!registrationRequired && (
            <button
              type="button"
              onClick={handleSkip}
              disabled={skipping}
              className="w-full bg-muted text-foreground font-bold py-4 rounded-2xl transition-all hover:opacity-80 active:scale-[0.98] disabled:opacity-60"
            >
              {skipping ? 'Cargando...' : 'Saltar y sacar turno'}
            </button>
          )}
        </div>

        <div className="relative mt-7">
          <Link href="/login-usuario" className="text-sm text-[var(--color-primary)] font-black hover:underline">
            Ya tengo una cuenta. Iniciar sesión
          </Link>
        </div>
      </div>
    </div>
  );
}
