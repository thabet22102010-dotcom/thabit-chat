import { getApp } from 'firebase/app';
import { getMessaging, getToken, isSupported, onMessage, type MessagePayload } from 'firebase/messaging';
import { saveFcmToken } from './chatService';

const FCM_SW_URL = '/firebase-messaging-sw.js';
const FCM_SW_SCOPE = '/firebase-cloud-messaging-push-scope';

let fcmRegPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export async function ensureMessagingServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (!fcmRegPromise) {
    fcmRegPromise = (async () => {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          registrations
            .filter((reg) => {
              const scriptUrl =
                reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || '';
              return (
                scriptUrl.includes('firebase-messaging-sw.js') &&
                !reg.scope.endsWith(FCM_SW_SCOPE) &&
                !reg.scope.endsWith(`${FCM_SW_SCOPE}/`)
              );
            })
            .map((reg) => reg.unregister().catch(() => false))
        );
        return await navigator.serviceWorker.register(FCM_SW_URL, { scope: FCM_SW_SCOPE });
      } catch {
        return null;
      }
    })();
  }
  return fcmRegPromise;
}

export interface FcmRegistrationResult {
  permission: NotificationPermission;
  token: string | null;
  supported: boolean;
  reason?: string;
}

export async function registerFcmForUser(uid: string): Promise<FcmRegistrationResult> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return { permission: 'denied', token: null, supported: false, reason: 'المتصفح لا يدعم الإشعارات.' };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    return {
      permission,
      token: null,
      supported: true,
      reason: 'تم رفض إذن الإشعارات في المتصفح.',
    };
  }

  const supported = await isSupported().catch(() => false);
  const swReg = await ensureMessagingServiceWorker();

  if (!supported) {
    return {
      permission,
      token: null,
      supported: false,
      reason: 'تم تفعيل إشعارات المتصفح المحلية (FCM غير مدعوم على هذا المتصفح).',
    };
  }

  try {
    const app = getApp();
    const messaging = getMessaging(app);
    const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim() || undefined;
    const token = await getToken(messaging, {
      ...(vapidKey ? { vapidKey } : {}),
      ...(swReg ? { serviceWorkerRegistration: swReg } : {}),
    });

    if (token) {
      await saveFcmToken({ uid, token });
      return { permission, token, supported: true };
    }
    return {
      permission,
      token: null,
      supported: true,
      reason: 'تم منح إذن الإشعارات بنجاح.',
    };
  } catch {
    return {
      permission,
      token: null,
      supported: true,
      reason: 'تم تفعيل إشعارات المتصفح (لإشعارات الخلفية البعيدة يُضاف مفتاح VAPID في الإعدادات البيئية).',
    };
  }
}

export async function subscribeForegroundFcm(
  onPayload: (payload: MessagePayload) => void
): Promise<() => void> {
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => {};
  try {
    const messaging = getMessaging(getApp());
    return onMessage(messaging, onPayload);
  } catch {
    return () => {};
  }
}

export async function showNativeCallNotification(params: {
  title: string;
  body: string;
  callId?: string;
  tag?: string;
  onClick?: () => void;
}): Promise<void> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;

  const targetUrl = params.callId ? `/?call=${encodeURIComponent(params.callId)}` : '/';
  try {
    const swReg = await ensureMessagingServiceWorker();
    if (swReg && 'showNotification' in swReg) {
      await swReg.showNotification(params.title, {
        body: params.body,
        icon: '/pwa-192x192.png?v=2',
        badge: '/pwa-192x192.png?v=2',
        tag: params.tag || (params.callId ? `call_${params.callId}` : 'thabet_chat_notif'),
        requireInteraction: Boolean(params.callId),
        data: { url: targetUrl, callId: params.callId || '' },
      });
      return;
    }
  } catch {
    // Fallback to Notification API
  }

  try {
    const n = new Notification(params.title, {
      body: params.body,
      icon: '/pwa-192x192.png?v=2',
      tag: params.tag,
    });
    n.onclick = () => {
      window.focus();
      params.onClick?.();
      n.close();
    };
  } catch {
    // Ignore unsupported constructors
  }
}

export async function closeNativeCallNotifications(callId?: string): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations.map(async (reg) => {
        if (!('getNotifications' in reg)) return;
        const notifs = await reg.getNotifications(
          callId ? { tag: `call_${callId}` } : undefined
        );
        notifs.forEach((n) => {
          const dataCallId = (n.data as { callId?: string } | undefined)?.callId;
          if (!callId || n.tag === `call_${callId}` || dataCallId === callId) {
            n.close();
          }
        });
      })
    );
  } catch {
    // Ignore unsupported SW getNotifications
  }
}
