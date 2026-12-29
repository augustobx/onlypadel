import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { sendTestAdminPush } from '@/lib/push';

export async function POST(req: Request) {
  try {
    const session = await requireAdmin();
    const body = await req.json().catch(() => ({}));
    const endpoint = typeof body?.endpoint === 'string' && body.endpoint.trim() ? body.endpoint.trim() : undefined;

    const result = await sendTestAdminPush(session.userId, endpoint);
    if (result.sent === 0) {
      return NextResponse.json(
        { success: false, error: result.error || 'No se pudo enviar la notificación de prueba.' },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true, sent: result.sent });
  } catch (error) {
    const status = error instanceof Error && error.message === 'UNAUTHORIZED' ? 401 : 500;
    return NextResponse.json(
      { success: false, error: status === 401 ? 'Unauthorized' : 'Error al enviar notificación de prueba' },
      { status }
    );
  }
}
