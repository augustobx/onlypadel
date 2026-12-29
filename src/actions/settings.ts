"use server"

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { normalizeHexColor } from "@/lib/color";
import { hasTenantFeature } from "@/lib/features";
import { sendEmail } from "@/lib/email";
import {
  BRANDING_SETTING_KEYS,
  buildBrandingFromRecords,
  clampNumber,
} from "@/lib/branding";

const OPERATIONAL_CUSTOM_KEYS = [
  'announcement_active',
  'announcement_badge',
  'announcement_title',
  'announcement_text',
  'announcement_link',
  'announcement_link_text',
  'announcement_variant',
  'announcement_duration',
  'announcement_auto_close',
  'current_account_enabled',
  'require_login_to_book',
  'smtp_host',
  'smtp_port',
  'smtp_user',
  'smtp_pass',
  'smtp_from',
  'resend_api_key',
] as const;

export async function getSettings() {
  try {
    const settings = await prisma.systemSetting.findFirst({
      where: { id: 1 },
      select: {
        clubName: true, contactPhone: true, apiPhone: true, courtPhone: true, reservationFee: true,
        sportEmoji: true, topbarName: true, pwaEnabled: true, autoWhatsapp: true,
        requireDeposit: true, reservationsEnabled: true, whatsappReservations: true,
        notifyAdmin: true, tournamentsEnabled: true, rankingsEnabled: true, classesEnabled: true, usersModuleEnabled: true,
        communityEnabled: true,
        communityFeedEnabled: true,
        communityMatchesEnabled: true,
        communityChatEnabled: true,
        requireDepositForRegistered: true, clientCancellations: true,
        splashLogo: true, splashName: true, splashDuration: true,
        bubbleActive: true, bubbleText: true, bubbleDuration: true, bubbleColor: true,
        theme: true, appLayout: true, heroImage: true, primaryColor: true, secondaryColor: true,
      },
    });
    if (!settings) return null;

    const customSettings = await prisma.setting.findMany({
      where: {
        key: { in: [...BRANDING_SETTING_KEYS, ...OPERATIONAL_CUSTOM_KEYS] },
      },
    });
    const customMap = Object.fromEntries(customSettings.map((s) => [s.key, s.value]));
    const branding = buildBrandingFromRecords(settings, customMap);

    const announcementActive = customMap['announcement_active'] !== undefined
      ? customMap['announcement_active'] === 'true'
      : (settings.bubbleActive ?? false);
    const announcementBadge = customMap['announcement_badge'] || 'COMUNICADO';
    const announcementTitle = customMap['announcement_title'] || '';
    const announcementText = customMap['announcement_text'] || settings.bubbleText || '';
    const announcementLink = customMap['announcement_link'] || '';
    const announcementLinkText = customMap['announcement_link_text'] || 'Ver más';
    const announcementVariant = customMap['announcement_variant'] || 'theme';
    const announcementDuration = customMap['announcement_duration'] !== undefined
      ? Number(customMap['announcement_duration']) || 5
      : (settings.bubbleDuration ? Math.round(settings.bubbleDuration / 1000) : 5);
    const announcementAutoClose = customMap['announcement_auto_close'] !== undefined
      ? customMap['announcement_auto_close'] === 'true'
      : true;
    const requireLoginToBook = customMap['require_login_to_book'] === 'true';

    const [reservations, users, tournaments, rankings, playerCategories, whatsapp, communityFeature, classesFeature] = await Promise.all([
      hasTenantFeature('reservations'), hasTenantFeature('users'), hasTenantFeature('tournaments'),
      hasTenantFeature('rankings'), hasTenantFeature('player_categories'), hasTenantFeature('whatsapp'),
      hasTenantFeature('community'), hasTenantFeature('classes'),
    ]);

    return {
      ...settings,
      ...branding,
      announcementActive,
      announcementBadge,
      announcementTitle,
      announcementText,
      announcementLink,
      announcementLinkText,
      announcementVariant,
      announcementDuration,
      announcementAutoClose,
      currentAccountEnabled: customMap['current_account_enabled'] !== 'false',
      requireLoginToBook,
      smtpHost: customMap['smtp_host'] || process.env.SMTP_HOST || '',
      smtpPort: customMap['smtp_port'] || process.env.SMTP_PORT || '465',
      smtpUser: customMap['smtp_user'] || process.env.SMTP_USER || '',
      smtpFrom: customMap['smtp_from'] || process.env.SMTP_FROM || '',
      resendApiKey: customMap['resend_api_key'] || (process.env.RESEND_API_KEY ? '••••••••' : ''),
      reservationsEnabled: settings.reservationsEnabled && reservations,
      usersModuleEnabled: settings.usersModuleEnabled && users,
      tournamentsEnabled: settings.tournamentsEnabled && tournaments,
      rankingsEnabled: settings.rankingsEnabled && rankings,
      classesEnabled: (settings.classesEnabled ?? true) && classesFeature,
      playerCategoriesEnabled: playerCategories,
      whatsappReservations: settings.whatsappReservations && whatsapp,
      communityEnabled: (settings.communityEnabled ?? false) && communityFeature,
      communityFeedEnabled: (settings.communityFeedEnabled ?? false) && (settings.communityEnabled ?? false) && communityFeature,
      communityMatchesEnabled: (settings.communityMatchesEnabled ?? false) && (settings.communityEnabled ?? false) && communityFeature,
      communityChatEnabled: (settings.communityChatEnabled ?? false) && (settings.communityEnabled ?? false) && communityFeature,
    };
  } catch (error) {
    console.error("Error fetching settings:", error);
    return null;
  }
}

