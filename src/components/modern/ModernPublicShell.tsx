'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  CalendarDays,
  Ticket,
  Trophy,
  BarChart3,
  GraduationCap,
  Users2,
  User,
  LayoutGrid,
  BadgeCheck,
  FileText,
  X,
  MessageCircle,
  LogIn,
  ChevronRight,
  HelpCircle,
} from 'lucide-react';
import BrandBackground from '@/components/BrandBackground';
import CategoryRequiredModal from '@/components/CategoryRequiredModal';
import type { TenantBranding } from '@/lib/branding';

export interface ModernShellFeatures {
  tournamentsEnabled?: boolean;
  rankingsEnabled?: boolean;
  classesEnabled?: boolean;
  usersModuleEnabled?: boolean;
  playerCategoriesEnabled?: boolean;
  communityEnabled?: boolean;
  currentAccountEnabled?: boolean;
  whatsappReservations?: boolean;
  contactPhone?: string | null;
  apiPhone?: string | null;
}

export interface ModernShellUser {
  id?: string;
  name?: string | null;
  lastName?: string | null;
  category?: string | null;
  avatarUrl?: string | null;
}

interface ModernPublicShellProps {
  children: React.ReactNode;
  branding: TenantBranding;
  features: ModernShellFeatures;
  session?: ModernShellUser | null;
  unreadMessages?: number;
  maxWidthClass?: string;
}

