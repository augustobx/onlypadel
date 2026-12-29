import type { Metadata } from 'next';
import { getTenantBranding } from '@/lib/branding';
import AdminLoginClient from './AdminLoginClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getTenantBranding();
  return {
    title: `${branding.adminLoginTitle} | Panel de Administración`,
    description: branding.adminLoginSubtitle,
  };
}

export default async function LoginPage() {
  const branding = await getTenantBranding();
  return <AdminLoginClient branding={branding} />;
}
