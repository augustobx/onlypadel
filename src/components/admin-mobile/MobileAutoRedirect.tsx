'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';

/**
 * Redirige automáticamente al panel exclusivo de celulares (/admin/m)
 * solo cuando el administrador entra en pantalla móvil (<768px) a /admin/dashboard
 * y no eligió explícitamente ver la versión de escritorio.
 * En escritorio (>=768px) no hace absolutamente nada.
 */
export default function MobileAutoRedirect() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.innerWidth >= 768) return;
    if (pathname !== '/admin/dashboard') return;
    if (window.sessionStorage.getItem('onlypadel_admin_view') === 'desktop') return;

    router.replace('/admin/m');
  }, [pathname, router]);

  return null;
}
