import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PUBLIC_ADMIN_PATHS = new Set([
  '/admin/login',
  '/admin/manifest.webmanifest',
  '/admin/sw.js',
]);

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Permitir login admin, manifest PWA y service worker admin sin cookie de sesión
  if (PUBLIC_ADMIN_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  // Interceptar el resto de rutas /admin
  if (pathname.startsWith('/admin')) {
    const authCookie = request.cookies.get('onlypadel_admin_session');

    // Redirigir a /admin/login para mantenerse 100% dentro del scope PWA /admin/
    if (!authCookie) {
      return NextResponse.redirect(new URL('/admin/login', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*'],
};
