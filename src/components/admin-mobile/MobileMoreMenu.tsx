'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  DollarSign, FileText, GraduationCap, Repeat, MapPin, Users,
  CreditCard, BarChart3, BadgeCheck, Settings, MessageSquare,
  ExternalLink, Monitor, LogOut, ClipboardList, Bell, Download, CheckCircle2, Fingerprint, X
} from 'lucide-react';
import { logoutAdmin } from '@/actions/auth';
import { useAdminPwa } from '@/hooks/useAdminPwa';
import AdminPwaModal from '@/components/admin-pwa/AdminPwaModal';
import FreeSlotsPosterModal from '@/components/marketing/FreeSlotsPosterModal';
import { InstagramIcon } from '@/components/marketing/InstagramIcon';
import AdminPasskeyManager, { type AdminPasskeyItem } from '@/components/admin/AdminPasskeyManager';

interface MobileMoreMenuProps {
  stats: {
    todayBookings: number;
    activeCourts: number;
    pendingRevenue: number;
    activeTournaments: number;
  };
  enabledFeatures: string[];
  adminPasskeys?: AdminPasskeyItem[];
}

export default function MobileMoreMenu({ stats, enabledFeatures, adminPasskeys = [] }: MobileMoreMenuProps) {
  const router = useRouter();
  const pwa = useAdminPwa();
  const [pwaModalOpen, setPwaModalOpen] = useState(false);
  const [posterModalOpen, setPosterModalOpen] = useState(false);
  const [biometricsModalOpen, setBiometricsModalOpen] = useState(false);

  const shortcuts = [
    { href: '/admin/caja', label: 'Caja Diaria', icon: DollarSign, color: 'text-emerald-500 bg-emerald-500/10', feature: 'reservations' },
    { href: '/admin/cuentas-corrientes', label: 'Ctas. Corrientes', icon: FileText, color: 'text-amber-500 bg-amber-500/10', feature: 'reservations' },
    { href: '/admin/abonos', label: 'Abonos Fijos', icon: Repeat, color: 'text-purple-500 bg-purple-500/10', feature: 'reservations' },
    { href: '/admin/clases', label: 'Clases', icon: GraduationCap, color: 'text-cyan-500 bg-cyan-500/10', feature: 'classes' },
    { href: '/admin/courts', label: 'Canchas', icon: MapPin, color: 'text-blue-500 bg-blue-500/10', feature: 'reservations' },
    { href: '/admin/usuarios', label: 'Socios', icon: Users, color: 'text-indigo-500 bg-indigo-500/10', feature: 'users' },
    { href: '/admin/expenses', label: 'Gastos', icon: CreditCard, color: 'text-rose-500 bg-rose-500/10', feature: 'expenses' },
    { href: '/admin/history', label: 'Historial', icon: ClipboardList, color: 'text-slate-500 bg-slate-500/10', feature: 'reservations' },
    { href: '/admin/rankings', label: 'Rankings', icon: BarChart3, color: 'text-emerald-500 bg-emerald-500/10', feature: 'rankings' },
    { href: '/admin/categorias-jugadores', label: 'Categorías', icon: BadgeCheck, color: 'text-sky-500 bg-sky-500/10', feature: 'player_categories' },
    { href: '/admin/comunidad', label: 'Comunidad', icon: MessageSquare, color: 'text-violet-500 bg-violet-500/10', feature: 'community' },
    { href: '/admin/settings', label: 'Personalización', icon: Settings, color: 'text-amber-500 bg-amber-500/10' },
  ].filter((item) => !item.feature || enabledFeatures.includes(item.feature));

  const goToDesktop = (href: string) => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('onlypadel_admin_view', 'desktop');
    }
    router.push(href);
  };

  const handleLogout = async () => {
    await logoutAdmin();
    router.push('/admin/login');
  };

  return (
    <div className="space-y-4">
      {/* Resumen Diario */}
      <div className="p-4 rounded-3xl bg-gradient-to-br from-slate-900 to-slate-800 text-white space-y-3 shadow-lg">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
          Resumen de Hoy
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-2xl bg-white/10">
            <p className="text-[10px] font-bold text-slate-300">Reservas hoy</p>
            <p className="text-xl font-black">{stats.todayBookings}</p>
          </div>
          <div className="p-3 rounded-2xl bg-white/10">
            <p className="text-[10px] font-bold text-slate-300">Por cobrar hoy</p>
            <p className="text-xl font-black font-mono text-amber-300">
              ${Number(stats.pendingRevenue).toLocaleString('es-AR')}
            </p>
          </div>
        </div>
      </div>

      {/* Tarjeta Publicar Turnos Libres IG / WhatsApp */}
      <button
        type="button"
        onClick={() => setPosterModalOpen(true)}
        className="w-full p-4 rounded-3xl bg-gradient-to-r from-amber-500/15 via-pink-500/15 to-purple-600/15 border border-pink-500/30 flex items-center justify-between gap-3 text-left shadow-xs active:scale-[0.99] transition-transform"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <InstagramIcon className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-black truncate">Placa Turnos Libres (IG / WSP)</p>
            <p className="text-[11px] text-muted-foreground truncate">
              Armá la foto HD con el logo y los horarios libres
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 bg-gradient-to-r from-amber-500 via-pink-500 to-purple-600 text-white">
          Crear
        </span>
      </button>

      {/* Tarjeta App Admin Instalable + Notificaciones */}
      <button
        type="button"
        onClick={() => setPwaModalOpen(true)}
        className="w-full p-4 rounded-3xl bg-card border border-border flex items-center justify-between gap-3 text-left shadow-xs active:scale-[0.99] transition-transform"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              pwa.isSubscribed
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
            }`}
          >
            {pwa.isStandalone ? <Bell className="w-5 h-5" /> : <Download className="w-5 h-5" />}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-black truncate">App Admin y Notificaciones</p>
            <p className="text-[11px] text-muted-foreground truncate">
              {pwa.isSubscribed
                ? `Alertas activas${pwa.deviceCount > 0 ? ` · ${pwa.deviceCount} equipo(s)` : ''}`
                : 'Instalá la app y activá avisos en este celular'}
            </p>
          </div>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 inline-flex items-center gap-1 ${
            pwa.isSubscribed
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)]'
          }`}
        >
          {pwa.isSubscribed ? <><CheckCircle2 className="w-3 h-3" /> Activa</> : 'Configurar'}
        </span>
      </button>

      {/* Tarjeta Face ID / Biometría Admin */}
      <button
        type="button"
        onClick={() => setBiometricsModalOpen(true)}
        className="w-full p-4 rounded-3xl bg-card border border-border flex items-center justify-between gap-3 text-left shadow-xs active:scale-[0.99] transition-transform"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              adminPasskeys.length > 0
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-orange-500/15 text-[#F37320]'
            }`}
          >
            <Fingerprint className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-black truncate">Face ID / Biometría Admin</p>
            <p className="text-[11px] text-muted-foreground truncate">
              {adminPasskeys.length > 0
                ? `${adminPasskeys.length} dispositivo(s) habilitado(s)`
                : 'Entrá al panel con huella o Face ID sin contraseña'}
            </p>
          </div>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 inline-flex items-center gap-1 ${
            adminPasskeys.length > 0
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)]'
          }`}
        >
          {adminPasskeys.length > 0 ? <><CheckCircle2 className="w-3 h-3" /> Activa</> : 'Activar'}
        </span>
      </button>

      {/* Grilla de accesos */}
      <div className="grid grid-cols-3 gap-2.5">
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.href}
              type="button"
              onClick={() => goToDesktop(item.href)}
              className="p-3.5 rounded-2xl bg-card border border-border flex flex-col items-center justify-center gap-2 text-center active:scale-95 transition-transform"
            >
              <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${item.color}`}>
                <Icon className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-black leading-tight">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Acciones de vista y sesión */}
      <div className="space-y-2 pt-2">
        <Link
          href="/"
          target="_blank"
          className="w-full py-3.5 px-4 rounded-2xl bg-card border border-border text-xs font-black flex items-center justify-between"
        >
          <span>Ver App Pública del Club</span>
          <ExternalLink className="w-4 h-4 text-muted-foreground" />
        </Link>

        <button
          type="button"
          onClick={() => goToDesktop('/admin/dashboard')}
          className="w-full py-3.5 px-4 rounded-2xl bg-card border border-border text-xs font-black flex items-center justify-between"
        >
          <span>Abrir Versión Escritorio Completa</span>
          <Monitor className="w-4 h-4 text-muted-foreground" />
        </button>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full py-3.5 px-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-black flex items-center justify-between"
        >
          <span>Cerrar Sesión Admin</span>
          <LogOut className="w-4 h-4" />
        </button>
      </div>

      <AdminPwaModal
        open={pwaModalOpen}
        onClose={() => setPwaModalOpen(false)}
        clubName="Panel Admin"
        pwa={pwa}
      />

      <FreeSlotsPosterModal
        open={posterModalOpen}
        onClose={() => setPosterModalOpen(false)}
      />

      {biometricsModalOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl">
            <button
              type="button"
              onClick={() => setBiometricsModalOpen(false)}
              aria-label="Cerrar"
              className="absolute right-4 top-4 z-10 rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <AdminPasskeyManager initialPasskeys={adminPasskeys} />
          </div>
        </div>
      )}
    </div>
  );
}