export async function updateSystemSettings(formData: FormData) {
  try {
    await requireAdmin();
    const reservationsEnabled = formData.get("reservationsEnabled") === "on";
    const whatsappReservations = formData.get("whatsappReservations") === "on";
    const pwaEnabled = formData.get("pwaEnabled") === "on";
    const autoWhatsapp = formData.get("autoWhatsapp") === "on";
    const requireDeposit = formData.get("requireDeposit") === "on";
    const notifyAdmin = formData.get("notifyAdmin") === "on";
    const tournamentsEnabled = formData.get("tournamentsEnabled") === "on";
    const rankingsEnabled = formData.get("rankingsEnabled") === "on";
    const classesEnabled = formData.get("classesEnabled") === "on";
    const usersModuleEnabled = formData.get("usersModuleEnabled") === "on";
    const requireDepositForRegistered = formData.get("requireDepositForRegistered") === "on";
    const clientCancellations = formData.get("clientCancellations") === "on";
    const currentAccountEnabled = formData.get("currentAccountEnabled") === "on";
    const communityEnabled = formData.get("communityEnabled") === "on";
    const communityFeedEnabled = formData.get("communityFeedEnabled") === "on";
    const communityMatchesEnabled = formData.get("communityMatchesEnabled") === "on";
    const communityChatEnabled = formData.get("communityChatEnabled") === "on";

    const clubName = ((formData.get("clubName") as string) || "").trim();
    const topbarName = ((formData.get("topbarName") as string) || "").trim() || clubName;
    const contactPhone = ((formData.get("contactPhone") as string) || "").trim();
    const courtPhone = ((formData.get("courtPhone") as string) || "").trim();
    const apiPhone = ((formData.get("apiPhone") as string) || "").trim();

    const requestedMpToken = (formData.get("mpAccessToken") as string)?.trim();
    const requestedWhatsappPhoneId = (formData.get("whatsappPhoneId") as string)?.trim();
    const requestedWhatsappToken = (formData.get("whatsappToken") as string)?.trim();
    const requestedWhatsappVerifyToken = (formData.get("whatsappVerifyToken") as string)?.trim();
    const currentSecrets = await prisma.systemSetting.findFirst({
      where: { id: 1 },
      select: { mpAccessToken: true, whatsappPhoneId: true, whatsappToken: true, whatsappVerifyToken: true },
    });
    if (!currentSecrets) throw new Error('SETTINGS_NOT_FOUND');

    const mpAccessToken = requestedMpToken || currentSecrets.mpAccessToken;
    const whatsappPhoneId = requestedWhatsappPhoneId || currentSecrets.whatsappPhoneId;
    const whatsappToken = requestedWhatsappToken || currentSecrets.whatsappToken;
    const whatsappVerifyToken = requestedWhatsappVerifyToken || currentSecrets.whatsappVerifyToken;
    const reservationFee = Number(formData.get("reservationFee")) || 0;
    const sportEmoji = ((formData.get("sportEmoji") as string) || "🎾").trim() || "🎾";

    const rawTheme = (formData.get("theme") as string) || "light";
    const theme = ['light', 'dark', 'cyber-padel', 'sunset-clay', 'ocean-frost'].includes(rawTheme) ? rawTheme : 'light';

    const appLayout = formData.get("appLayout") === "chat" ? "chat" : "classic";
    const appStyle = formData.get("appStyle") === "modern" ? "modern" : "classic";
    const primaryColor = normalizeHexColor(formData.get("primaryColor") as string, "#10b981");
    const secondaryColor = normalizeHexColor(formData.get("secondaryColor") as string, "#0ea5e9");

    // Branding & Logos
    const clubLogo = ((formData.get("clubLogo") as string) || "").trim();
    const clubLogoDark = ((formData.get("clubLogoDark") as string) || "").trim();
    const pwaIconUrl = ((formData.get("pwaIconUrl") as string) || "").trim();
    const clubTagline = ((formData.get("clubTagline") as string) || "").trim();
    const seoTitle = ((formData.get("seoTitle") as string) || "").trim();
    const seoDescription = ((formData.get("seoDescription") as string) || "").trim();
    const pwaShortName = ((formData.get("pwaShortName") as string) || "").trim();
    const heroTitle = ((formData.get("heroTitle") as string) || "").trim();
    const heroSubtitle = ((formData.get("heroSubtitle") as string) || "").trim();
    const emailSenderName = ((formData.get("emailSenderName") as string) || "").trim();
    const whatsappFooter = ((formData.get("whatsappFooter") as string) || "").trim();
    const instagramHandle = ((formData.get("instagramHandle") as string) || "").trim();
    const clubAddress = ((formData.get("clubAddress") as string) || "").trim();

    // Global App Background
    const appBgImage = ((formData.get("appBgImage") as string) || "").trim();
    const appBgBlur = clampNumber(formData.get("appBgBlur"), 0, 24, 10);
    const appBgOverlay = clampNumber(formData.get("appBgOverlay"), 0, 85, 55);

    // Splash
    const splashLogo = clubLogo;
    const splashName = ((formData.get("splashName") as string) || "").trim() || clubName;
    const splashSubtitle = ((formData.get("splashSubtitle") as string) || "").trim();
    const splashDuration = clampNumber(formData.get("splashDuration"), 0, 8000, 1800);
    const rawSplashMode = (formData.get("splashMode") as string) || 'logo';
    const splashMode = rawSplashMode === 'full_image' ? 'full_image' : rawSplashMode === 'blurred_bg' ? 'blurred_bg' : 'logo';
    const splashFullImage = ((formData.get("splashFullImage") as string) || "").trim();
    const splashBgImage = ((formData.get("splashBgImage") as string) || "").trim();
    const splashBgBlur = clampNumber(formData.get("splashBgBlur"), 0, 24, 12);
    const splashBgOverlay = clampNumber(formData.get("splashBgOverlay"), 0, 85, 60);
    const rawSplashLogoSize = (formData.get("splashLogoSize") as string) || 'md';
    const splashLogoSize = rawSplashLogoSize === 'sm' || rawSplashLogoSize === 'lg' ? rawSplashLogoSize : 'md';

    // Login, Registro y Bienvenida
    const loginBgImage = ((formData.get("loginBgImage") as string) || "").trim();
    const loginBgBlur = clampNumber(formData.get("loginBgBlur"), 0, 24, 12);
    const loginBgOverlay = clampNumber(formData.get("loginBgOverlay"), 0, 85, 55);
    const loginTitle = ((formData.get("loginTitle") as string) || "").trim();
    const loginSubtitle = ((formData.get("loginSubtitle") as string) || "").trim();
    const registerTitle = ((formData.get("registerTitle") as string) || "").trim();
    const registerSubtitle = ((formData.get("registerSubtitle") as string) || "").trim();
    const welcomeTitle = ((formData.get("welcomeTitle") as string) || "").trim();
    const welcomeSubtitle = ((formData.get("welcomeSubtitle") as string) || "").trim();
    const adminLoginTitle = ((formData.get("adminLoginTitle") as string) || "").trim();
    const adminLoginSubtitle = ((formData.get("adminLoginSubtitle") as string) || "").trim();
    const adminLoginStyle = (formData.get("adminLoginStyle") as string) === 'club_blurred' ? 'club_blurred' : 'nanolabs';

    // Tablón de Anuncios
    const announcementActive = formData.get("announcementActive") === "on" || formData.get("bubbleActive") === "on";
    const announcementBadge = ((formData.get("announcementBadge") as string) || "COMUNICADO").trim();
    const announcementTitle = ((formData.get("announcementTitle") as string) || "").trim();
    const announcementText = ((formData.get("announcementText") as string) || (formData.get("bubbleText") as string) || "").trim();
    const announcementLink = ((formData.get("announcementLink") as string) || "").trim();
    const announcementLinkText = ((formData.get("announcementLinkText") as string) || "Ver más").trim();
    const announcementVariant = ((formData.get("announcementVariant") as string) || "theme").trim();
    const announcementDuration = Math.max(1, Number(formData.get("announcementDuration")) || 5);
    const announcementAutoClose = formData.get("announcementAutoClose") === "on";

    const bubbleActive = announcementActive;
    const bubbleText = announcementText;
    const bubbleColor = normalizeHexColor(formData.get("bubbleColor") as string, "#10b981");
    const bubbleDuration = announcementDuration * 1000;

    await prisma.systemSetting.updateMany({
      where: { id: 1 },
      data: {
        clubName, topbarName, contactPhone, courtPhone, apiPhone, mpAccessToken, whatsappPhoneId, whatsappToken, whatsappVerifyToken, reservationFee, sportEmoji, theme, appLayout,
        reservationsEnabled, whatsappReservations, pwaEnabled, autoWhatsapp, requireDeposit, notifyAdmin, tournamentsEnabled, rankingsEnabled, classesEnabled,
        communityEnabled, communityFeedEnabled, communityMatchesEnabled, communityChatEnabled,
        usersModuleEnabled, requireDepositForRegistered, clientCancellations,
        splashLogo, splashName, splashDuration,
        bubbleActive, bubbleText, bubbleColor, bubbleDuration,
        primaryColor, secondaryColor,
        heroImage: splashMode === 'full_image' ? (splashFullImage || null) : (appBgImage || null),
      },
    });

    const customEntries: { key: string; value: string }[] = [
      // Branding
      { key: 'app_style', value: appStyle },
      { key: 'club_logo', value: clubLogo },
      { key: 'club_logo_dark', value: clubLogoDark },
      { key: 'pwa_icon_url', value: pwaIconUrl },
      { key: 'club_tagline', value: clubTagline },
      { key: 'seo_title', value: seoTitle },
      { key: 'seo_description', value: seoDescription },
      { key: 'pwa_short_name', value: pwaShortName },
      { key: 'hero_title', value: heroTitle },
      { key: 'hero_subtitle', value: heroSubtitle },
      { key: 'email_sender_name', value: emailSenderName },
      { key: 'whatsapp_footer', value: whatsappFooter },
      { key: 'instagram_handle', value: instagramHandle },
      { key: 'club_address', value: clubAddress },
      { key: 'app_bg_image', value: appBgImage },
      { key: 'app_bg_blur', value: String(appBgBlur) },
      { key: 'app_bg_overlay', value: String(appBgOverlay) },
      { key: 'splash_mode', value: splashMode },
      { key: 'splash_full_image', value: splashFullImage },
      { key: 'splash_bg_image', value: splashBgImage },
      { key: 'splash_bg_blur', value: String(splashBgBlur) },
      { key: 'splash_bg_overlay', value: String(splashBgOverlay) },
      { key: 'splash_subtitle', value: splashSubtitle },
      { key: 'splash_logo_size', value: splashLogoSize },
      { key: 'login_bg_image', value: loginBgImage },
      { key: 'login_bg_blur', value: String(loginBgBlur) },
      { key: 'login_bg_overlay', value: String(loginBgOverlay) },
      { key: 'login_title', value: loginTitle },
      { key: 'login_subtitle', value: loginSubtitle },
      { key: 'register_title', value: registerTitle },
      { key: 'register_subtitle', value: registerSubtitle },
      { key: 'welcome_title', value: welcomeTitle },
      { key: 'welcome_subtitle', value: welcomeSubtitle },
      { key: 'admin_login_title', value: adminLoginTitle },
      { key: 'admin_login_subtitle', value: adminLoginSubtitle },
      { key: 'admin_login_style', value: adminLoginStyle },

      // Tablón y Operación
      { key: 'announcement_active', value: String(announcementActive) },
      { key: 'announcement_badge', value: announcementBadge },
      { key: 'announcement_title', value: announcementTitle },
      { key: 'announcement_text', value: announcementText },
      { key: 'announcement_link', value: announcementLink },
      { key: 'announcement_link_text', value: announcementLinkText },
      { key: 'announcement_variant', value: announcementVariant },
      { key: 'announcement_duration', value: String(announcementDuration) },
      { key: 'announcement_auto_close', value: String(announcementAutoClose) },
      { key: 'current_account_enabled', value: String(currentAccountEnabled) },
      { key: 'require_login_to_book', value: String(formData.get("requireLoginToBook") === "on") },
      { key: 'smtp_host', value: ((formData.get("smtpHost") as string) || "").trim() },
      { key: 'smtp_port', value: ((formData.get("smtpPort") as string) || "465").trim() },
      { key: 'smtp_user', value: ((formData.get("smtpUser") as string) || "").trim() },
      { key: 'smtp_from', value: ((formData.get("smtpFrom") as string) || "").trim() },
    ];

    const smtpPass = ((formData.get("smtpPass") as string) || "").trim();
    if (smtpPass) {
      customEntries.push({ key: 'smtp_pass', value: smtpPass });
    }

    const resendApiKey = ((formData.get("resendApiKey") as string) || "").trim();
    if (resendApiKey && !resendApiKey.startsWith('••••')) {
      customEntries.push({ key: 'resend_api_key', value: resendApiKey });
    }

    for (const entry of customEntries) {
      const updated = await prisma.setting.updateMany({
        where: { key: entry.key },
        data: { value: entry.value },
      });
      if (updated.count === 0) {
        await prisma.setting.create({
          data: {
            key: entry.key,
            value: entry.value,
          },
        });
      }
    }

    revalidatePath("/admin/settings");
    revalidatePath("/admin");
    revalidatePath("/admin/m");
    revalidatePath("/login");
    revalidatePath("/login-usuario");
    revalidatePath("/registro");
    revalidatePath("/recuperar-clave");
    revalidatePath("/manifest.webmanifest");
    revalidatePath("/mis-turnos");
    revalidatePath("/perfil");
    revalidatePath("/ranking");
    revalidatePath("/torneos");
    revalidatePath("/clases");
    revalidatePath("/");
    return { success: true };

  } catch (error) {
    console.error("Error updating settings:", error);
    return { success: false, error: 'Ocurrió un error al guardar la configuración.' };
  }
}

