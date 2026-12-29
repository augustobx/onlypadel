'use client';

import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const PUBLIC_VAPID_FALLBACK = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function useAdminPwa() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [swRegistration, setSwRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [pushSupported, setPushSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [deviceCount, setDeviceCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);

  const checkSubscriptionStatus = useCallback(async (reg: ServiceWorkerRegistration) => {
    try {
      const sub = await reg.pushManager.getSubscription();
      const url = sub
        ? `/api/push/subscribe?endpoint=${encodeURIComponent(sub.endpoint)}`
        : '/api/push/subscribe';
      const response = await fetch(url, { cache: 'no-store' }).catch(() => null);
      if (response?.ok) {
        const data = await response.json();
        setIsSubscribed(Boolean(sub && data?.subscribed));
        if (typeof data?.deviceCount === 'number') setDeviceCount(data.deviceCount);
      } else {
        setIsSubscribed(false);
      }
    } catch {
      setIsSubscribed(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Garantizar que el documento actual apunte EXCLUSIVAMENTE al manifest del Panel Admin
    // (evita que una navegación cliente desde / o /login deje el manifest de usuarios).
    const manifestLinks = Array.from(document.querySelectorAll('link[rel="manifest"]')) as HTMLLinkElement[];
    let hasAdminManifest = false;
    for (const link of manifestLinks) {
      if (link.getAttribute('href') === '/admin/manifest.webmanifest') {
        hasAdminManifest = true;
      } else {
        link.remove();
      }
    }
    if (!hasAdminManifest) {
      const link = document.createElement('link');
      link.rel = 'manifest';
      link.href = '/admin/manifest.webmanifest';
      document.head.appendChild(link);
    }

    const ua = window.navigator.userAgent || '';
    const iosDevice = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
    setIsIos(iosDevice);

    const checkStandalone = () => {
      const standalone =
        window.matchMedia?.('(display-mode: standalone)').matches ||
        Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
      setIsStandalone(standalone);
    };
    checkStandalone();

    const mql = window.matchMedia?.('(display-mode: standalone)');
    mql?.addEventListener?.('change', checkStandalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setFeedback({ type: 'ok', text: '¡App Admin instalada! Ahora podés activar las notificaciones.' });
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    const hasNotif = 'Notification' in window;
    const hasSw = 'serviceWorker' in navigator;
    const hasPush = 'PushManager' in window;
    setPushSupported(hasNotif && hasSw && hasPush);
    setPermission(hasNotif ? Notification.permission : 'unsupported');

    if (hasSw) {
      navigator.serviceWorker
        .register('/admin/sw.js', { scope: '/admin/' })
        .then(async (reg) => {
          setSwRegistration(reg);
          if (hasPush) {
            await checkSubscriptionStatus(reg);
          }
          setLoading(false);
        })
        .catch((err) => {
          console.error('Admin SW registration failed:', err);
          setLoading(false);
        });
    } else {
      setLoading(false);
    }

    return () => {
      mql?.removeEventListener?.('change', checkStandalone);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [checkSubscriptionStatus]);

  const installApp = useCallback(async () => {
    if (!deferredPrompt) return false;
    setActionBusy(true);
    setFeedback(null);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
        setFeedback({ type: 'ok', text: 'Instalando App Admin en tu dispositivo...' });
        setActionBusy(false);
        return true;
      }
      setActionBusy(false);
      return false;
    } catch {
      setActionBusy(false);
      return false;
    }
  }, [deferredPrompt]);

  const subscribePush = useCallback(async () => {
    setFeedback(null);

    if (isIos && !isStandalone) {
      setFeedback({
        type: 'info',
        text: 'En iPhone/iPad primero instalá la app con Compartir → "Añadir a pantalla de inicio" y abrila desde el ícono para activar notificaciones.',
      });
      return false;
    }

    if (!pushSupported) {
      setFeedback({
        type: 'err',
        text: 'Este navegador no soporta notificaciones Push.',
      });
      return false;
    }

    setActionBusy(true);
    try {
      const reg =
        swRegistration ||
        (await navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' }));
      setSwRegistration(reg);

      let key = PUBLIC_VAPID_FALLBACK;
      if (!key) {
        const keyRes = await fetch('/api/push/public-key', { cache: 'no-store' })
          .then((r) => r.json())
          .catch(() => null);
        if (keyRes?.publicKey) key = keyRes.publicKey;
      }

      if (!key) {
        setFeedback({ type: 'err', text: 'No se pudo obtener la clave VAPID del servidor.' });
        setActionBusy(false);
        return false;
      }

      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') {
        setFeedback({
          type: 'err',
          text: 'Permiso denegado. Habilitá las notificaciones en la configuración del navegador o del teléfono.',
        });
        setActionBusy(false);
        return false;
      }

      // Si existía una suscripción previa con otra clave, limpiarla primero
      const existing = await reg.pushManager.getSubscription();
      let subscription = existing;
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(key),
        });
      }

      const saveRes = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription }),
      });

      if (!saveRes.ok) {
        // Si falló por clave vencida, reintentar renovando suscripción
        if (existing) {
          await existing.unsubscribe().catch(() => {});
          const fresh = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(key),
          });
          const retry = await fetch('/api/push/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ subscription: fresh }),
          });
          if (!retry.ok) throw new Error('SAVE_FAILED');
          const retryData = await retry.json().catch(() => ({}));
          if (typeof retryData?.deviceCount === 'number') setDeviceCount(retryData.deviceCount);
        } else {
          throw new Error('SAVE_FAILED');
        }
      } else {
        const saveData = await saveRes.json().catch(() => ({}));
        if (typeof saveData?.deviceCount === 'number') setDeviceCount(saveData.deviceCount);
      }

      setIsSubscribed(true);
      setFeedback({
        type: 'ok',
        text: '¡Notificaciones activadas en este dispositivo! Podés enviar una prueba abajo.',
      });
      setActionBusy(false);
      return true;
    } catch (error) {
      console.error('Error subscribing admin push:', error);
      setFeedback({
        type: 'err',
        text: 'No se pudieron activar las notificaciones. Recargá la app e intentá de nuevo.',
      });
      setActionBusy(false);
      return false;
    }
  }, [isIos, isStandalone, pushSupported, swRegistration]);

  const unsubscribePush = useCallback(async () => {
    setActionBusy(true);
    setFeedback(null);
    try {
      const reg =
        swRegistration ||
        (await navigator.serviceWorker.getRegistration('/admin/')) ||
        (await navigator.serviceWorker.ready);
      const subscription = await reg.pushManager.getSubscription();
      if (subscription) {
        await fetch('/api/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setIsSubscribed(false);
      setDeviceCount((prev) => Math.max(0, prev - 1));
      setFeedback({ type: 'info', text: 'Notificaciones desactivadas en este dispositivo.' });
    } catch (error) {
      console.error('Error unsubscribing admin push:', error);
      setFeedback({ type: 'err', text: 'Error al desactivar las notificaciones.' });
    }
    setActionBusy(false);
  }, [swRegistration]);

  const sendTestPush = useCallback(async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const reg =
        swRegistration ||
        (await navigator.serviceWorker.getRegistration('/admin/')) ||
        (await navigator.serviceWorker.ready);
      const sub = await reg.pushManager.getSubscription();
      const res = await fetch('/api/push/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub?.endpoint }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setFeedback({ type: 'ok', text: 'Notificación de prueba enviada. Revisá la barra de avisos.' });
      } else {
        setFeedback({ type: 'err', text: data.error || 'No se pudo enviar la prueba.' });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error de conexión al enviar la prueba.' });
    }
    setTesting(false);
  }, [swRegistration]);

  return {
    canNativeInstall: Boolean(deferredPrompt),
    isStandalone,
    isIos,
    pushSupported,
    permission,
    isSubscribed,
    deviceCount,
    loading,
    actionBusy,
    testing,
    feedback,
    setFeedback,
    installApp,
    subscribePush,
    unsubscribePush,
    sendTestPush,
  };
}
