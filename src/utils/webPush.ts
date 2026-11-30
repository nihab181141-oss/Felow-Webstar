import {
  deletePushSubscriptionFromFirestore,
  getCurrentUserIdToken,
  savePushSubscriptionInFirestore
} from '../services/firebase';
import {
  requestBrowserNotificationPermission,
  showBrowserNotification
} from './notifications';
import { registerPWA } from './pwaRegister';

export interface WebPushStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  isSubscribed: boolean;
  mode: 'push' | 'browser' | 'off';
  endpoint: string | null;
  serverConfigured: boolean;
  publicKey: string | null;
  unsupportedReason?: string;
}

export interface WebPushActionResult {
  ok: boolean;
  mode?: 'push' | 'browser';
  message: string;
  permission?: NotificationPermission | 'unsupported';
}

const PUSH_PREF_STORAGE_PREFIX = 'felow_push_pref_';
const LEGACY_ALERTS_STORAGE_PREFIX = 'felow_browser_alerts_';
const DEVICE_FALLBACK_KEY = 'felow_push_pref_device';

type StoredPushPref = 'on' | 'off' | null;

function readStoredPushPref(uid?: string): StoredPushPref {
  if (typeof window === 'undefined') return null;
  try {
    if (uid) {
      const explicit = window.localStorage.getItem(`${PUSH_PREF_STORAGE_PREFIX}${uid}`);
      if (explicit === 'on' || explicit === 'off') return explicit;
      if (window.localStorage.getItem(`${LEGACY_ALERTS_STORAGE_PREFIX}${uid}`) === '1') {
        return 'on';
      }
    }
    const devPref = window.localStorage.getItem(DEVICE_FALLBACK_KEY);
    if (devPref === 'on' || devPref === 'off') return devPref;
    return null;
  } catch {
    return null;
  }
}

function writeStoredPushPref(uid: string | undefined, enabled: boolean): void {
  if (typeof window === 'undefined') return;
  const val = enabled ? 'on' : 'off';
  try {
    if (uid) {
      window.localStorage.setItem(`${PUSH_PREF_STORAGE_PREFIX}${uid}`, val);
      window.localStorage.removeItem(`${LEGACY_ALERTS_STORAGE_PREFIX}${uid}`);
    }
    window.localStorage.setItem(DEVICE_FALLBACK_KEY, val);
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const clean = base64String.trim();
  const padding = '='.repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buf: ArrayBuffer | null): string | null {
  if (!buf) return null;
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function fetchJsonSafely<T>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<{ status: number; data: T | null; isJson: boolean }> {
  const res = await fetch(input, init);
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return { status: res.status, data: null, isJson: false };
  }
  const data = (await res.json()) as T;
  return { status: res.status, data, isJson: true };
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isBrowserNotificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

function isIosNonStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
  if (!isIos) return false;
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return !standalone;
}

export async function getVapidServerConfig(): Promise<{
  configured: boolean;
  publicKey: string | null;
  endpointReachable: boolean;
}> {
  const clientEnvPublicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY || '').trim();
  try {
    const { status, data, isJson } = await fetchJsonSafely<{
      configured?: boolean;
      publicKey?: string | null;
    }>('/api/push/config', { method: 'GET', cache: 'no-store' });

    if (!isJson || !data) {
      return {
        configured: Boolean(clientEnvPublicKey),
        publicKey: clientEnvPublicKey || null,
        endpointReachable: false
      };
    }

    return {
      configured: Boolean(status === 200 && data.configured),
      publicKey: (data.publicKey || clientEnvPublicKey || '').trim() || null,
      endpointReachable: true
    };
  } catch (err) {
    console.warn('[PushDebug] /api/push/config lookup failed, using local config:', err);
    return {
      configured: Boolean(clientEnvPublicKey),
      publicKey: clientEnvPublicKey || null,
      endpointReachable: false
    };
  }
}

async function getReadyServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service Worker API not available');
  }
  registerPWA();

  const existing = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  if (existing && (existing.active || existing.waiting || existing.installing)) {
    return existing;
  }

  let registered: ServiceWorkerRegistration | undefined;
  try {
    registered = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch (err) {
    console.warn('[PushDebug] Explicit /sw.js registration fallback failed:', err);
  }

  const readyWithTimeout = Promise.race<ServiceWorkerRegistration>([
    navigator.serviceWorker.ready,
    new Promise<ServiceWorkerRegistration>((_, reject) =>
      window.setTimeout(() => reject(new Error('Service worker readiness timed out')), 5000)
    )
  ]);

  try {
    return await readyWithTimeout;
  } catch (err) {
    if (registered) return registered;
    throw err;
  }
}

function serializeSubscription(
  sub: PushSubscription
): { endpoint: string; keys: { p256dh: string; auth: string } } | null {
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    return null;
  }
  return {
    endpoint: json.endpoint,
    keys: {
      p256dh: json.keys.p256dh,
      auth: json.keys.auth
    }
  };
}

