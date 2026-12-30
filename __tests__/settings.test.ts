import { createSettingsStorage, defaultSettings, isConfigured, isSpeechLocale } from '@/settings/settingsStorage';

function memoryKv() {
  const data = new Map<string, string>();
  return {
    getItem: async (key: string) => data.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: async (key: string) => {
      data.delete(key);
    },
    data,
  };
}

function memorySecrets() {
  const data = new Map<string, string>();
  return {
    getSecret: async (key: string) => data.get(key) ?? null,
    setSecret: async (key: string, value: string) => {
      data.set(key, value);
    },
    data,
  };
}

describe('настройки', () => {
  test('по умолчанию: русский язык голосового ввода, значения из сборки', () => {
    const settings = defaultSettings();
    expect(settings.speechLocale).toBe('ru-RU');
    expect(settings.serverUrl).toBe('');
    expect(isConfigured(settings)).toBe(false);
  });

  test('сохранение и чтение: адрес — в AsyncStorage, токен — в SecretStore', async () => {
    const kv = memoryKv();
    const secrets = memorySecrets();
    const storage = createSettingsStorage(kv, secrets);

    await storage.save({ serverUrl: 'http://10.8.65.72:5678', apiToken: 'very-secret', speechLocale: 'en-US' });
    expect([...kv.data.keys()]).not.toContain('ai-assistant.settings.api-token');
    expect(secrets.data.get('ai-assistant.settings.api-token')).toBe('very-secret');
    expect(kv.data.get('ai-assistant.settings.speech-locale')).toBe('en-US');

    const loaded = await storage.load();
    expect(loaded).toEqual({ serverUrl: 'http://10.8.65.72:5678', apiToken: 'very-secret', speechLocale: 'en-US' });
    expect(isConfigured(loaded)).toBe(true);
  });

  test('неизвестный язык в хранилище заменяется русским', async () => {
    const kv = memoryKv();
    kv.data.set('ai-assistant.settings.speech-locale', 'xx-XX');
    const loaded = await createSettingsStorage(kv, memorySecrets()).load();
    expect(loaded.speechLocale).toBe('ru-RU');
    expect(isSpeechLocale('ru-RU')).toBe(true);
    expect(isSpeechLocale('de-DE')).toBe(false);
  });

  test('пробелы в адресе не делают настройки «заполненными»', () => {
    expect(isConfigured({ serverUrl: '   ', apiToken: 'tok', speechLocale: 'ru-RU' })).toBe(false);
    expect(isConfigured({ serverUrl: 'http://x', apiToken: '  ', speechLocale: 'ru-RU' })).toBe(false);
  });
});
