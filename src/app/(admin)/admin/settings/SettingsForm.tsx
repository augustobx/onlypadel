'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import PushConfig from "@/components/PushConfig";
import ImageUploadField from "@/components/admin/ImageUploadField";
import BrandBackground from "@/components/BrandBackground";
import { updateSystemSettings, sendTestEmailAction } from "@/actions/settings";
import { THEME_PRESET_COLORS } from "@/lib/color";
import type { AdminLoginStyle, SplashLogoSize, SplashMode, TenantBranding } from "@/lib/branding";
import {
  Building2, Palette, Zap, CreditCard, Smartphone, MessageSquare,
  Sparkles, CheckCircle2, Check, Flame, Moon, Sun, Snowflake,
  Megaphone, Mail, Lock, RotateCcw, Image as ImageIcon
} from 'lucide-react';
import type { SystemSetting } from '@prisma/client';
import ClubAnnouncementBoard from '@/components/ClubAnnouncementBoard';

export type ExtendedSettings = SystemSetting & Partial<TenantBranding> & {
  announcementActive?: boolean;
  announcementBadge?: string;
  announcementTitle?: string;
  announcementText?: string;
  announcementLink?: string;
  announcementLinkText?: string;
  announcementVariant?: string;
  announcementDuration?: number;
  announcementAutoClose?: boolean;
  currentAccountEnabled?: boolean;
  classesEnabled?: boolean;
  communityEnabled?: boolean;
  communityFeedEnabled?: boolean;
  communityMatchesEnabled?: boolean;
  communityChatEnabled?: boolean;
  requireLoginToBook?: boolean;
  smtpHost?: string;
  smtpPort?: string;
  smtpUser?: string;
  smtpFrom?: string;
  resendApiKey?: string;
};

const THEMES = [
  {
    id: 'cyber-padel',
    name: 'Cyber Padel',
    subtitle: 'Emerald Neon / Dark Onyx',
    icon: Sparkles,
    bgClass: 'bg-[#06090e] border-emerald-500/50 text-white',
    dotColor: 'bg-emerald-400',
  },
  {
    id: 'sunset-clay',
    name: 'Sunset Clay',
    subtitle: 'Roland Padel / Terracota Cálido',
    icon: Flame,
    bgClass: 'bg-[#140e0c] border-orange-500/50 text-white',
    dotColor: 'bg-orange-500',
  },
  {
    id: 'ocean-frost',
    name: 'Ocean Frost',
    subtitle: 'Nordic Midnight / Cyan Glacial',
    icon: Snowflake,
    bgClass: 'bg-[#050d18] border-cyan-500/50 text-white',
    dotColor: 'bg-cyan-400',
  },
  {
    id: 'dark',
    name: 'Oscuro Slate',
    subtitle: 'Modo oscuro clásico y sobrio',
    icon: Moon,
    bgClass: 'bg-slate-900 border-slate-700 text-white',
    dotColor: 'bg-slate-400',
  },
  {
    id: 'light',
    name: 'Claro Minimal',
    subtitle: 'Fondo blanco limpio y nítido',
    icon: Sun,
    bgClass: 'bg-white border-slate-300 text-slate-900',
    dotColor: 'bg-emerald-500',
  },
];

