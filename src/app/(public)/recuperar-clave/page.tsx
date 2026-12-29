import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTenantBranding } from '@/lib/branding';
import RecuperarClaveClient from './RecuperarClaveClient';
import { Loader2 } from 'lucide-react';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getTenantBranding();
  return {
    title: `Recuperar Contraseña | ${branding.clubName}`,
    description: `Restablecé tu contraseña de acceso a ${branding.clubName}.`,
  };
}

export default async function RecuperarClavePage() {
  const branding = await getTenantBranding();
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[var(--background,#f8fafc)]">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--color-primary)]" />
        </div>
      }
    >
      <RecuperarClaveClient branding={branding} />
    </Suspense>
  );
}
