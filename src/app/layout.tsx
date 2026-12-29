export const dynamic = 'force-dynamic';

import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import '@/app/globals.css';
import ConnectivityStatus from '@/components/ConnectivityStatus';
import PasskeyEnrollmentPrompt from '@/components/PasskeyEnrollmentPrompt';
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
      className={`${geistSans.variable} ${geistMono.variable} ${branding.themeClass} h-full antialiased`}
      style={cssVars as React.CSSProperties}
    >
      <body className="min-h-full flex flex-col bg-[var(--background,#f8fafc)] text-[var(--foreground,#0f172a)]">
        <ConnectivityStatus />
        <PasskeyEnrollmentPrompt clubName={branding.clubName} />
        {children}
      </body>
    </html>
  );
}