export default function SettingsForm({ settings }: { settings: ExtendedSettings }) {
  const [initialSettings] = useState(settings);
  const [activeTab, setActiveTab] = useState('identity');
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Identidad & Nombres
  const [clubNamePreview, setClubNamePreview] = useState(initialSettings.clubName || 'Mi Club');
  const [sportEmojiPreview, setSportEmojiPreview] = useState(
    initialSettings.sportEmoji && initialSettings.sportEmoji !== '?' ? initialSettings.sportEmoji : '🎾'
  );
  const [heroTitlePreview, setHeroTitlePreview] = useState(initialSettings.heroTitle || 'Reservá tu Cancha');
  const [heroSubtitlePreview, setHeroSubtitlePreview] = useState(
    initialSettings.heroSubtitle || 'Elegí día, horario y preparate para jugar.'
  );

  // Temas, Colores y Fondo Global
  const [appStyle, setAppStyle] = useState<'classic' | 'modern'>(
    initialSettings.appStyle === 'modern' ? 'modern' : 'classic'
  );
  const [selectedTheme, setSelectedTheme] = useState(initialSettings.theme || 'light');
  const [primaryColorVal, setPrimaryColorVal] = useState(initialSettings.primaryColor || '#10b981');
  const [secondaryColorVal, setSecondaryColorVal] = useState(initialSettings.secondaryColor || '#0ea5e9');
  const [appBgImage, setAppBgImage] = useState(initialSettings.appBgImage || '');
  const [appBgBlur, setAppBgBlur] = useState<number>(initialSettings.appBgBlur ?? 10);
  const [appBgOverlay, setAppBgOverlay] = useState<number>(initialSettings.appBgOverlay ?? 55);

  // Logos & Splash
  const [clubLogo, setClubLogo] = useState(initialSettings.clubLogo || '');
  const [clubLogoDark, setClubLogoDark] = useState(initialSettings.clubLogoDark || '');
  const [pwaIconUrl, setPwaIconUrl] = useState(initialSettings.pwaIconUrl || '');
  const [selectedSplashMode, setSelectedSplashMode] = useState<SplashMode>(
    initialSettings.splashMode || 'logo'
  );
  const [splashNamePreview, setSplashNamePreview] = useState(initialSettings.splashName || initialSettings.clubName || '');
  const [splashSubtitlePreview, setSplashSubtitlePreview] = useState(initialSettings.splashSubtitle || '');
  const [splashBgImage, setSplashBgImage] = useState(initialSettings.splashBgImage || '');
  const [splashBgBlur, setSplashBgBlur] = useState<number>(initialSettings.splashBgBlur ?? 12);
  const [splashBgOverlay, setSplashBgOverlay] = useState<number>(initialSettings.splashBgOverlay ?? 60);
  const [splashLogoSize, setSplashLogoSize] = useState<SplashLogoSize>(initialSettings.splashLogoSize || 'md');
  const [splashFullImage, setSplashFullImage] = useState(initialSettings.splashFullImage || '');

  // Login & Bienvenida
  const [loginBgImage, setLoginBgImage] = useState(initialSettings.loginBgImage || '');
  const [loginBgBlur, setLoginBgBlur] = useState<number>(initialSettings.loginBgBlur ?? 12);
  const [loginBgOverlay, setLoginBgOverlay] = useState<number>(initialSettings.loginBgOverlay ?? 55);
  const [loginTitlePreview, setLoginTitlePreview] = useState(initialSettings.loginTitle || initialSettings.clubName || '');
  const [loginSubtitlePreview, setLoginSubtitlePreview] = useState(
    initialSettings.loginSubtitle || `Ingresá a tu cuenta de jugador`
  );
  const [adminLoginStyle, setAdminLoginStyle] = useState<AdminLoginStyle>(
    initialSettings.adminLoginStyle || 'nanolabs'
  );

  // Tablón de Anuncios
  const [announcementActive, setAnnouncementActive] = useState<boolean>(
    initialSettings.announcementActive ?? initialSettings.bubbleActive ?? false
  );
  const [announcementBadge, setAnnouncementBadge] = useState<string>(
    initialSettings.announcementBadge || 'COMUNICADO'
  );
  const [announcementTitle, setAnnouncementTitle] = useState<string>(
    initialSettings.announcementTitle || ''
  );
  const [announcementText, setAnnouncementText] = useState<string>(
    initialSettings.announcementText || initialSettings.bubbleText || ''
  );
  const [announcementLink, setAnnouncementLink] = useState<string>(
    initialSettings.announcementLink || ''
  );
  const [announcementLinkText, setAnnouncementLinkText] = useState<string>(
    initialSettings.announcementLinkText || 'Ver más'
  );
  const [announcementVariant, setAnnouncementVariant] = useState<string>(
    initialSettings.announcementVariant || 'theme'
  );
  const [announcementDuration, setAnnouncementDuration] = useState<number>(
    initialSettings.announcementDuration || 5
  );
  const [announcementAutoClose, setAnnouncementAutoClose] = useState<boolean>(
    initialSettings.announcementAutoClose ?? true
  );

  // Comunidad
  const [communityEnabled, setCommunityEnabled] = useState<boolean>(initialSettings.communityEnabled ?? false);
  const [communityFeedEnabled, setCommunityFeedEnabled] = useState<boolean>(initialSettings.communityFeedEnabled ?? false);
  const [communityMatchesEnabled, setCommunityMatchesEnabled] = useState<boolean>(initialSettings.communityMatchesEnabled ?? false);
  const [communityChatEnabled, setCommunityChatEnabled] = useState<boolean>(initialSettings.communityChatEnabled ?? false);

  // Email test
  const [testEmailTarget, setTestEmailTarget] = useState('');
  const [testEmailSending, setTestEmailSending] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState<{ success: boolean; message: string } | null>(null);

  const handleSelectTheme = (themeId: string) => {
    setSelectedTheme(themeId);
    const preset = THEME_PRESET_COLORS[themeId];
    if (preset) {
      setPrimaryColorVal(preset.primary);
      setSecondaryColorVal(preset.secondary);
    }
  };

  const handleResetThemeColors = () => {
    const preset = THEME_PRESET_COLORS[selectedTheme] || THEME_PRESET_COLORS.light;
    setPrimaryColorVal(preset.primary);
    setSecondaryColorVal(preset.secondary);
  };

  const handleSendTestEmail = async () => {
    if (!testEmailTarget) return;
    setTestEmailSending(true);
    setTestEmailResult(null);
    try {
      const res = await sendTestEmailAction(testEmailTarget);
      if (res.success) {
        setTestEmailResult({ success: true, message: '¡Correo de prueba enviado con éxito! Revisá tu casilla.' });
      } else {
        setTestEmailResult({ success: false, message: res.error || 'Error al enviar el correo.' });
      }
    } catch {
      setTestEmailResult({ success: false, message: 'Error de conexión con el servidor de correo.' });
    } finally {
      setTestEmailSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSaving(true);
    setSaved(false);
    const formData = new FormData(e.currentTarget);

    try {
      const res = await updateSystemSettings(formData);
      if (res?.success !== false) {
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
      } else {
        alert(res?.error || 'Error al guardar cambios.');
      }
    } catch (error) {
      console.error('Error saving settings:', error);
      alert('Ocurrió un error al guardar los cambios.');
    } finally {
      setIsSaving(false);
    }
  };

  const tabs = [
    { id: 'identity', label: 'Identidad & Nombres', icon: <Building2 className="w-4 h-4" /> },
    { id: 'appearance', label: 'Tema, Colores & Fondo', icon: <Palette className="w-4 h-4" /> },
    { id: 'splash', label: 'Logos & Splash Screen', icon: <Smartphone className="w-4 h-4" /> },
    { id: 'login', label: 'Login & Bienvenida', icon: <Lock className="w-4 h-4" /> },
    { id: 'announcement', label: 'Tablón de Anuncios', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'email', label: 'Correo & SMTP', icon: <Mail className="w-4 h-4" /> },
    { id: 'modules', label: 'Módulos & Permisos', icon: <Zap className="w-4 h-4" /> },
    { id: 'payments', label: 'Pagos & Señas', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'whatsapp', label: 'WhatsApp & Mensajes', icon: <MessageSquare className="w-4 h-4" /> },
  ];

  const hasValidClubLogo = /^(https?:\/\/|\/|data:image\/)/i.test(clubLogo.trim());
  const effectiveSplashBg = splashBgImage || appBgImage;
  const effectiveLoginBg = loginBgImage || appBgImage;
  const splashLogoDimensions = splashLogoSize === 'sm' ? 'w-14 h-14' : splashLogoSize === 'lg' ? 'w-24 h-24' : 'w-20 h-20';

  return (
    <form onSubmit={handleSubmit} className="flex flex-col lg:flex-row gap-6">
      {/* Nav Tabs Lateral */}
      <div className="w-full lg:w-64 shrink-0 space-y-2">
        <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1 shadow-sm">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs md:text-sm font-bold rounded-xl transition-all ${
                  isActive
                    ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] shadow-md shadow-[var(--color-primary)]/20'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.icon}
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Vista Previa Marca */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm hidden lg:block space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Marca Activa
          </p>
          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            {hasValidClubLogo ? (
              <Image src={clubLogo} alt="Logo" width={36} height={36} unoptimized className="w-9 h-9 object-contain rounded-lg bg-white p-0.5" />
            ) : (
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center text-lg font-black text-white shrink-0"
                style={{ backgroundColor: primaryColorVal }}
              >
                {sportEmojiPreview}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-black text-slate-800 dark:text-white truncate">{clubNamePreview}</p>
              <p className="text-[10px] text-slate-400 font-semibold truncate capitalize">{selectedTheme}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 flex-1 rounded-full" style={{ backgroundColor: primaryColorVal }} />
            <span className="h-3 flex-1 rounded-full" style={{ backgroundColor: secondaryColorVal }} />
          </div>
        </div>
      </div>

      {/* Área de Contenido */}
      <div className="flex-1 space-y-6">
        {/* 1. IDENTIDAD & NOMBRES */}
        <div className={activeTab === 'identity' ? 'block space-y-6' : 'hidden'}>
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-black flex items-center gap-2 text-slate-900 dark:text-white">
                <Building2 className="w-5 h-5 text-[var(--color-primary)]" /> Identidad & Nombres del Club
              </CardTitle>
              <CardDescription>
                Configurá cada nombre visible de tu app, pestaña del navegador, PWA, portada y comunicaciones.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="clubName" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Nombre Completo del Club *
                  </Label>
                  <Input
                    id="clubName"
                    name="clubName"
                    defaultValue={initialSettings.clubName}
                    onChange={(e) => setClubNamePreview(e.target.value)}
                    required
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="topbarName" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Nombre en Barra Superior (Navbar / Admin)
                  </Label>
                  <Input
                    id="topbarName"
                    name="topbarName"
                    defaultValue={initialSettings.topbarName || ''}
                    placeholder="Ej: PSP Pádel"
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="pwaShortName" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Nombre Corto en Celular (Ícono App Instalada)
                  </Label>
                  <Input
                    id="pwaShortName"
                    name="pwaShortName"
                    defaultValue={initialSettings.pwaShortName || ''}
                    placeholder="Ej: PSP Padel"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="clubTagline" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Slogan / Subtítulo del Club
                  </Label>
                  <Input
                    id="clubTagline"
                    name="clubTagline"
                    defaultValue={initialSettings.clubTagline || ''}
                    placeholder="Ej: Tu club de pádel en la ciudad"
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5">
                  <Label htmlFor="heroTitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Título de Portada Pública (Hero)
                  </Label>
                  <Input
                    id="heroTitle"
                    name="heroTitle"
                    value={heroTitlePreview}
                    onChange={(e) => setHeroTitlePreview(e.target.value)}
                    placeholder="Ej: Reservá tu Cancha"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="heroSubtitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Subtítulo de Portada Pública
                  </Label>
                  <Input
                    id="heroSubtitle"
                    name="heroSubtitle"
                    value={heroSubtitlePreview}
                    onChange={(e) => setHeroSubtitlePreview(e.target.value)}
                    placeholder="Ej: Elegí día, horario y preparate para jugar."
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5">
                  <Label htmlFor="seoTitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Título de Pestaña / Navegador (SEO)
                  </Label>
                  <Input
                    id="seoTitle"
                    name="seoTitle"
                    defaultValue={initialSettings.seoTitle || ''}
                    placeholder="Ej: PSP Padel | Reservas Online"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="seoDescription" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Descripción SEO / Compartir Link
                  </Label>
                  <Input
                    id="seoDescription"
                    name="seoDescription"
                    defaultValue={initialSettings.seoDescription || ''}
                    placeholder="Reservá tu cancha online, torneos y rankings"
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5">
                  <Label htmlFor="emailSenderName" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Nombre Visible en Correos
                  </Label>
                  <Input
                    id="emailSenderName"
                    name="emailSenderName"
                    defaultValue={initialSettings.emailSenderName || ''}
                    placeholder="Ej: PSP Pádel Club"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="whatsappFooter" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Firma de Mensajes WhatsApp
                  </Label>
                  <Input
                    id="whatsappFooter"
                    name="whatsappFooter"
                    defaultValue={initialSettings.whatsappFooter || ''}
                    placeholder="Ej: PSP Pádel 🎾"
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5">
                  <Label htmlFor="sportEmoji" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Emoji de Respaldo
                  </Label>
                  <Input
                    id="sportEmoji"
                    name="sportEmoji"
                    defaultValue={sportEmojiPreview}
                    onChange={(e) => setSportEmojiPreview(e.target.value)}
                    className="rounded-xl text-center text-lg"
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="contactPhone" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Teléfono Público de Contacto
                  </Label>
                  <Input
                    id="contactPhone"
                    name="contactPhone"
                    defaultValue={initialSettings.contactPhone}
                    placeholder="Ej: 5491122334455"
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5">
                  <Label htmlFor="instagramHandle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Instagram del Club (para placas de turnos)
                  </Label>
                  <Input
                    id="instagramHandle"
                    name="instagramHandle"
                    defaultValue={initialSettings.instagramHandle || ''}
                    placeholder="Ej: @psppadel"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="clubAddress" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Dirección del Club (para placas y pie de info)
                  </Label>
                  <Input
                    id="clubAddress"
                    name="clubAddress"
                    defaultValue={initialSettings.clubAddress || ''}
                    placeholder="Ej: Av. San Martín 1234, Ciudad"
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="courtPhone" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Nº Celular para Alertas de Cancha
                  </Label>
                  <Input
                    id="courtPhone"
                    name="courtPhone"
                    defaultValue={initialSettings.courtPhone || ''}
                    placeholder="Ej: 549..."
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="apiPhone" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Nº WhatsApp para Enlace Directo
                  </Label>
                  <Input
                    id="apiPhone"
                    name="apiPhone"
                    defaultValue={initialSettings.apiPhone || ''}
                    placeholder="Ej: 549..."
                    className="rounded-xl"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 2. TEMAS, COLORES & FONDO DE APP */}
        <div className={activeTab === 'appearance' ? 'block space-y-6' : 'hidden'}>
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-black flex items-center gap-2 text-slate-900 dark:text-white">
                <Palette className="w-5 h-5 text-[var(--color-primary)]" /> Tema Visual, Colores & Fondo Global
              </CardTitle>
              <CardDescription>
                Elegí la base visual, ajustá los colores corporativos de tu club y sumá una imagen de fondo con desenfoque.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <input type="hidden" name="theme" value={selectedTheme} />
              <input type="hidden" name="appStyle" value={appStyle} />

              {/* Selector de Experiencia / Tema de la App de Clientes */}
              <div className="space-y-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[var(--color-primary)]" /> Experiencia Visual de la App de Clientes
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Elegí entre el diseño clásico original o la nueva interfaz moderna Pro Sport 2026 (cambiás cuando quieras).
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    onClick={() => setAppStyle('classic')}
                    className={`p-4 rounded-2xl border-2 text-left transition-all flex flex-col justify-between gap-2 ${
                      appStyle === 'classic'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-sm text-slate-900 dark:text-white">Clásico Original</span>
                      {appStyle === 'classic' && (
                        <span className="w-5 h-5 rounded-full bg-[var(--color-primary)] text-[var(--color-primary-foreground)] flex items-center justify-center">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Mantiene exactamente el diseño original con barra superior, flujo de 3 pasos por cancha y vistas clásicas.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAppStyle('modern')}
                    className={`p-4 rounded-2xl border-2 text-left transition-all flex flex-col justify-between gap-2 relative overflow-hidden ${
                      appStyle === 'modern'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 shadow-md ring-1 ring-[var(--color-primary)]/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-sm text-slate-900 dark:text-white">Pro Sport 2026</span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-[var(--color-primary)] text-[var(--color-primary-foreground)]">
                          Nuevo
                        </span>
                      </div>
                      {appStyle === 'modern' && (
                        <span className="w-5 h-5 rounded-full bg-[var(--color-primary)] text-[var(--color-primary-foreground)] flex items-center justify-center">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Estilo app nativa (tipo Playtomic): barra inferior flotante glass, Home Bento, reserva rápida todas las canchas, Player Card, Podios y Tickets.
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {THEMES.map((th) => {
                  const isCurrent = selectedTheme === th.id;
                  return (
                    <div
                      key={th.id}
                      onClick={() => handleSelectTheme(th.id)}
                      className={`relative p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between h-28 ${th.bgClass} ${
                        isCurrent
                          ? 'ring-2 ring-[var(--color-primary)] shadow-lg scale-[1.01]'
                          : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <th.icon className="w-4 h-4" />
                          <p className="font-black text-sm">{th.name}</p>
                        </div>
                        {isCurrent ? (
                          <span className="w-5 h-5 rounded-full bg-[var(--color-primary)] text-[var(--color-primary-foreground)] flex items-center justify-center">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </span>
                        ) : (
                          <span className={`w-3 h-3 rounded-full ${th.dotColor}`} />
                        )}
                      </div>
                      <p className="text-[11px] opacity-75 font-medium leading-tight">{th.subtitle}</p>
                    </div>
                  );
                })}
              </div>

              {/* Colores personalizados aplicables a TODOS los temas */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                      Colores de Marca del Club
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Se aplican sobre cualquier tema elegido (botones, acentos, badges y enlaces).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetThemeColors}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700"
                  >
                    <RotateCcw className="w-3 h-3" /> Colores del tema
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="primaryColor" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Color Primario
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="primaryColor"
                        name="primaryColor"
                        type="color"
                        value={primaryColorVal}
                        onChange={(e) => setPrimaryColorVal(e.target.value)}
                        className="w-12 p-1 h-10 rounded-xl cursor-pointer"
                      />
                      <Input
                        value={primaryColorVal}
                        onChange={(e) => setPrimaryColorVal(e.target.value)}
                        className="h-10 text-xs font-mono rounded-xl"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="secondaryColor" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Color Secundario
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="secondaryColor"
                        name="secondaryColor"
                        type="color"
                        value={secondaryColorVal}
                        onChange={(e) => setSecondaryColorVal(e.target.value)}
                        className="w-12 p-1 h-10 rounded-xl cursor-pointer"
                      />
                      <Input
                        value={secondaryColorVal}
                        onChange={(e) => setSecondaryColorVal(e.target.value)}
                        className="h-10 text-xs font-mono rounded-xl"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Fondo Global de la App con Desenfoque */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[var(--color-primary)]" />
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    Imagen de Fondo Global de la App (con Desenfoque)
                  </h3>
                </div>

                <ImageUploadField
                  id="appBgImage"
                  name="appBgImage"
                  label="Foto de fondo (canchas, club o textura)"
                  description="Se muestra como fondo desenfocado detrás de la app pública y en el encabezado de reservas. También puede heredarse en Splash y Login."
                  value={appBgImage}
                  onChange={setAppBgImage}
                  previewHeightClass="h-32"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold">
                      <Label htmlFor="appBgBlur">Desenfoque (Blur)</Label>
                      <span className="text-[var(--color-primary)] font-mono">{appBgBlur}px</span>
                    </div>
                    <input
                      id="appBgBlur"
                      name="appBgBlur"
                      type="range"
                      min={0}
                      max={24}
                      value={appBgBlur}
                      onChange={(e) => setAppBgBlur(Number(e.target.value))}
                      className="w-full accent-[var(--color-primary)]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold">
                      <Label htmlFor="appBgOverlay">Oscurecimiento (Contraste)</Label>
                      <span className="text-[var(--color-primary)] font-mono">{appBgOverlay}%</span>
                    </div>
                    <input
                      id="appBgOverlay"
                      name="appBgOverlay"
                      type="range"
                      min={0}
                      max={85}
                      value={appBgOverlay}
                      onChange={(e) => setAppBgOverlay(Number(e.target.value))}
                      className="w-full accent-[var(--color-primary)]"
                    />
                  </div>
                </div>

                {/* Vista previa en vivo del fondo + hero */}
                <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 min-h-[140px] flex flex-col items-center justify-center p-6 text-center bg-slate-900">
                  <BrandBackground imageUrl={appBgImage} blurPx={appBgBlur} overlayPercent={appBgOverlay} />
                  <span className="relative z-10 text-[10px] font-black uppercase tracking-widest text-white/70 mb-1">
                    Vista Previa Portada / Fondo
                  </span>
                  <h4 className="relative z-10 text-xl font-black text-white drop-shadow">
                    {heroTitlePreview} {sportEmojiPreview}
                  </h4>
                  <p className="relative z-10 text-xs text-white/80 mt-1">{heroSubtitlePreview}</p>
                </div>
              </div>

              {/* Layout Público */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <Label htmlFor="appLayout" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Estructura Visual de Reservas
                </Label>
                <select
                  id="appLayout"
                  name="appLayout"
                  defaultValue={initialSettings.appLayout || 'classic'}
                  className="flex h-10 w-full items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  <option value="classic">Clásico (Parrilla moderna de canchas y turnos)</option>
                  <option value="chat">Asistente Virtual (Flujo conversacional)</option>
                </select>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 3. LOGOS & SPLASH SCREEN */}
        <div className={activeTab === 'splash' ? 'block space-y-6' : 'hidden'}>
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-black flex items-center gap-2 text-slate-900 dark:text-white">
                <Smartphone className="w-5 h-5 text-[var(--color-primary)]" /> Logos, Ícono PWA & Pantalla Splash
              </CardTitle>
              <CardDescription>
                Subí los logos oficiales de tu club y diseñá la pantalla de bienvenida al abrir la app.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <ImageUploadField
                  id="clubLogo"
                  name="clubLogo"
                  label="Logo Principal del Club"
                  description="Navbar pública, sidebar admin, splash, login y TV. Recomendado PNG/WEBP con fondo transparente."
                  value={clubLogo}
                  onChange={setClubLogo}
                  previewHeightClass="h-24"
                  previewContain
                />
                <ImageUploadField
                  id="pwaIconUrl"
                  name="pwaIconUrl"
                  label="Ícono PWA / Favicon (Opcional)"
                  description="Se usa al instalar la app en el celular y en la pestaña del navegador. Si queda vacío, usa el Logo Principal."
                  value={pwaIconUrl}
                  onChange={setPwaIconUrl}
                  previewHeightClass="h-24"
                  previewContain
                />
              </div>

              <ImageUploadField
                id="clubLogoDark"
                name="clubLogoDark"
                label="Logo Alternativo para Fondos Oscuros (Opcional)"
                description="Ideal si tu logo principal tiene letras oscuras y querés una versión blanca para el Splash o temas oscuros."
                value={clubLogoDark}
                onChange={setClubLogoDark}
                previewHeightClass="h-20"
                previewContain
              />

              {/* Modo de Splash */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Estilo de Pantalla Splash
                </Label>
                <input type="hidden" name="splashMode" value={selectedSplashMode} />
                <input type="hidden" name="splashLogoSize" value={splashLogoSize} />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      id: 'logo' as SplashMode,
                      title: 'Logo sobre Fondo Tema',
                      desc: 'Minimalista con tu logo animado y color de marca.',
                    },
                    {
                      id: 'blurred_bg' as SplashMode,
                      title: 'Fondo Desenfocado + Logo',
                      desc: 'Foto del club con blur + velo oscuro + tu logo y nombre encima.',
                    },
                    {
                      id: 'full_image' as SplashMode,
                      title: 'Portada Completa',
                      desc: 'Flyer o foto a pantalla completa con título inferior.',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedSplashMode(opt.id)}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between ${
                        selectedSplashMode === opt.id
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-bold text-xs text-slate-900 dark:text-white">{opt.title}</span>
                        {selectedSplashMode === opt.id && (
                          <CheckCircle2 className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Config específica de imagen + blur en Splash */}
              {selectedSplashMode === 'blurred_bg' && (
                <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-4">
                  <ImageUploadField
                    id="splashBgImage"
                    name="splashBgImage"
                    label="Imagen de Fondo del Splash"
                    description="Si queda vacía, heredará automáticamente la Imagen de Fondo Global."
                    value={splashBgImage}
                    onChange={setSplashBgImage}
                    previewHeightClass="h-28"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-bold">
                        <Label htmlFor="splashBgBlur">Desenfoque Splash</Label>
                        <span className="text-[var(--color-primary)] font-mono">{splashBgBlur}px</span>
                      </div>
                      <input
                        id="splashBgBlur"
                        name="splashBgBlur"
                        type="range"
                        min={0}
                        max={24}
                        value={splashBgBlur}
                        onChange={(e) => setSplashBgBlur(Number(e.target.value))}
                        className="w-full accent-[var(--color-primary)]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-bold">
                        <Label htmlFor="splashBgOverlay">Oscurecimiento Splash</Label>
                        <span className="text-[var(--color-primary)] font-mono">{splashBgOverlay}%</span>
                      </div>
                      <input
                        id="splashBgOverlay"
                        name="splashBgOverlay"
                        type="range"
                        min={0}
                        max={85}
                        value={splashBgOverlay}
                        onChange={(e) => setSplashBgOverlay(Number(e.target.value))}
                        className="w-full accent-[var(--color-primary)]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {selectedSplashMode === 'full_image' && (
                <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-4">
                  <ImageUploadField
                    id="splashFullImage"
                    name="splashFullImage"
                    label="Imagen Completa de Splash (Full Cover)"
                    value={splashFullImage}
                    onChange={setSplashFullImage}
                    previewHeightClass="h-36"
                  />
                </div>
              )}

              {/* Campos ocultos para conservar valores cuando no está visible la sección */}
              {selectedSplashMode !== 'blurred_bg' && (
                <>
                  <input type="hidden" name="splashBgImage" value={splashBgImage} />
                  <input type="hidden" name="splashBgBlur" value={splashBgBlur} />
                  <input type="hidden" name="splashBgOverlay" value={splashBgOverlay} />
                </>
              )}
              {selectedSplashMode !== 'full_image' && (
                <input type="hidden" name="splashFullImage" value={splashFullImage} />
              )}

              {/* Tamaño del Logo en Splash */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Tamaño del Logo en Splash
                </Label>
                <div className="flex gap-2">
                  {([
                    { id: 'sm', label: 'Chico' },
                    { id: 'md', label: 'Mediano' },
                    { id: 'lg', label: 'Grande' },
                  ] as const).map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => setSplashLogoSize(sz.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        splashLogoSize === sz.id
                          ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)]'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Simulador Visual del Splash */}
              <div className="p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white flex flex-col items-center justify-center min-h-[210px] relative overflow-hidden">
                <span className="absolute top-3 left-4 z-20 text-[10px] font-black uppercase tracking-widest text-white/70 bg-black/30 px-2.5 py-0.5 rounded-full backdrop-blur">
                  Vista Previa Splash
                </span>

                {selectedSplashMode === 'full_image' && splashFullImage ? (
                  <>
                    <Image src={splashFullImage} alt="Splash Preview" fill unoptimized className="object-cover opacity-85" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/50" />
                    <div className="relative z-10 text-center mt-16">
                      <p className="text-lg font-black text-white drop-shadow">{splashNamePreview || clubNamePreview}</p>
                      <p className="text-xs font-bold mt-0.5" style={{ color: primaryColorVal }}>
                        {splashSubtitlePreview || clubNamePreview}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    {selectedSplashMode === 'blurred_bg' && effectiveSplashBg && (
                      <BrandBackground
                        imageUrl={effectiveSplashBg}
                        blurPx={splashBgBlur}
                        overlayPercent={splashBgOverlay}
                      />
                    )}
                    <div className="relative z-10 flex flex-col items-center justify-center text-center">
                      {hasValidClubLogo || clubLogoDark ? (
                        <Image
                          src={clubLogoDark || clubLogo}
                          alt="Logo"
                          width={96}
                          height={96}
                          unoptimized
                          className={`${splashLogoDimensions} object-contain mb-3 rounded-2xl bg-white/10 p-2 backdrop-blur-md border border-white/15`}
                        />
                      ) : (
                        <div
                          className={`${splashLogoDimensions} rounded-2xl flex items-center justify-center text-3xl mb-3 font-black text-white shadow-lg`}
                          style={{ backgroundColor: primaryColorVal }}
                        >
                          {sportEmojiPreview}
                        </div>
                      )}
                      <p className="text-lg font-black text-white drop-shadow">{splashNamePreview || clubNamePreview}</p>
                      <p className="text-[11px] font-bold tracking-wider uppercase mt-0.5" style={{ color: primaryColorVal }}>
                        {splashSubtitlePreview || clubNamePreview}
                      </p>
                    </div>
                  </>
                )}
              </div>

              {/* Textos y duración */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5">
                  <Label htmlFor="splashName" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Título en Splash
                  </Label>
                  <Input
                    id="splashName"
                    name="splashName"
                    value={splashNamePreview}
                    onChange={(e) => setSplashNamePreview(e.target.value)}
                    placeholder={clubNamePreview}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="splashSubtitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Subtítulo en Splash
                  </Label>
                  <Input
                    id="splashSubtitle"
                    name="splashSubtitle"
                    value={splashSubtitlePreview}
                    onChange={(e) => setSplashSubtitlePreview(e.target.value)}
                    placeholder="Ej: ¡Bienvenidos al club!"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="splashDuration" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Duración Splash (ms)
                  </Label>
                  <Input
                    id="splashDuration"
                    name="splashDuration"
                    type="number"
                    min={0}
                    max={8000}
                    defaultValue={initialSettings.splashDuration ?? 1800}
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/70 dark:bg-slate-800/60">
                <div>
                  <Label htmlFor="pwaEnabled" className="text-sm font-bold text-slate-900 dark:text-white">
                    Habilitar Splash e Instalación PWA (App Celular)
                  </Label>
                  <p className="text-xs text-slate-500">Muestra el splash al abrir la app y permite instalarla en la pantalla de inicio.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" id="pwaEnabled" name="pwaEnabled" defaultChecked={initialSettings.pwaEnabled} className="sr-only peer" />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:transition-all peer-checked:bg-[var(--color-primary)]"></div>
                </label>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 4. LOGIN & BIENVENIDA */}
        <div className={activeTab === 'login' ? 'block space-y-6' : 'hidden'}>
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-black flex items-center gap-2 text-slate-900 dark:text-white">
                <Lock className="w-5 h-5 text-[var(--color-primary)]" /> Personalización de Login, Registro & Bienvenida
              </CardTitle>
              <CardDescription>
                Configurá la imagen de fondo con desenfoque, títulos y textos del ingreso de jugadores y administradores.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <ImageUploadField
                id="loginBgImage"
                name="loginBgImage"
                label="Imagen de Fondo para Login / Registro / Bienvenida"
                description="Si queda vacía, heredará automáticamente la Imagen de Fondo Global."
                value={loginBgImage}
                onChange={setLoginBgImage}
                previewHeightClass="h-32"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <Label htmlFor="loginBgBlur">Desenfoque en Login</Label>
                    <span className="text-[var(--color-primary)] font-mono">{loginBgBlur}px</span>
                  </div>
                  <input
                    id="loginBgBlur"
                    name="loginBgBlur"
                    type="range"
                    min={0}
                    max={24}
                    value={loginBgBlur}
                    onChange={(e) => setLoginBgBlur(Number(e.target.value))}
                    className="w-full accent-[var(--color-primary)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <Label htmlFor="loginBgOverlay">Oscurecimiento en Login</Label>
                    <span className="text-[var(--color-primary)] font-mono">{loginBgOverlay}%</span>
                  </div>
                  <input
                    id="loginBgOverlay"
                    name="loginBgOverlay"
                    type="range"
                    min={0}
                    max={85}
                    value={loginBgOverlay}
                    onChange={(e) => setLoginBgOverlay(Number(e.target.value))}
                    className="w-full accent-[var(--color-primary)]"
                  />
                </div>
              </div>

              {/* Simulador en vivo del Login de Jugadores */}
              <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 p-6 bg-slate-950 flex items-center justify-center min-h-[240px]">
                <BrandBackground imageUrl={effectiveLoginBg} blurPx={loginBgBlur} overlayPercent={loginBgOverlay} />
                <div className="relative z-10 w-full max-w-xs bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl p-5 shadow-2xl border border-white/20 text-center space-y-2">
                  {hasValidClubLogo ? (
                    <Image src={clubLogo} alt="Logo" width={48} height={48} unoptimized className="w-12 h-12 object-contain mx-auto rounded-xl bg-slate-100 p-1" />
                  ) : (
                    <div
                      className="w-12 h-12 rounded-xl mx-auto flex items-center justify-center text-2xl text-white"
                      style={{ backgroundColor: primaryColorVal }}
                    >
                      {sportEmojiPreview}
                    </div>
                  )}
                  <p className="text-base font-black text-slate-900 dark:text-white">{loginTitlePreview || clubNamePreview}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{loginSubtitlePreview}</p>
                  <div className="pt-2 space-y-2">
                    <div className="h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                    <div
                      className="h-9 rounded-lg flex items-center justify-center text-xs font-bold text-white"
                      style={{ backgroundColor: primaryColorVal }}
                    >
                      Ingresar
                    </div>
                  </div>
                </div>
              </div>

              {/* Textos Login Jugadores */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5">
                  <Label htmlFor="loginTitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Título Login Jugadores
                  </Label>
                  <Input
                    id="loginTitle"
                    name="loginTitle"
                    value={loginTitlePreview}
                    onChange={(e) => setLoginTitlePreview(e.target.value)}
                    placeholder={clubNamePreview}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loginSubtitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Subtítulo Login Jugadores
                  </Label>
                  <Input
                    id="loginSubtitle"
                    name="loginSubtitle"
                    value={loginSubtitlePreview}
                    onChange={(e) => setLoginSubtitlePreview(e.target.value)}
                    placeholder="Ingresá a tu cuenta de jugador"
                    className="rounded-xl"
                  />
                </div>
              </div>

              {/* Textos Registro & Bienvenida */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="registerTitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Título Pantalla de Registro
                  </Label>
                  <Input
                    id="registerTitle"
                    name="registerTitle"
                    defaultValue={initialSettings.registerTitle || ''}
                    placeholder={`Sumate a ${clubNamePreview}`}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="registerSubtitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Subtítulo Pantalla de Registro
                  </Label>
                  <Input
                    id="registerSubtitle"
                    name="registerSubtitle"
                    defaultValue={initialSettings.registerSubtitle || ''}
                    placeholder="Creá tu cuenta para reservar más rápido"
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="welcomeTitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Título Pantalla de Bienvenida (Primer Ingreso)
                  </Label>
                  <Input
                    id="welcomeTitle"
                    name="welcomeTitle"
                    defaultValue={initialSettings.welcomeTitle || ''}
                    placeholder={`Comunidad ${clubNamePreview}`}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="welcomeSubtitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Subtítulo Pantalla de Bienvenida
                  </Label>
                  <Input
                    id="welcomeSubtitle"
                    name="welcomeSubtitle"
                    defaultValue={initialSettings.welcomeSubtitle || ''}
                    placeholder="Creá tu cuenta para guardar tu historial"
                    className="rounded-xl"
                  />
                </div>
              </div>

              {/* Login Admin */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Acceso de Administradores (/login)
                </h3>
                <input type="hidden" name="adminLoginStyle" value={adminLoginStyle} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setAdminLoginStyle('nanolabs')}
                    className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                      adminLoginStyle === 'nanolabs'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <p className="text-xs font-black text-slate-900 dark:text-white">Escena NanoLabs Oficial (Recomendado)</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Partículas interactivas en espacio profundo revelando el nombre y logo del club.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminLoginStyle('club_blurred')}
                    className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                      adminLoginStyle === 'club_blurred'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <p className="text-xs font-black text-slate-900 dark:text-white">Fondo Desenfocado del Club</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Muestra la foto de fondo con desenfoque del club, logo y tarjeta de ingreso.
                    </p>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="adminLoginTitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Título Login Admin
                    </Label>
                    <Input
                      id="adminLoginTitle"
                      name="adminLoginTitle"
                      defaultValue={initialSettings.adminLoginTitle || ''}
                      placeholder={clubNamePreview}
                      className="rounded-xl"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="adminLoginSubtitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Subtítulo Login Admin
                    </Label>
                    <Input
                      id="adminLoginSubtitle"
                      name="adminLoginSubtitle"
                      defaultValue={initialSettings.adminLoginSubtitle || ''}
                      placeholder={`Panel de gestión de ${clubNamePreview}`}
                      className="rounded-xl"
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 5. TABLÓN DE ANUNCIOS */}
        <div className={activeTab === 'announcement' ? 'block space-y-6' : 'hidden'}>
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-lg font-black flex items-center gap-2 text-slate-900 dark:text-white">
                    <Megaphone className="w-5 h-5 text-[var(--color-primary)]" /> Tablón de Anuncios & Novedades
                  </CardTitle>
                  <CardDescription>
                    Publicá comunicados, promociones, torneos o avisos importantes para todos los jugadores.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 bg-slate-50/70 dark:bg-slate-800/60 px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 shrink-0">
                  <input
                    type="checkbox"
                    id="announcementActive"
                    name="announcementActive"
                    checked={announcementActive}
                    onChange={(e) => setAnnouncementActive(e.target.checked)}
                    className="w-4 h-4 rounded text-[var(--color-primary)]"
                  />
                  <Label htmlFor="announcementActive" className="text-xs font-bold cursor-pointer text-slate-800 dark:text-slate-200">
                    Activar Tablón en la App
                  </Label>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6 pt-2">
              {!announcementActive && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200 text-xs font-medium">
                  💡 El tablón se encuentra desactivado. Marcá &quot;Activar Tablón en la App&quot; para mostrarlo a los jugadores.
                </div>
              )}

              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Categoría o Etiqueta</Label>
                <input type="hidden" name="announcementBadge" value={announcementBadge} />
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'COMUNICADO', label: '📢 Comunicado' },
                    { id: 'TORNEO', label: '🎾 Torneo' },
                    { id: 'PROMOCIÓN', label: '🔥 Promoción' },
                    { id: 'AVISO IMPORTANTE', label: '⚠️ Aviso Importante' },
                    { id: 'BIENVENIDA', label: '👋 Bienvenida' },
                    { id: 'NOVEDAD', label: '⭐ Novedad' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setAnnouncementBadge(cat.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                        announcementBadge === cat.id
                          ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] shadow-md'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="announcementTitle" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Título Destacado
                </Label>
                <Input
                  id="announcementTitle"
                  name="announcementTitle"
                  value={announcementTitle}
                  onChange={(e) => setAnnouncementTitle(e.target.value)}
                  placeholder="Ej: ¡Inscripciones abiertas Torneo de Primavera!"
                  className="rounded-xl font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="announcementText" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Mensaje / Descripción
                </Label>
                <textarea
                  id="announcementText"
                  name="announcementText"
                  rows={3}
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  placeholder="Escribí el mensaje que verán tus socios..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-sm outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Estilo del Tablón</Label>
                <input type="hidden" name="announcementVariant" value={announcementVariant} />
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'theme', label: 'Color del Club' },
                    { id: 'emerald', label: 'Esmeralda' },
                    { id: 'amber', label: 'Dorado / Torneo' },
                    { id: 'rose', label: 'Alerta / Rojo' },
                    { id: 'slate', label: 'Neutro Oscuro' },
                  ].map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setAnnouncementVariant(v.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                        announcementVariant === v.id
                          ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)]'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5">
                  <Label htmlFor="announcementLink" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Enlace de Acción (opcional)
                  </Label>
                  <Input
                    id="announcementLink"
                    name="announcementLink"
                    value={announcementLink}
                    onChange={(e) => setAnnouncementLink(e.target.value)}
                    placeholder="https://wa.me/... o /torneos"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="announcementLinkText" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Texto del Botón
                  </Label>
                  <Input
                    id="announcementLinkText"
                    name="announcementLinkText"
                    value={announcementLinkText}
                    onChange={(e) => setAnnouncementLinkText(e.target.value)}
                    placeholder="Ej: Ver Torneo, Inscribirme"
                    className="rounded-xl"
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="announcementAutoClose" className="text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                      Cerrar automáticamente con contador regresivo
                    </Label>
                    <p className="text-[11px] text-slate-400">
                      Si se desactiva, queda fijo hasta que el usuario lo cierre.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    id="announcementAutoClose"
                    name="announcementAutoClose"
                    checked={announcementAutoClose}
                    onChange={(e) => setAnnouncementAutoClose(e.target.checked)}
                    className="w-4 h-4 rounded"
                  />
                </div>

                {announcementAutoClose && (
                  <div className="space-y-2 pt-2 border-t border-slate-200/60 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="announcementDuration" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Tiempo de visualización: <span className="text-[var(--color-primary)] font-black">{announcementDuration}s</span>
                      </Label>
                      <div className="flex items-center gap-1.5">
                        {[3, 5, 8, 10, 15].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setAnnouncementDuration(sec)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                              announcementDuration === sec
                                ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)]'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    </div>
                    <Input
                      id="announcementDuration"
                      name="announcementDuration"
                      type="number"
                      min={1}
                      max={60}
                      value={announcementDuration}
                      onChange={(e) => setAnnouncementDuration(Number(e.target.value) || 5)}
                      className="rounded-xl w-32"
                    />
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Vista Previa del Tablón
                </Label>
                <div className="p-4 sm:p-6 rounded-3xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <ClubAnnouncementBoard
                    active={true}
                    badge={announcementBadge}
                    title={announcementTitle || `¡Bienvenidos a ${clubNamePreview}!`}
                    text={announcementText || 'Escribí un mensaje para previsualizarlo aquí.'}
                    link={announcementLink}
                    linkText={announcementLinkText}
                    variant={announcementVariant}
                    duration={announcementDuration}
                    autoClose={announcementAutoClose}
                    mode="floating"
                    isSimulator={true}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 6. CORREO & SMTP */}
        <div className={activeTab === 'email' ? 'block space-y-6' : 'hidden'}>
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-black flex items-center gap-2 text-slate-900 dark:text-white">
                <Mail className="w-5 h-5 text-[var(--color-primary)]" /> Configuración de Correo Electrónico (SMTP)
              </CardTitle>
              <CardDescription>
                Configurá el servidor saliente de tu club para recuperación de contraseña y avisos a socios.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 space-y-2">
                  <Label htmlFor="smtpHost" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Servidor Saliente SMTP (Host)
                  </Label>
                  <Input
                    id="smtpHost"
                    name="smtpHost"
                    defaultValue={initialSettings.smtpHost || ''}
                    placeholder="Ej: smtp.tudominio.com"
                    className="rounded-xl font-medium"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="smtpPort" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Puerto (465 SSL / 587 TLS)
                  </Label>
                  <Input
                    id="smtpPort"
                    name="smtpPort"
                    type="number"
                    defaultValue={initialSettings.smtpPort || '465'}
                    placeholder="465"
                    className="rounded-xl font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="smtpUser" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Usuario / Dirección de Correo
                  </Label>
                  <Input
                    id="smtpUser"
                    name="smtpUser"
                    defaultValue={initialSettings.smtpUser || ''}
                    placeholder="contacto@tuclub.com"
                    className="rounded-xl font-medium"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="smtpPass" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Contraseña del Correo
                  </Label>
                  <Input
                    id="smtpPass"
                    name="smtpPass"
                    type="password"
                    placeholder="Dejar vacío para mantener la actual"
                    className="rounded-xl font-medium"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="smtpFrom" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Remitente Visible
                </Label>
                <Input
                  id="smtpFrom"
                  name="smtpFrom"
                  defaultValue={initialSettings.smtpFrom || ''}
                  placeholder={`${clubNamePreview} <no-reply@tuclub.com>`}
                  className="rounded-xl font-medium"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <Label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Probar Conexión de Correo
                </Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    type="email"
                    value={testEmailTarget}
                    onChange={(e) => setTestEmailTarget(e.target.value)}
                    placeholder="Ingresá tu correo para recibir una prueba"
                    className="rounded-xl flex-1 text-xs sm:text-sm font-medium"
                  />
                  <Button
                    type="button"
                    disabled={testEmailSending || !testEmailTarget}
                    onClick={handleSendTestEmail}
                    className="rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs shrink-0 px-4"
                  >
                    {testEmailSending ? 'Enviando...' : 'Enviar Prueba'}
                  </Button>
                </div>
                {testEmailResult && (
                  <p className={`text-xs font-semibold ${testEmailResult.success ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {testEmailResult.message}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 7. MÓDULOS & PERMISOS */}
        <div className={activeTab === 'modules' ? 'block space-y-6' : 'hidden'}>
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-black flex items-center gap-2 text-slate-900 dark:text-white">
                <Zap className="w-5 h-5 text-[var(--color-primary)]" /> Módulos y Funcionalidades
              </CardTitle>
              <CardDescription>Activá o desactivá funciones del club según tu plan y operativa.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5">
              {[
                { id: 'reservationsEnabled', title: 'Reservas Automáticas Online', desc: 'Permite a los jugadores ver horarios libres y reservar en tiempo real.', checked: initialSettings.reservationsEnabled },
                { id: 'whatsappReservations', title: 'Reservas por WhatsApp Directo', desc: 'Muestra el botón para coordinar turnos con administración.', checked: initialSettings.whatsappReservations },
                { id: 'tournamentsEnabled', title: 'Módulo de Torneos', desc: 'Habilita la sección de cuadros, llaves, zonas y fixture de torneos.', checked: initialSettings.tournamentsEnabled },
                { id: 'rankingsEnabled', title: 'Módulo de Rankings', desc: 'Publica tablas de posiciones por categoría para jugadores.', checked: initialSettings.rankingsEnabled },
                { id: 'classesEnabled', title: 'Módulo de Clases y Escuela', desc: 'Permite publicar horarios de clases, modalidades e inscripción de alumnos.', checked: initialSettings.classesEnabled !== false },
                { id: 'clientCancellations', title: 'Cancelaciones Autónomas por Cliente', desc: 'Permite a los usuarios cancelar sus turnos desde "Mis Turnos".', checked: initialSettings.clientCancellations },
                { id: 'usersModuleEnabled', title: 'Cuentas de Usuarios Registrados', desc: 'Permite a los socios iniciar sesión y guardar historial de juego.', checked: initialSettings.usersModuleEnabled },
                { id: 'requireLoginToBook', title: 'Login y Registro Obligatorio para Reservar', desc: 'Exige iniciar sesión o registrarse antes de confirmar una reserva.', checked: Boolean(initialSettings.requireLoginToBook) },
                { id: 'currentAccountEnabled', title: 'Módulo de Cuentas Corrientes & Fiados', desc: 'Permite registrar fiados de cantina y turnos a socios con saldo visible.', checked: initialSettings.currentAccountEnabled !== false },
              ].map((item) => (
                <div key={item.id} className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900">
                  <div>
                    <Label htmlFor={item.id} className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</Label>
                    <p className="text-xs text-slate-500">{item.desc}</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                    <input type="checkbox" id={item.id} name={item.id} defaultChecked={item.checked} className="sr-only peer" />
                    <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:transition-all peer-checked:bg-[var(--color-primary)]"></div>
                  </label>
                </div>
              ))}

              {/* Módulo Comunidad */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden">
                <div className="flex items-center justify-between p-4">
                  <div>
                    <Label htmlFor="communityEnabled" className="text-sm font-bold text-slate-900 dark:text-white cursor-pointer">
                      Módulo Comunidad (Social & Jugadores)
                    </Label>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Habilita la red social interna del club: muro, partidos abiertos y chat entre socios.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                    <input
                      type="checkbox"
                      id="communityEnabled"
                      name="communityEnabled"
                      checked={communityEnabled}
                      onChange={(e) => setCommunityEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:transition-all peer-checked:bg-[var(--color-primary)]"></div>
                  </label>
                </div>

                {communityEnabled && (
                  <div className="p-4 pt-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 space-y-3">
                    <div className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                      <div>
                        <Label htmlFor="communityFeedEnabled" className="text-xs font-bold">Muro Social & Publicaciones</Label>
                        <p className="text-[11px] text-slate-500">Permite publicar fotos, textos, likes y comentarios.</p>
                      </div>
                      <input type="checkbox" id="communityFeedEnabled" name="communityFeedEnabled" checked={communityFeedEnabled} onChange={(e) => setCommunityFeedEnabled(e.target.checked)} className="w-4 h-4 rounded accent-[var(--color-primary)]" />
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                      <div>
                        <Label htmlFor="communityMatchesEnabled" className="text-xs font-bold">Turnos Abiertos (&quot;Falta 1&quot;)</Label>
                        <p className="text-[11px] text-slate-500">Permite abrir plazas en turnos reservados para buscar jugadores.</p>
                      </div>
                      <input type="checkbox" id="communityMatchesEnabled" name="communityMatchesEnabled" checked={communityMatchesEnabled} onChange={(e) => setCommunityMatchesEnabled(e.target.checked)} className="w-4 h-4 rounded accent-[var(--color-primary)]" />
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                      <div>
                        <Label htmlFor="communityChatEnabled" className="text-xs font-bold">Chat Interno</Label>
                        <p className="text-[11px] text-slate-500">Chats privados y grupales vinculados a partidos.</p>
                      </div>
                      <input type="checkbox" id="communityChatEnabled" name="communityChatEnabled" checked={communityChatEnabled} onChange={(e) => setCommunityChatEnabled(e.target.checked)} className="w-4 h-4 rounded accent-[var(--color-primary)]" />
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 8. PAGOS & SEÑAS */}
        <div className={activeTab === 'payments' ? 'block space-y-6' : 'hidden'}>
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-black flex items-center gap-2 text-slate-900 dark:text-white">
                <CreditCard className="w-5 h-5 text-[var(--color-primary)]" /> MercadoPago & Políticas de Seña
              </CardTitle>
              <CardDescription>Cobro automático de señas online para confirmar turnos.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reservationFee" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Monto de Seña Requerida ($)
                  </Label>
                  <Input
                    id="reservationFee"
                    name="reservationFee"
                    type="number"
                    defaultValue={initialSettings.reservationFee}
                    required
                    className="rounded-xl"
                  />
                </div>
                <div className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/70 dark:bg-slate-800/60">
                  <div>
                    <Label htmlFor="requireDeposit" className="text-xs font-bold text-slate-800 dark:text-slate-200">Exigir Seña Obligatoria (Global)</Label>
                    <p className="text-[10px] text-slate-500">Si está inactivo, todos los turnos se reservan sin pago previo.</p>
                  </div>
                  <input type="checkbox" id="requireDeposit" name="requireDeposit" defaultChecked={initialSettings.requireDeposit} className="w-5 h-5 rounded accent-[var(--color-primary)]" />
                </div>
                <div className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/70 dark:bg-slate-800/60">
                  <div>
                    <Label htmlFor="requireDepositForRegistered" className="text-xs font-bold text-slate-800 dark:text-slate-200">Cobrar Seña a Socios Registrados</Label>
                    <p className="text-[10px] text-slate-500">Si se desactiva, los socios logueados reservan sin pago previo.</p>
                  </div>
                  <input type="checkbox" id="requireDepositForRegistered" name="requireDepositForRegistered" defaultChecked={initialSettings.requireDepositForRegistered ?? true} className="w-5 h-5 rounded accent-[var(--color-primary)]" />
                </div>
              </div>

              <div className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <Label htmlFor="mpAccessToken" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  MercadoPago Access Token (Producción)
                </Label>
                <Input
                  id="mpAccessToken"
                  name="mpAccessToken"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Dejar vacío para conservar el token actual"
                  className="rounded-xl font-mono text-xs"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 9. WHATSAPP & MENSAJES */}
        <div className={activeTab === 'whatsapp' ? 'block space-y-6' : 'hidden'}>
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-black flex items-center gap-2 text-slate-900 dark:text-white">
                <MessageSquare className="w-5 h-5 text-[var(--color-primary)]" /> Meta Cloud API & Notificaciones
              </CardTitle>
              <CardDescription>Envío automatizado de confirmaciones por WhatsApp.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="whatsappPhoneId" className="text-xs font-bold">WhatsApp Phone ID</Label>
                  <Input id="whatsappPhoneId" name="whatsappPhoneId" autoComplete="off" placeholder="Dejar vacío para conservar" className="rounded-xl font-mono text-xs" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="whatsappVerifyToken" className="text-xs font-bold">WhatsApp Verify Token</Label>
                  <Input id="whatsappVerifyToken" name="whatsappVerifyToken" type="password" autoComplete="new-password" placeholder="Dejar vacío para conservar" className="rounded-xl font-mono text-xs" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="whatsappToken" className="text-xs font-bold">WhatsApp Access Token (Meta Cloud)</Label>
                <Input id="whatsappToken" name="whatsappToken" type="password" autoComplete="new-password" placeholder="Dejar vacío para conservar el actual" className="rounded-xl font-mono text-xs" />
              </div>

              <div className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/70 dark:bg-slate-800/60">
                <div>
                  <Label htmlFor="autoWhatsapp" className="text-xs font-bold text-slate-800 dark:text-slate-200">Envío Automático de Confirmaciones</Label>
                  <p className="text-[11px] text-slate-500">Envía mensaje instantáneo a cada cliente al confirmar reserva.</p>
                </div>
                <input type="checkbox" id="autoWhatsapp" name="autoWhatsapp" defaultChecked={initialSettings.autoWhatsapp} className="w-5 h-5 rounded accent-[var(--color-primary)]" />
              </div>

              <div className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/70 dark:bg-slate-800/60">
                <div>
                  <Label htmlFor="notifyAdmin" className="text-xs font-bold text-slate-800 dark:text-slate-200">Notificar al Celular del Club</Label>
                  <p className="text-[11px] text-slate-500">Recibe una alerta en el teléfono del club ante cada reserva.</p>
                </div>
                <input type="checkbox" id="notifyAdmin" name="notifyAdmin" defaultChecked={initialSettings.notifyAdmin} className="w-5 h-5 rounded accent-[var(--color-primary)]" />
              </div>
            </CardContent>
          </Card>

          <PushConfig />
        </div>

        {/* BOTÓN GUARDAR STICKY */}
        <div className="pt-4 flex justify-end sticky bottom-4 z-20">
          <Button
            type="submit"
            size="lg"
            disabled={isSaving}
            className={`w-full md:w-auto px-8 py-3.5 rounded-2xl font-black text-sm shadow-xl transition-all ${
              saved
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/30'
                : 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] hover:opacity-95 shadow-[var(--color-primary)]/30'
            }`}
          >
            {isSaving ? 'Guardando ajustes...' : saved ? '¡Guardado con éxito! ✓' : 'Guardar Todos los Cambios'}
          </Button>
        </div>
      </div>
    </form>
  );
}
