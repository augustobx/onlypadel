import { prisma } from "@/lib/prisma";
import { hasTenantFeature } from "@/lib/features";
import { getTenantBranding } from "@/lib/branding";
import { buildThemeCssVars } from "@/lib/color";
import BrandBackground from "@/components/BrandBackground";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, reservationsFeature, branding] = await Promise.all([
    prisma.systemSetting.findFirst({ where: { id: 1 } }),
    hasTenantFeature('reservations'),
    getTenantBranding(),
  ]);

  const cssVars = buildThemeCssVars(branding.theme, branding.primaryColor, branding.secondaryColor);
  const isReservationsEnabled = (settings?.reservationsEnabled ?? true) && reservationsFeature;
  const isWhatsappReservations = settings?.whatsappReservations ?? true;

  if (!isReservationsEnabled) {
    const phone = settings?.contactPhone?.replace(/\D/g, '') || "";
    const waLink = `https://wa.me/${phone}?text=Hola,%20quiero%20reservar%20un%20turno.`;

    return (
      <div
        data-theme={branding.theme}
        className={`${branding.themeClass} min-h-screen relative flex flex-col items-center justify-center bg-[var(--background,#f8fafc)] p-4`}
        style={cssVars as React.CSSProperties}
      >
        <BrandBackground
          imageUrl={branding.appBgImage}
          blurPx={branding.appBgBlur}
          overlayPercent={branding.appBgOverlay}
          fixed
        />
        <div className="relative z-10 max-w-md w-full bg-[var(--card,#ffffff)] text-[var(--card-foreground,#0f172a)] rounded-3xl shadow-2xl p-8 text-center border border-[var(--border,#e2e8f0)]">
          <h1 className="text-2xl font-black mb-2">Reservas Pausadas</h1>
          <p className="text-sm text-[var(--muted-foreground,#64748b)] mb-8">
            El sistema automático de turnos de <strong>{branding.clubName}</strong> se encuentra desactivado momentáneamente.
          </p>

          {isWhatsappReservations && phone && (
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="block w-full">
              <button className="w-full bg-[#25D366] hover:bg-[#1ebd5a] text-white font-semibold py-4 px-6 rounded-xl transition-colors flex items-center justify-center gap-3">
                Reservar por WhatsApp
              </button>
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-theme={branding.theme}
      className={`${branding.themeClass} min-h-screen relative bg-[var(--background,#f8fafc)] text-[var(--foreground,#0f172a)]`}
      style={cssVars as React.CSSProperties}
    >
      {children}
    </div>
  );
}
