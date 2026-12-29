import { prisma } from '@/lib/prisma';
import { getReadableForeground, getThemeColors } from '@/lib/color';
import { isPlatformRequest } from '@/lib/tenant-context';

export type SplashMode = 'logo' | 'blurred_bg' | 'full_image';
export type SplashLogoSize = 'sm' | 'md' | 'lg';
export type AdminLoginStyle = 'nanolabs' | 'club_blurred';
export type ClientAppStyle = 'classic' | 'modern';

export const BRANDING_SETTING_KEYS = [
  'app_style',
  'club_logo',
  'club_logo_dark',
  'pwa_icon_url',
  'club_tagline',
  'seo_title',
  'seo_description',
  'pwa_short_name',
  'hero_title',
  'hero_subtitle',
  'email_sender_name',
  'whatsapp_footer',
  'instagram_handle',
  'club_address',
  'app_bg_image',
  'app_bg_blur',
  'app_bg_overlay',
  'splash_mode',
  'splash_full_image',
  'splash_bg_image',
  'splash_bg_blur',
  'splash_bg_overlay',
  'splash_subtitle',
  'splash_logo_size',
  'login_bg_image',
  'login_bg_blur',
  'login_bg_overlay',
  'login_title',
  'login_subtitle',
  'register_title',
  'register_subtitle',
  'welcome_title',
  'welcome_subtitle',
  'admin_login_title',
  'admin_login_subtitle',
  'admin_login_style',
] as const;

export interface TenantBranding {
  // Identidad y nombres
  clubName: string;
  topbarName: string;
  clubTagline: string;
  sportEmoji: string;
  seoTitle: string;
  seoDescription: string;
  pwaShortName: string;
  heroTitle: string;
  heroSubtitle: string;
  emailSenderName: string;
  whatsappFooter: string;
  instagramHandle: string;
  clubAddress: string;

  // Logos e íconos
  clubLogo: string;
  clubLogoDark: string;
  pwaIconUrl: string;

  // Tema y colores
  appStyle: ClientAppStyle;
  theme: string;
  themeClass: string;
  isDark: boolean;
  primaryColor: string;
  primaryForeground: string;
  secondaryColor: string;
  secondaryForeground: string;

  // Fondo global de la app
  appBgImage: string;
  appBgBlur: number;
  appBgOverlay: number;

  // Splash Screen
  pwaEnabled: boolean;
  splashMode: SplashMode;
  splashName: string;
  splashSubtitle: string;
  splashDuration: number;
  splashBgImage: string;
  splashBgBlur: number;
  splashBgOverlay: number;
  splashLogoSize: SplashLogoSize;
  splashFullImage: string;

  // Login, registro y bienvenida
  loginBgImage: string;
  loginBgBlur: number;
  loginBgOverlay: number;
  loginTitle: string;
  loginSubtitle: string;
  registerTitle: string;
  registerSubtitle: string;
  welcomeTitle: string;
  welcomeSubtitle: string;
  adminLoginTitle: string;
  adminLoginSubtitle: string;
  adminLoginStyle: AdminLoginStyle;
}