export async function sendTestEmailAction(targetEmail: string) {
  try {
    await requireAdmin();
    const cleanEmail = (targetEmail || "").trim();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      return { success: false, error: "Ingresá un correo electrónico válido para la prueba." };
    }

    const settings = await prisma.systemSetting.findFirst({
      where: { id: 1 },
      select: { clubName: true, sportEmoji: true },
    });
    const clubName = settings?.clubName || "Tu Club";
    const emoji = settings?.sportEmoji && settings.sportEmoji !== "?" ? settings.sportEmoji : "🎾";

    const res = await sendEmail({
      to: cleanEmail,
      subject: `${emoji} Prueba de Envío de Correo - ${clubName}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px;">
          <div style="text-align: center; margin-bottom: 20px;">
            <h1 style="color: #0f172a; font-size: 22px; font-weight: 800; margin: 0;">${emoji} ${clubName}</h1>
            <p style="color: #10b981; font-weight: 700; font-size: 14px; margin-top: 4px;">¡Prueba de correo exitosa!</p>
          </div>
          <p style="color: #334155; font-size: 14px; line-height: 1.6;">
            Este mensaje confirma que el servicio de correo electrónico (SMTP / Resend) está correctamente configurado y funcionando en <strong>${clubName}</strong>.
          </p>
          <p style="color: #64748b; font-size: 13px; line-height: 1.5;">
            Los correos de recuperación de contraseña y notificaciones ahora llegarán sin inconvenientes a las casillas de tus jugadores.
          </p>
          <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 20px 0;" />
          <p style="color: #94a3b8; font-size: 11px; text-align: center; margin: 0;">
            Enviado desde el Panel de Administración de ${clubName}
          </p>
        </div>
      `,
    });

    return res;
  } catch (err: any) {
    console.error("Error en sendTestEmailAction:", err);
    return { success: false, error: err.message || "Error al enviar el correo de prueba." };
  }
}
