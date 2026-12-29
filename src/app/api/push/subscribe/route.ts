import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/admin-auth';

export async function GET(req: Request) {
  try {
    const session = await requireAdmin();
    const endpoint = new URL(req.url).searchParams.get('endpoint');

    const [deviceCount, matched] = await Promise.all([
      prisma.pushSubscription.count({
        where: {
          user: { role: 'ADMIN', isActive: true },
        },
      }),
      endpoint
        ? prisma.pushSubscription.count({
            where: {
              userId: session.userId,
              endpoint,
            },
          })
        : Promise.resolve(0),
    ]);

    return NextResponse.json({ subscribed: matched > 0, deviceCount });
  } catch (error) {
    const status = error instanceof Error && error.message === 'UNAUTHORIZED' ? 401 : 500;
    return NextResponse.json({ error: status === 401 ? 'Unauthorized' : 'Internal server error' }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const data = await req.json();
    const { subscription } = data;
    const session = await requireAdmin();

    if (!subscription || !subscription.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    await prisma.pushSubscription.deleteMany({ where: { endpoint: subscription.endpoint } });
    await prisma.pushSubscription.create({
      data: {
        userId: session.userId,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      }
    });

    const deviceCount = await prisma.pushSubscription.count({
      where: { user: { role: 'ADMIN', isActive: true } },
    });

    return NextResponse.json({ success: true, deviceCount });
  } catch (error) {
    console.error('Error saving push subscription:', error);
    const status = error instanceof Error && error.message === 'UNAUTHORIZED' ? 401 : 500;
    return NextResponse.json({ error: status === 401 ? 'Unauthorized' : 'Internal server error' }, { status });
  }
}