export function isValidImageSrc(value: string | null | undefined): boolean {
  if (!value) return false;
  return /^(https?:\/\/|\/|data:image\/)/i.test(value.trim());
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function buildBrandingFromRecords(
  system: {
    clubName?: string | null;
    topbarName?: string | null;
    sportEmoji?: string | null;
    theme?: string | null;
    primaryColor?: string | null;
    secondaryColor?: string | null;
    pwaEnabled?: boolean | null;
    splashLogo?: string | null;
    splashName?: string | null;
    splashDuration?: number | null;
    heroImage?: string | null;
  } | null,
  customMap: Record<string, string> = {}
): TenantBranding {
  const clubName = (system?.clubName || '').trim() || 'Club de Pádel';
  const topbarName = (system?.topbarName || '').trim() || clubName;
  const sportEmoji =
    system?.sportEmoji && system.sportEmoji !== '?' ? system.sportEmoji : '🎾';

  const themeData = getThemeColors(
    system?.theme,
    system?.primaryColor,
    system?.secondaryColor
  );

  const rawClubLogo =
    customMap.club_logo !== undefined
      ? customMap.club_logo.trim()
      : isValidImageSrc(system?.splashLogo)
        ? (system?.splashLogo || '').trim()
        : '';
  const clubLogo = isValidImageSrc(rawClubLogo) ? rawClubLogo : '';
  const clubLogoDark = isValidImageSrc(customMap.club_logo_dark)
    ? customMap.club_logo_dark.trim()
    : '';
  const pwaIconUrl = isValidImageSrc(customMap.pwa_icon_url)
    ? customMap.pwa_icon_url.trim()
    : clubLogo;

  const rawSplashMode = customMap.splash_mode;
  const splashMode: SplashMode =
    rawSplashMode === 'full_image'
      ? 'full_image'
      : rawSplashMode === 'blurred_bg'
        ? 'blurred_bg'
        : rawSplashMode === 'logo'
          ? 'logo'
          : isValidImageSrc(system?.heroImage)
            ? 'full_image'
            : 'logo';

  const rawSplashFull =
    customMap.splash_full_image !== undefined
      ? customMap.splash_full_image.trim()
      : (system?.heroImage || '').trim();
  const splashFullImage = isValidImageSrc(rawSplashFull) ? rawSplashFull : '';

  const appBgImage = isValidImageSrc(customMap.app_bg_image)
    ? customMap.app_bg_image.trim()
    : '';
  const splashBgImage = isValidImageSrc(customMap.splash_bg_image)
    ? customMap.splash_bg_image.trim()
    : splashFullImage || appBgImage;
  const loginBgImage = isValidImageSrc(customMap.login_bg_image)
    ? customMap.login_bg_image.trim()
    : appBgImage || splashBgImage;

  const rawSplashLogoSize = customMap.splash_logo_size;
  const splashLogoSize: SplashLogoSize =
    rawSplashLogoSize === 'sm' || rawSplashLogoSize === 'lg' ? rawSplashLogoSize : 'md';

  const adminLoginStyle: AdminLoginStyle =
    customMap.admin_login_style === 'club_blurred' ? 'club_blurred' : 'nanolabs';
  const appStyle: ClientAppStyle =
    customMap.app_style === 'modern' ? 'modern' : 'classic';

  const splashName =
    (system?.splashName || '').trim() && system?.splashName !== 'OnlyPadel'
      ? (system?.splashName || '').trim()
      : clubName;

  return {
    clubName,
    topbarName,
    clubTagline: (customMap.club_tagline || '').trim() || `Reservas, torneos y comunidad en ${clubName}`,
    sportEmoji,
    seoTitle: (customMap.seo_title || '').trim() || `${clubName} | Reservas y Club`,
    seoDescription:
      (customMap.seo_description || '').trim() ||
      `Reservá tu cancha, consultá rankings, clases y torneos en ${clubName}.`,
    pwaShortName: (customMap.pwa_short_name || '').trim() || topbarName,
    heroTitle: (customMap.hero_title || '').trim() || `Reservá tu Cancha`,
    heroSubtitle:
      (customMap.hero_subtitle || '').trim() || 'Elegí día, horario y preparate para jugar.',
    emailSenderName: (customMap.email_sender_name || '').trim() || clubName,
    whatsappFooter: (customMap.whatsapp_footer || '').trim() || `${clubName} ${sportEmoji}`,
    instagramHandle: (customMap.instagram_handle || '').trim(),
    clubAddress: (customMap.club_address || '').trim(),

    clubLogo,
    clubLogoDark,
    pwaIconUrl,

    appStyle,
    theme: themeData.themeName,
    themeClass: themeData.themeClass,
    isDark: themeData.isDark,
    primaryColor: themeData.primary,
    primaryForeground: getReadableForeground(themeData.primary),
    secondaryColor: themeData.secondary,
    secondaryForeground: getReadableForeground(themeData.secondary),

    appBgImage,
    appBgBlur: clampNumber(customMap.app_bg_blur, 0, 24, 10),
    appBgOverlay: clampNumber(customMap.app_bg_overlay, 0, 85, 55),

    pwaEnabled: system?.pwaEnabled !== false,
    splashMode,
    splashName,
    splashSubtitle: (customMap.splash_subtitle || '').trim() || clubName,
    splashDuration: clampNumber(system?.splashDuration, 0, 8000, 1800),
    splashBgImage,
    splashBgBlur: clampNumber(customMap.splash_bg_blur, 0, 24, 12),
    splashBgOverlay: clampNumber(customMap.splash_bg_overlay, 0, 85, 60),
    splashLogoSize,
    splashFullImage,

    loginBgImage,
    loginBgBlur: clampNumber(customMap.login_bg_blur, 0, 24, 12),
    loginBgOverlay: clampNumber(customMap.login_bg_overlay, 0, 85, 55),
    loginTitle: (customMap.login_title || '').trim() || clubName,
    loginSubtitle:
      (customMap.login_subtitle || '').trim() || `Ingresá a tu cuenta de jugador en ${clubName}`,
    registerTitle: (customMap.register_title || '').trim() || `Sumate a ${clubName}`,
    registerSubtitle:
      (customMap.register_subtitle || '').trim() || 'Creá tu cuenta para reservar más rápido y llevar tu historial.',
    welcomeTitle: (customMap.welcome_title || '').trim() || `Comunidad ${clubName}`,
    welcomeSubtitle:
      (customMap.welcome_subtitle || '').trim() ||
      'Creá tu cuenta para reservar más fácil, guardar tu historial y participar del club.',
    adminLoginTitle: (customMap.admin_login_title || '').trim() || clubName,
    adminLoginSubtitle:
      (customMap.admin_login_subtitle || '').trim() || `Panel de administración de ${clubName}`,
    adminLoginStyle,
  };
}

export async function getTenantBranding(): Promise<TenantBranding> {
  try {
    if (await isPlatformRequest()) {
      return buildBrandingFromRecords(
        {
          clubName: 'OnlyPadel',
          topbarName: 'OnlyPadel',
          sportEmoji: '🎾',
          theme: 'dark',
          primaryColor: '#10b981',
          secondaryColor: '#0ea5e9',
          pwaEnabled: true,
          splashName: 'OnlyPadel',
          splashDuration: 1500,
        },
        {
          seo_title: 'OnlyPadel - Gestión integral de clubes',
          seo_description: 'Plataforma SaaS para reservas, socios, canchas, rankings y torneos de pádel.',
        }
      );
    }

    const [system, customSettings] = await Promise.all([
      prisma.systemSetting.findFirst({
        where: { id: 1 },
        select: {
          clubName: true,
          topbarName: true,
          sportEmoji: true,
          theme: true,
          primaryColor: true,
          secondaryColor: true,
          pwaEnabled: true,
          splashLogo: true,
          splashName: true,
          splashDuration: true,
          heroImage: true,
        },
      }),
      prisma.setting.findMany({
        where: {
          key: { in: [...BRANDING_SETTING_KEYS] },
        },
        select: { key: true, value: true },
      }),
    ]);

    const customMap = Object.fromEntries(customSettings.map((s) => [s.key, s.value]));
    return buildBrandingFromRecords(system, customMap);
  } catch {
    return buildBrandingFromRecords(null, {});
  }
}