export async function getWebPushStatus(uid?: string): Promise<WebPushStatus> {
  const iosNeedsHomeScreen = isIosNonStandalone();
  if (!isBrowserNotificationsSupported()) {
    return {
      supported: false,
      permission: 'unsupported',
      isSubscribed: false,
      mode: 'off',
      endpoint: null,
      serverConfigured: false,
      publicKey: null,
      unsupportedReason: iosNeedsHomeScreen
        ? 'On iPhone/iPad, tap Share -> Add to Home Screen to enable push alerts.'
        : 'This browser does not support desktop or mobile notifications.'
    };
  }

  const pushCapable = isWebPushSupported();
  const [config, existingReg] = await Promise.all([
    getVapidServerConfig(),
    pushCapable ? navigator.serviceWorker.getRegistration().catch(() => undefined) : Promise.resolve(undefined)
  ]);

  let currentSub: PushSubscription | null = null;
  if (existingReg && 'pushManager' in existingReg) {
    try {
      currentSub = await existingReg.pushManager.getSubscription();
    } catch (err) {
      console.warn('[PushDebug] Failed to inspect existing PushSubscription:', err);
    }
  }

  const permission = Notification.permission;
  const storedPref = readStoredPushPref(uid);

  // Explicit 'off' preference strictly wins across reloads so OFF stays OFF
  if (storedPref === 'off' || permission !== 'granted') {
    return {
      supported: true,
      permission,
      isSubscribed: false,
      mode: 'off',
      endpoint: currentSub?.endpoint || null,
      serverConfigured: config.configured,
      publicKey: config.publicKey
    };
  }

  const browserAlertsActive = storedPref === 'on' && permission === 'granted';
  const mode: 'push' | 'browser' | 'off' = currentSub
    ? 'push'
    : browserAlertsActive
      ? 'browser'
      : 'off';

  return {
    supported: true,
    permission,
    isSubscribed: Boolean(currentSub) || browserAlertsActive,
    mode,
    endpoint: currentSub?.endpoint || null,
    serverConfigured: config.configured,
    publicKey: config.publicKey
  };
}

export async function subscribeToWebPush(uid: string): Promise<WebPushActionResult> {
  console.info('[PushDebug] Starting subscribeToWebPush flow...');
  if (!uid) {
    return { ok: false, message: 'Please sign in first to enable notifications.' };
  }

  if (!isBrowserNotificationsSupported()) {
    const iosHint = isIosNonStandalone()
      ? 'On iPhone/iPad, add FeLoW WebStaR to your Home Screen to enable notifications.'
      : 'Notifications are not supported in this browser.';
    console.warn('[PushDebug] Browser does not support Notification API');
    return {
      ok: false,
      permission: 'unsupported',
      message: iosHint
    };
  }

  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    console.warn('[PushDebug] Insecure context blocked notifications');
    return {
      ok: false,
      permission: Notification.permission,
      message: 'Notifications require a secure HTTPS connection.'
    };
  }

  const permission = await requestBrowserNotificationPermission();
  console.info('[PushDebug] Permission result:', permission);
  if (permission !== 'granted') {
    writeStoredPushPref(uid, false);
    return {
      ok: false,
      permission,
      message:
        permission === 'denied'
          ? 'Permission blocked, please allow notifications from your browser site settings.'
          : 'Notification permission prompt was dismissed.'
    };
  }

  // Persist user preference ON immediately after granted permission
  writeStoredPushPref(uid, true);

  const serverConfig = await getVapidServerConfig();
  console.info('[PushDebug] Server VAPID config:', {
    configured: serverConfig.configured,
    hasPublicKey: Boolean(serverConfig.publicKey),
    endpointReachable: serverConfig.endpointReachable
  });

  if (!serverConfig.publicKey || !isWebPushSupported()) {
    console.info('[PushDebug] Activated browser & in-app alerts (no VAPID key required).');
    return {
      ok: true,
      mode: 'browser',
      permission: 'granted',
      message: 'Notifications turned on'
    };
  }

  let reg: ServiceWorkerRegistration;
  try {
    reg = await getReadyServiceWorkerRegistration();
    console.info('[PushDebug] Service Worker ready:', reg.scope);
  } catch (err) {
    console.warn('[PushDebug] Service Worker unavailable, falling back to browser alerts:', err);
    return {
      ok: true,
      mode: 'browser',
      permission: 'granted',
      message: 'Notifications turned on'
    };
  }

  try {
    let subscription = await reg.pushManager.getSubscription();
    const expectedKey = serverConfig.publicKey;

    // Handle stale / mismatched VAPID applicationServerKey subscriptions cleanly
    if (subscription) {
      const existingAppKey = arrayBufferToBase64Url(subscription.options?.applicationServerKey || null);
      if (existingAppKey && existingAppKey !== expectedKey.replace(/=+$/g, '')) {
        console.info('[PushDebug] Replacing push subscription due to rotated VAPID key...');
        const oldEndpoint = subscription.endpoint;
        await subscription.unsubscribe().catch(() => false);
        if (oldEndpoint) {
          await deletePushSubscriptionFromFirestore(uid, oldEndpoint).catch(() => undefined);
        }
        subscription = null;
      }
    }

    if (!subscription) {
      try {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(expectedKey)
        });
      } catch (subErr: any) {
        if (subErr?.name === 'InvalidStateError') {
          console.warn('[PushDebug] InvalidStateError during subscribe; resetting existing sub...');
          const staleSub = await reg.pushManager.getSubscription().catch(() => null);
          if (staleSub) {
            await staleSub.unsubscribe().catch(() => false);
          }
          subscription = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(expectedKey)
          });
        } else {
          throw subErr;
        }
      }
    }

    const serialized = serializeSubscription(subscription);
    if (!serialized) {
      console.warn('[PushDebug] PushSubscription serialized empty; keeping browser alert mode.');
      return {
        ok: true,
        mode: 'browser',
        permission: 'granted',
        message: 'Notifications turned on'
      };
    }

    await savePushSubscriptionInFirestore(uid, serialized);
    console.info('[PushDebug] Saved PushSubscription to Firestore.');

    try {
      const idToken = await getCurrentUserIdToken();
      if (idToken) {
        const resp = await fetchJsonSafely('/api/push/subscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`
          },
          body: JSON.stringify({ subscription: serialized })
        });
        console.info('[PushDebug] /api/push/subscribe status:', resp.status);
      }
    } catch (apiErr) {
      console.warn('[PushDebug] /api/push/subscribe verification skipped:', apiErr);
    }

    return {
      ok: true,
      mode: 'push',
      permission: 'granted',
      message: 'Notifications turned on'
    };
  } catch (err) {
    console.warn('[PushDebug] PushManager subscription failed, keeping active browser alerts:', err);
    return {
      ok: true,
      mode: 'browser',
      permission: 'granted',
      message: 'Notifications turned on'
    };
  }
}

