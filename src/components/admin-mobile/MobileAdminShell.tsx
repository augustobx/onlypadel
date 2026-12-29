'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  CalendarCheck,
  CalendarDays,
  Coffee,
  Trophy,
  LayoutGrid,
  Monitor,
  LogOut,
} from 'lucide-react';
import { logoutAdmin } from '@/actions/auth';

interface MobileAdminShellProps {
  children: React.ReactNode;
  clubName: string;
  clubLogo: string;
  sportEmoji: string;
  enabledFeatures: string[];
}

export default function MobileAdminShell({
  children,
  clubName,
  clubLogo,
  sportEmoji,
  enabledFeatures,
}: MobileAdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const hasLogo = /^(https?:\/\/|\/|data:image\/)/i.test(clubLogo || '');
  const hasTournaments = enabledFeatures.includes('tournaments');

  const navItems = [
    { href: '/admin/m', label: 'Turnos', icon: CalendarCheck, exact: true },
    { href: '/admin/m/calendario', label: 'Calendario', icon: CalendarDays, exact: false },
    { href: '/admin/m/cantina', label: 'Cantina', icon: Coffee, exact: false },
    ...(hasTournaments
      ? [{ href: '/admin/m/torneos', label: 'Torneos', icon: Trophy, exact: false }]
      : []),
    { href: '/admin/m/mas', label: 'Más', icon: LayoutGrid, exact: false },
  ];

  const handleSwitchDesktop = () => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('onlypadel_admin_view', 'desktop');
    }
    router.push('/admin/dashboard');
  };

  const handleLogout = async () => {
    await logoutAdmin();
    router.push('/login');
  };

  return (
    <div className="min-h-dvh bg-[var(--background,#f8fafc)] text-[var(--foreground,#0f172a)] flex flex-col">
      {/* Contenedor optimizado para celular (en PC se muestra centrado tipo app) */}
      <div className="w-full max-w-lg mx-auto min-h-dvh flex flex-col bg-[var(--background,#f8fafc)] md:border-x md:border-[var(--border,#e2e8f0)] md:shadow-2xl relative">
        {/* TOP HEADER COMPACTO */}
        <header className="sticky top-0 z-40 h-14 px-3.5 bg-slate-950/95 backdrop-blur-md text-white border-b border-slate-800/80 flex items-center justify-between gap-2 shrink-0">
          <Link href="/admin/m" className="flex items-center gap-2.5 min-w-0">
            {hasLogo ? (
              <Image
                src={clubLogo}
                alt={clubName}
                width={32}
                height={32}
                unoptimized
                className="w-8 h-8 rounded-xl object-contain bg-white/10 p-1 shrink-0"
              />
            ) : (
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center text-base shrink-0 font-black"
                style={{
                  backgroundColor: 'var(--color-primary)',
                  color: 'var(--color-primary-foreground)',
                }}
              >
                {sportEmoji}
              </span>
            )}
            <div className="min-w-0 leading-tight">
              <p className="text-sm font-black truncate">{clubName}</p>
              <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                Admin Móvil
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSwitchDesktop}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 transition-colors"
              title="Cambiar a versión escritorio"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>PC</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-rose-950 text-slate-300 hover:text-rose-400 transition-colors"
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* CONTENIDO PRINCIPAL */}
        <main className="flex-1 pb-24 px-3.5 pt-3.5">
          {children}
        </main>

        {/* BOTTOM NAVIGATION BAR FIJA */}
        <nav
          aria-label="Navegación Admin Móvil"
          className="fixed bottom-0 inset-x-0 z-40 flex justify-center pointer-events-none"
        >
          <div className="w-full max-w-lg pointer-events-auto bg-slate-950/95 backdrop-blur-xl border-t border-slate-800/90 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.28)]">
            <div
              className="grid gap-1"
              style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
            >
              {navItems.map((item) => {
                const isActive = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname?.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex flex-col items-center justify-center py-1.5 rounded-2xl transition-all active:scale-95 ${
                      isActive
                        ? 'text-[var(--color-primary)] bg-white/10'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
                    <span className="text-[10px] font-bold mt-0.5 leading-none truncate max-w-full px-1">
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </nav>
      </div>
    </div>
  );
}
