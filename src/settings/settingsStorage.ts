/**
 * Настройки приложения: адрес n8n и токен (секрет — в SecureStore), язык голосового ввода.
 * Значения из сборки (EXPO_PUBLIC_SERVER_URL, EXPO_PUBLIC_API_TOKEN) — значения по умолчанию,
 * их можно переопределить на экране «Настройки» без пересборки.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { KeyValueStorage, SecretStorage } from '@/storage/types';

export const SPEECH_LOCALES = ['ru-RU', 'en-US', 'uk-UA', 'be-BY', 'kk-KZ'] as const;
export type SpeechLocale = (typeof SPEECH_LOCALES)[number];

export interface AppSettings {
  serverUrl: string;
  apiToken: string;
  speechLocale: SpeechLocale;
}

const SERVER_URL_KEY = 'ai-assistant.settings.server-url';
const TOKEN_KEY = 'ai-assistant.settings.api-token';
const SPEECH_LOCALE_KEY = 'ai-assistant.settings.speech-locale';

/** Значения по умолчанию из .env (встраиваются при сборке через EXPO_PUBLIC_*). */
export const BUILD_DEFAULTS = {
  serverUrl: (process.env.EXPO_PUBLIC_SERVER_URL ?? '').trim(),
  apiToken: (process.env.EXPO_PUBLIC_API_TOKEN ?? '').trim(),
} as const;

export function defaultSettings(): AppSettings {
  return { serverUrl: BUILD_DEFAULTS.serverUrl, apiToken: BUILD_DEFAULTS.apiToken, speechLocale: 'ru-RU' };
}

export function isSpeechLocale(value: unknown): value is SpeechLocale {
  return typeof value === 'string' && (SPEECH_LOCALES as readonly string[]).includes(value);
}

/** Настройки заполнены достаточно, чтобы обращаться к n8n. */
export function isConfigured(settings: AppSettings): boolean {
  return Boolean(settings.serverUrl.trim() && settings.apiToken.trim());
}

export interface SettingsStorage {
  load(): Promise<AppSettings>;
  save(settings: AppSettings): Promise<void>;
}

export function createSettingsStorage(kv: KeyValueStorage, secrets: SecretStorage): SettingsStorage {
  return {
    async load() {
      const [serverUrl, apiToken, speechLocale] = await Promise.all([
        kv.getItem(SERVER_URL_KEY),
        secrets.getSecret(TOKEN_KEY),
        kv.getItem(SPEECH_LOCALE_KEY),
      ]);
      return {
        serverUrl: serverUrl ?? BUILD_DEFAULTS.serverUrl,
        apiToken: apiToken ?? BUILD_DEFAULTS.apiToken,
        speechLocale: isSpeechLocale(speechLocale) ? speechLocale : 'ru-RU',
      };
    },

    async save(settings) {
      await Promise.all([
        kv.setItem(SERVER_URL_KEY, settings.serverUrl),
        secrets.setSecret(TOKEN_KEY, settings.apiToken),
        kv.setItem(SPEECH_LOCALE_KEY, settings.speechLocale),
      ]);
    },
  };
}

export const appSettingsStorage = createSettingsStorage(
  AsyncStorage as unknown as KeyValueStorage,
  {
    getSecret: (key) => SecureStore.getItemAsync(key),
    setSecret: (key, value) => SecureStore.setItemAsync(key, value),
  },
);
