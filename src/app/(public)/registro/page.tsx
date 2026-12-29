import type { Metadata } from 'next';
import { getTenantBranding } from '@/lib/branding';
import RegistroClient from './RegistroClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getTenantBranding();
  return {
    title: `Registro | ${branding.clubName}`,
    description: branding.registerSubtitle,
  };
}

export default async function RegistroPage() {
  const branding = await getTenantBranding();
  return <RegistroClient branding={branding} />;
}
