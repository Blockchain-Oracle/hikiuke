'use client';

import { BellOff, BellRing } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/web-api';

type AlertState = 'checking' | 'unsupported' | 'blocked' | 'off' | 'on';

const SERVICE_WORKER_URL = '/sw.js';

function supportsPush(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/** VAPID public keys are base64url; PushManager wants the raw bytes. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = `${base64url}${'='.repeat((4 - (base64url.length % 4)) % 4)}`
    .replaceAll('-', '+')
    .replaceAll('_', '/');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** "Chrome on macOS": how this device appears in the owner's list. */
function deviceLabel(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /iPhone|iPad/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : 'Linux';
  return `${browser} on ${os}`;
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/**
 * Alerts on this device (Web Push). When something needs you, this browser shows it even with
 * Hikiuke closed; tapping opens that exact decision.
 */
export function AlertsSetting() {
  const [state, setState] = useState<AlertState>('checking');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!supportsPush()) return setState('unsupported');
    if (Notification.permission === 'denied') return setState('blocked');
    setState((await currentSubscription()) ? 'on' : 'off');
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function turnOn() {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.register(SERVICE_WORKER_URL);
      await navigator.serviceWorker.ready;
      if ((await Notification.requestPermission()) !== 'granted') {
        toast('Alerts stay off', {
          description: 'Allow notifications for this site to turn them on.',
        });
        return;
      }
      const { publicKey } = await api.pushKey();
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(publicKey),
      });
      const json = subscription.toJSON() as {
        endpoint: string;
        keys: { p256dh: string; auth: string };
      };
      await api.registerDevice(json, deviceLabel());
      await api.testAlert();
      toast.success('Alerts are on', { description: 'A test alert is on its way to this device.' });
    } catch (error) {
      toast.error("Couldn't turn alerts on", {
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const subscription = await currentSubscription();
      if (subscription) {
        await api.unregisterDevice(subscription.endpoint);
        await subscription.unsubscribe();
      }
      toast('Alerts are off on this device');
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  if (state === 'unsupported') {
    return (
      <p className="max-w-xs text-right text-[13px] text-muted-foreground">
        This browser can't show alerts. On iPhone, add Hikiuke to your Home Screen first.
      </p>
    );
  }
  if (state === 'blocked') {
    return (
      <p className="max-w-xs text-right text-[13px] text-muted-foreground">
        Alerts are blocked for this site in the browser's settings. Allow them there, then come
        back.
      </p>
    );
  }
  if (state === 'on') {
    return (
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => api.testAlert().then(() => toast('Test alert sent'))}
        >
          Send a test
        </Button>
        <Button variant="outline" size="sm" disabled={busy} onClick={turnOff}>
          <BellOff data-icon="inline-start" />
          Turn off here
        </Button>
      </div>
    );
  }
  return (
    <Button size="sm" disabled={busy || state === 'checking'} onClick={turnOn}>
      <BellRing data-icon="inline-start" />
      {busy ? 'Turning on…' : 'Turn on alerts'}
    </Button>
  );
}
