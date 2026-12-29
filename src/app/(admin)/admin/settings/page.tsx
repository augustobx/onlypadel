import { prisma } from "@/lib/prisma";
import { BRANDING_SETTING_KEYS, buildBrandingFromRecords } from "@/lib/branding";
import { getAdminPasskeys } from "@/actions/admin-passkey-auth";
import AdminPasskeyManager from "@/components/admin/AdminPasskeyManager";
import SettingsForm from "./SettingsForm";

const OPERATIONAL_KEYS = [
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
  'smtp_from',
  'resend_api_key',
] as const;

export default async function SettingsPage() {
  let settings = await prisma.systemSetting.findFirst({ where: { id: 1 } });

  if (!settings) {
    settings = await prisma.systemSetting.create({
      data: {
        clubName: "Mi Club de Pádel", topbarName: "Mi Club", contactPhone: "", courtPhone: "", apiPhone: "", mpAccessToken: "", reservationFee: 0,
        sportEmoji: "🎾", theme: "light", pwaEnabled: true, autoWhatsapp: false,
        requireDeposit: true, reservationsEnabled: true, whatsappReservations: true,
        splashLogo: "", splashName: "Mi Club de Pádel", splashDuration: 1500,
        bubbleActive: false, bubbleText: "¡Bienvenidos!", bubbleDuration: 3000, bubbleColor: "#10b981",
      },
    });
  }

  const [customSettings, adminPasskeys] = await Promise.all([
    prisma.setting.findMany({
      where: {
        key: { in: [...BRANDING_SETTING_KEYS, ...OPERATIONAL_KEYS] },
      },
    }),
    getAdminPasskeys(),
  ]);
  const customMap = Object.fromEntries(customSettings.map((s) => [s.key, s.value]));
  const branding = buildBrandingFromRecords(settings, customMap);

  const enrichedSettings = {
    ...settings,
    ...branding,
    announcementActive: customMap['announcement_active'] !== undefined ? customMap['announcement_active'] === 'true' : (settings.bubbleActive ?? false),
    announcementBadge: customMap['announcement_badge'] || 'COMUNICADO',
    announcementTitle: customMap['announcement_title'] || '',
    announcementText: customMap['announcement_text'] || settings.bubbleText || '',
    announcementLink: customMap['announcement_link'] || '',
    announcementLinkText: customMap['announcement_link_text'] || 'Ver más',
    announcementVariant: customMap['announcement_variant'] || 'theme',
    announcementDuration: customMap['announcement_duration'] !== undefined ? Number(customMap['announcement_duration']) || 5 : 5,
    announcementAutoClose: customMap['announcement_auto_close'] !== undefined ? customMap['announcement_auto_close'] === 'true' : true,
    currentAccountEnabled: customMap['current_account_enabled'] !== 'false',
    requireLoginToBook: customMap['require_login_to_book'] === 'true',
    smtpHost: customMap['smtp_host'] || '',
    smtpPort: customMap['smtp_port'] || '465',
    smtpUser: customMap['smtp_user'] || '',
    smtpFrom: customMap['smtp_from'] || '',
    resendApiKey: customMap['resend_api_key'] ? '••••••••' : '',
    mpAccessToken: '',
    whatsappPhoneId: '',
    whatsappToken: '',
    whatsappVerifyToken: '',
  };

  return (
    <div className="max-w-6xl mx-auto p-2 md:p-6 space-y-6 animate-in fade-in duration-300">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
          Configuración & Personalización Total
        </h1>
        <p className="text-xs md:text-sm font-medium text-slate-500 dark:text-slate-400 mt-1">
          Personalizá el 100% de tu club: nombres, logos, splash, fondos desenfocados, login, colores, módulos y pagos.
        </p>
      </div>

      <SettingsForm settings={enrichedSettings} />

      <div className="pt-2">
        <AdminPasskeyManager initialPasskeys={adminPasskeys} />
      </div>
    </div>
  );
}
