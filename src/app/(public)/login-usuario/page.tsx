import type { Metadata } from 'next';
import { getTenantBranding } from '@/lib/branding';
import LoginUsuarioClient from './LoginUsuarioClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getTenantBranding();
  return {
    title: `Iniciar Sesión | ${branding.clubName}`,
    description: branding.loginSubtitle,
  };
}

export default async function LoginUsuarioPage() {
  const branding = await getTenantBranding();
  return <LoginUsuarioClient branding={branding} />;
}
