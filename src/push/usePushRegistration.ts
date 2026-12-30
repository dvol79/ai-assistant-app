/**
 * Регистрация push-токена в n8n при запуске приложения.
 * Один раз за запуск процесса; повторно — кнопкой в настройках.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientInfo } from '@/chat/types';
import type { N8nClient } from '@/chat/n8nClient';
import {
  buildPushRegistration,
  configureForegroundHandling,
  getPermissionState,
  getPushTokens,
  requestNotificationPermission,
  type PermissionState,
} from './pushService';

export interface PushStatus {
  permission: PermissionState;
  /** Expo push token получен (на эмуляторе или без Firebase — false). */
  hasToken: boolean;
  registeredAt: string | null;
  error: string | null;
  busy: boolean;
}

const INITIAL_STATUS: PushStatus = { permission: 'undetermined', hasToken: false, registeredAt: null, error: null, busy: false };

let registeredThisLaunch = false;

export function usePushRegistration(client: N8nClient | null, clientInfo: ClientInfo | null, enabled: boolean) {
  const [status, setStatus] = useState<PushStatus>(INITIAL_STATUS);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    configureForegroundHandling();
    return () => {
      mounted.current = false;
    };
  }, []);

  const register = useCallback(
    async (force: boolean): Promise<void> => {
      if (!client || !clientInfo) return;
      if (!force && registeredThisLaunch) return;
      setStatus((prev) => ({ ...prev, busy: true, error: null }));
      try {
        const permission = await getPermissionState();
        if (permission !== 'granted') {
          if (mounted.current) setStatus((prev) => ({ ...prev, permission, hasToken: false }));
          return;
        }
        const tokens = await getPushTokens();
        const registration = buildPushRegistration(tokens, clientInfo);
        if (!registration) {
          if (mounted.current) setStatus((prev) => ({ ...prev, permission, hasToken: false }));
          return;
        }
        const result = await client.registerPush(registration);
        if (!result.ok) throw new Error(result.error ?? 'n8n не подтвердил регистрацию');
        registeredThisLaunch = true;
        if (mounted.current) {
          setStatus({ permission, hasToken: true, registeredAt: new Date().toISOString(), error: null, busy: false });
        }
      } catch (error) {
        if (mounted.current) {
          setStatus((prev) => ({
            ...prev,
            error: error instanceof Error ? error.message : 'Не удалось зарегистрировать push-токен',
            busy: false,
          }));
        }
      }
    },
    [client, clientInfo],
  );

  useEffect(() => {
    if (!enabled) {
      getPermissionState()
        .then((permission) => mounted.current && setStatus((prev) => ({ ...prev, permission })))
        .catch(() => undefined);
      return;
    }
    void register(false);
  }, [enabled, register]);

  const requestPermission = useCallback(async (): Promise<void> => {
    const granted = await requestNotificationPermission();
    if (granted) await register(true);
    else if (mounted.current) setStatus((prev) => ({ ...prev, permission: 'denied' }));
  }, [register]);

  return { status, requestPermission, register: () => register(true) };
}
