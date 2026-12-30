/**
 * Настройки доступны всему приложению: экраны читают их из контекста,
 * а клиент n8n пересоздаётся при любом изменении адреса или токена.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { createN8nClient, N8nClient } from '@/chat/n8nClient';
import type { ClientInfo } from '@/chat/types';
import { getDeviceId } from '@/device/deviceId';
import { getTimeZone } from '@/utils/time';
import { normalizeServerUrl } from '@/storage/types';
import {
  appSettingsStorage,
  defaultSettings,
  isConfigured,
  type AppSettings,
} from './settingsStorage';

export interface SettingsContextValue {
  settings: AppSettings;
  /** Настройки прочитаны из хранилища. */
  loaded: boolean;
  /** Адрес и токен заполнены. */
  configured: boolean;
  /** Клиент n8n — только когда настройки заполнены. */
  client: N8nClient | null;
  /** Сведения об устройстве для запросов к n8n (`now` добавляется в момент запроса). */
  clientInfo: ClientInfo | null;
  save: (patch: Partial<AppSettings>) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [loaded, setLoaded] = useState(false);
  const [deviceId, setDeviceId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    appSettingsStorage
      .load()
      .then((loadedSettings) => active && setSettings(loadedSettings))
      .catch(() => undefined)
      .finally(() => active && setLoaded(true));
    getDeviceId()
      .then((id) => active && setDeviceId(id))
      .catch(() => active && setDeviceId(null));
    return () => {
      active = false;
    };
  }, []);

  const save = useCallback(async (patch: Partial<AppSettings>) => {
    const next: AppSettings = {
      ...settings,
      ...patch,
      serverUrl: normalizeServerUrl(patch.serverUrl ?? settings.serverUrl),
    };
    await appSettingsStorage.save(next);
    setSettings(next);
  }, [settings]);

  const configured = isConfigured(settings);
  const client = useMemo(
    () => (configured ? createN8nClient({ baseUrl: normalizeServerUrl(settings.serverUrl), token: settings.apiToken }) : null),
    [configured, settings.serverUrl, settings.apiToken],
  );

  const clientInfo = useMemo<ClientInfo | null>(() => {
    if (!deviceId) return null;
    return {
      deviceId,
      now: '',
      timezone: getTimeZone(),
      platform: Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : 'unknown',
      locale: Intl.DateTimeFormat().resolvedOptions().locale || 'ru-RU',
      appVersion: Constants.expoConfig?.version ?? '',
    };
  }, [deviceId]);

  const value = useMemo<SettingsContextValue>(
    () => ({ settings, loaded, configured, client, clientInfo, save }),
    [settings, loaded, configured, client, clientInfo, save],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings должен использоваться внутри SettingsProvider');
  return context;
}
