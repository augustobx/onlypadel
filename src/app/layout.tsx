export const dynamic = 'force-dynamic';

import type { Metadata } from "next";
import { Geist, Geist_Mono, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import '@/app/globals.css';
import ConnectivityStatus from '@/components/ConnectivityStatus';
import PasskeyEnrollmentPrompt from '@/components/PasskeyEnrollmentPrompt';
import AutoPasswordChangePrompt from '@/components/AutoPasswordChangePrompt';
import { getTenantBranding } from '@/lib/branding';
import { buildThemeCssVars } from '@/lib/color';

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["500", "700", "800"],
});

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getTenantBranding();
  const iconUrl = branding.pwaIconUrl || branding.clubLogo || '/favicon.ico';

  return {
    title: branding.seoTitle,
    description: branding.seoDescription,
    manifest: "/manifest.webmanifest",
    icons: {
      icon: iconUrl,
      apple: iconUrl,
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const branding = await getTenantBranding();
  const cssVars = buildThemeCssVars(branding.theme, branding.primaryColor, branding.secondaryColor);

  return (
    <html
      lang="es"
      suppressHydrationWarning
      data-theme={branding.theme}
      data-app-style={branding.appStyle}
      className={`${geistSans.variable} ${geistMono.variable} ${plusJakarta.variable} ${jetbrainsMono.variable} ${branding.themeClass} h-full antialiased`}
      style={cssVars as React.CSSProperties}
    >
      <body className="min-h-full flex flex-col bg-[var(--background,#f8fafc)] text-[var(--foreground,#0f172a)]">
        <ConnectivityStatus />
        <AutoPasswordChangePrompt clubName={branding.clubName} />
        <PasskeyEnrollmentPrompt clubName={branding.clubName} />
        {children}
      </body>
    </html>
  );
}