export default function ModernPublicShell({
  children,
  branding,
  features,
  session,
  unreadMessages = 0,
  maxWidthClass = 'max-w-lg',
}: ModernPublicShellProps) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  const hasLogo = /^(https?:\/\/|\/|data:image\/)/i.test(branding.clubLogo || '');
  const initials = session?.name
    ? `${session.name[0]}${session.lastName?.[0] || ''}`.toUpperCase()
    : '';

  const phoneDigits = (features.apiPhone || features.contactPhone || '').replace(/\D/g, '');

  const triggerHaptic = () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(8);
      } catch {}
    }
  };

  // Construcción inteligente de 4–5 tabs en la Floating Glass Bottom Dock
  type DockTab = {
    id: string;
    label: string;
    href?: string;
    icon: any;
    exact?: boolean;
    badge?: number;
    onClick?: () => void;
  };

  const primaryTabs: DockTab[] = [
    { id: 'play', label: 'Jugar', href: '/', icon: CalendarDays, exact: true },
    { id: 'turns', label: 'Turnos', href: '/mis-turnos', icon: Ticket },
  ];

  if (features.tournamentsEnabled) {
    primaryTabs.push({ id: 'tournaments', label: 'Torneos', href: '/torneos', icon: Trophy });
  } else if (features.rankingsEnabled !== false) {
    primaryTabs.push({ id: 'ranking', label: 'Ranking', href: '/ranking', icon: BarChart3 });
  }

  if (features.communityEnabled) {
    primaryTabs.push({
      id: 'community',
      label: 'Comunidad',
      href: '/comunidad',
      icon: Users2,
      badge: unreadMessages,
    });
  } else if (features.classesEnabled) {
    primaryTabs.push({ id: 'classes', label: 'Clases', href: '/clases', icon: GraduationCap });
  } else if (features.rankingsEnabled !== false && primaryTabs.every((t) => t.id !== 'ranking')) {
    primaryTabs.push({ id: 'ranking', label: 'Ranking', href: '/ranking', icon: BarChart3 });
  }

  primaryTabs.push({
    id: 'more',
    label: 'Más',
    icon: LayoutGrid,
    onClick: () => {
      triggerHaptic();
      setMoreOpen(true);
    },
  });

  // Accesos del Drawer "Más" (Bento)
  const drawerItems = [
    features.usersModuleEnabled
      ? {
          href: session ? '/perfil' : '/login-usuario',
          label: session ? 'Mi Perfil' : 'Iniciar Sesión',
          desc: session ? 'Player Card y datos' : 'Entrá a tu cuenta',
          icon: session ? User : LogIn,
          accent: 'text-blue-500 bg-blue-500/12',
        }
      : null,
    features.tournamentsEnabled
      ? {
          href: '/torneos',
          label: 'Torneos',
          desc: 'Fixture, zonas y llaves',
          icon: Trophy,
          accent: 'text-amber-500 bg-amber-500/12',
        }
      : null,
    features.rankingsEnabled !== false
      ? {
          href: '/ranking',
          label: 'Ranking',
          desc: 'Podio y posiciones',
          icon: BarChart3,
          accent: 'text-emerald-500 bg-emerald-500/12',
        }
      : null,
    features.playerCategoriesEnabled !== false
      ? {
          href: '/categorias-jugadores',
          label: 'Categorías',
          desc: 'Padrón oficial de nivel',
          icon: BadgeCheck,
          accent: 'text-sky-500 bg-sky-500/12',
        }
      : null,
    features.classesEnabled
      ? {
          href: '/clases',
          label: 'Clases',
          desc: 'Escuela y horarios',
          icon: GraduationCap,
          accent: 'text-cyan-500 bg-cyan-500/12',
        }
      : null,
    features.communityEnabled
      ? {
          href: '/comunidad',
          label: 'Comunidad',
          desc: 'Falta 1, muro y chat',
          icon: Users2,
          accent: 'text-violet-500 bg-violet-500/12',
        }
      : null,
    features.usersModuleEnabled && features.currentAccountEnabled !== false && session
      ? {
          href: '/cuenta-corriente',
          label: 'Cuenta Cte.',
          desc: 'Saldo y movimientos',
          icon: FileText,
          accent: 'text-orange-500 bg-orange-500/12',
        }
      : null,
  ].filter(Boolean) as {
    href: string;
    label: string;
    desc: string;
    icon: any;
    accent: string;
  }[];

  return (
    <div className="min-h-dvh relative flex flex-col bg-[var(--background,#f8fafc)] text-[var(--foreground,#0f172a)] selection:bg-[var(--color-primary)]/20">
      <CategoryRequiredModal />

      {/* Fondo global desenfocado del club */}
      <BrandBackground
        imageUrl={branding.appBgImage}
        blurPx={branding.appBgBlur}
        overlayPercent={branding.appBgOverlay}
        fixed
      />

      {/* Contenedor Principal */}
      <div className={`relative z-10 w-full ${maxWidthClass} mx-auto flex-1 flex flex-col`}>
        {/* TOP HEADER MINIMALISTA */}
        <header className="sticky top-0 z-30 px-4 pt-3 pb-2.5">
          <div className="pro-glass-card rounded-2xl px-3.5 h-14 flex items-center justify-between gap-3 shadow-sm">
            <Link href="/" className="flex items-center gap-2.5 min-w-0 group">
              {hasLogo ? (
                <div className="w-9 h-9 rounded-xl bg-white/95 dark:bg-slate-900/90 border border-border/60 p-1 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <Image
                    src={branding.clubLogo}
                    alt={branding.topbarName}
                    width={32}
                    height={32}
                    unoptimized
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
              ) : (
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0 shadow-sm group-hover:scale-105 transition-transform"
                  style={{
                    backgroundColor: branding.primaryColor,
                    color: branding.primaryForeground,
                  }}
                >
                  {branding.sportEmoji}
                </div>
              )}
              <div className="min-w-0 leading-tight">
                <span className="font-display font-extrabold text-[15px] tracking-tight block truncate">
                  {branding.topbarName}
                </span>
                <span className="text-[10px] font-bold text-muted-foreground flex items-center gap-1 truncate">
                  <span
                    className="w-1.5 h-1.5 rounded-full inline-block shrink-0"
                    style={{ backgroundColor: branding.primaryColor }}
                  />
                  Reservas en vivo
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href="/manual-onlypadel.html"
                target="_blank"
                rel="noopener noreferrer"
                title="Manual de usuario y guía OnlyPadel"
                aria-label="Manual de usuario OnlyPadel"
                className="w-8 h-8 rounded-full bg-muted/70 hover:bg-muted border border-border/70 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all active:scale-95 shrink-0"
              >
                <HelpCircle className="w-4 h-4" />
              </a>
              {features.usersModuleEnabled && (
                session ? (
                  <Link
                    href="/perfil"
                    className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-muted/70 hover:bg-muted border border-border/70 transition-all active:scale-95"
                  >
                    <span
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-black shadow-xs overflow-hidden"
                      style={{
                        backgroundColor: branding.primaryColor,
                        color: branding.primaryForeground,
                      }}
                    >
                      {session.avatarUrl ? (
                        <Image src={session.avatarUrl} alt={session.name || 'Jugador'} width={28} height={28} unoptimized className="w-full h-full object-cover" />
                      ) : (
                        initials || <User className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <div className="text-left leading-none hidden xs:block sm:block">
                      <span className="text-[11px] font-black block max-w-[78px] truncate">
                        {session.name || 'Perfil'}
                      </span>
                      {session.category && (
                        <span className="text-[9px] font-extrabold text-[var(--color-primary)] uppercase">
                          Cat. {session.category}
                        </span>
                      )}
                    </div>
                  </Link>
                ) : (
                  <Link
                    href="/login-usuario"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black shadow-xs active:scale-95 transition-transform"
                    style={{
                      backgroundColor: branding.primaryColor,
                      color: branding.primaryForeground,
                    }}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Ingresar</span>
                  </Link>
                )
              )}
            </div>
          </div>
        </header>

        {/* CONTENIDO */}
        <main className="flex-1 px-4 pb-28 pt-1">
          {children}
        </main>
      </div>

      {/* FLOATING LIQUID GLASS BOTTOM DOCK */}
      <nav
        aria-label="Navegación principal"
        className="fixed bottom-0 inset-x-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1 pointer-events-none flex justify-center"
      >
        <div
          className="pro-dock w-full max-w-md pointer-events-auto rounded-[1.75rem] px-2 py-1.5 grid gap-1"
          style={{ gridTemplateColumns: `repeat(${primaryTabs.length}, minmax(0, 1fr))` }}
        >
          {primaryTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.href
              ? tab.exact
                ? pathname === tab.href
                : pathname === tab.href || pathname?.startsWith(`${tab.href}/`)
              : moreOpen;

            if (tab.onClick) {
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={tab.onClick}
                  className={`relative flex flex-col items-center justify-center py-2 rounded-2xl transition-all duration-200 active:scale-90 ${
                    isActive
                      ? 'text-[var(--color-primary)] bg-[var(--color-primary)]/12'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
                  <span className="text-[10px] font-extrabold mt-0.5 leading-none">{tab.label}</span>
                </button>
              );
            }

            return (
              <Link
                key={tab.id}
                href={tab.href!}
                onClick={triggerHaptic}
                className={`relative flex flex-col items-center justify-center py-2 rounded-2xl transition-all duration-200 active:scale-90 ${
                  isActive
                    ? 'text-[var(--color-primary)] bg-[var(--color-primary)]/12'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
                  {tab.badge && tab.badge > 0 ? (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center shadow-sm">
                      {tab.badge > 99 ? '99+' : tab.badge}
                    </span>
                  ) : null}
                </div>
                <span className="text-[10px] font-extrabold mt-0.5 leading-none truncate max-w-full px-1">
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* DRAWER "MÁS" BENTO */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end justify-center animate-in fade-in duration-150"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-card text-card-foreground rounded-t-[2rem] border-t border-border p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4 animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-black">{branding.clubName}</h2>
                <p className="text-xs text-muted-foreground">Explorá todas las secciones del club</p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="p-2 rounded-xl bg-muted hover:opacity-80"
                aria-label="Cerrar menú"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {drawerItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    className="p-3.5 rounded-2xl bg-muted/45 hover:bg-muted/80 border border-border/80 flex items-center gap-3 transition-all active:scale-[0.98]"
                  >
                    <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.accent}`}>
                      <Icon className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-black truncate">{item.label}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{item.desc}</p>
                    </div>
                  </Link>
                );
              })}
            </div>

            {features.whatsappReservations && phoneDigits && (
              <a
                href={`https://wa.me/${phoneDigits}?text=Hola,%20tengo%20una%20consulta%20para%20el%20club.`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full p-3.5 rounded-2xl bg-[#25D366]/15 border border-[#25D366]/35 text-[#15803d] dark:text-[#4ade80] font-black text-xs flex items-center justify-between active:scale-[0.99]"
              >
                <span className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4" /> Hablar por WhatsApp con el Club
                </span>
                <ChevronRight className="w-4 h-4" />
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