export async function unsubscribeFromWebPush(uid: string): Promise<WebPushActionResult> {
  console.info('[PushDebug] Disabling notifications for device...');
  writeStoredPushPref(uid, false);

  if (!isWebPushSupported()) {
    return { ok: true, message: 'Notifications turned off' };
  }

  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const subscription = reg ? await reg.pushManager.getSubscription() : null;
    const endpoint = subscription?.endpoint;

    if (subscription) {
      await subscription.unsubscribe().catch((err) => {
        console.warn('[PushDebug] subscription.unsubscribe warning:', err);
      });
    }
    if (uid && endpoint) {
      await deletePushSubscriptionFromFirestore(uid, endpoint).catch((err) => {
        console.warn('[PushDebug] Firestore push delete warning:', err);
      });
    }
  } catch (err) {
    console.warn('[PushDebug] Unsubscribe cleanup warning:', err);
  }

  return { ok: true, message: 'Notifications turned off' };
}

export async function sendTestWebPush(
  title = 'FeLoW WebStaR',
  body = 'Notifications are active for your FeLoW WebStaR account.',
  url = '/dashboard',
  uid?: string
): Promise<WebPushActionResult> {
  console.info('[PushDebug] Sending test notification...');
  if (!isBrowserNotificationsSupported()) {
    return { ok: false, message: 'Notifications are not supported in this browser.' };
  }
  if (Notification.permission !== 'granted') {
    return {
      ok: false,
      message: 'Turn ON notifications first before sending a test alert.'
    };
  }

  const idToken = await getCurrentUserIdToken().catch(() => null);
  const reg = isWebPushSupported()
    ? await navigator.serviceWorker.getRegistration().catch(() => undefined)
    : undefined;
  const sub = reg ? await reg.pushManager.getSubscription().catch(() => null) : null;
  const serialized = sub ? serializeSubscription(sub) : null;

  if (idToken && serialized) {
    try {
      const { status, data, isJson } = await fetchJsonSafely<{
        ok?: boolean;
        delivered?: number;
        expiredCount?: number;
        error?: string;
      }>('/api/push/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          title,
          body,
          url,
          subscription: serialized
        })
      });

      if (isJson && data && status >= 200 && status < 300 && data.ok) {
        console.info('[PushDebug] Server Web Push delivered:', data);
        return {
          ok: true,
          mode: 'push',
          message: 'Test push notification sent!'
        };
      }

      if (isJson && data?.expiredCount && data.expiredCount > 0 && sub && uid) {
        console.warn('[PushDebug] Push subscription expired (404/410); cleaning up...');
        await sub.unsubscribe().catch(() => undefined);
        await deletePushSubscriptionFromFirestore(uid, sub.endpoint).catch(() => undefined);
      }

      console.warn('[PushDebug] /api/push/send returned non-success, falling back to local alert:', {
        status,
        error: data?.error
      });
    } catch (err) {
      console.warn('[PushDebug] /api/push/send failed, falling back to local alert:', err);
    }
  }

  const localShown = await showBrowserNotification(title, body, {
    tag: `felow-test-${Date.now()}`
  });

  if (localShown) {
    return {
      ok: true,
      mode: 'browser',
      message: 'Test notification sent!'
    };
  }

  return {
    ok: false,
    message: 'Could not trigger browser notification. Please verify site notification permissions.'
  };
}
