/** Простейшее хранилище «ключ — значение», под которым работает AsyncStorage (или мок в тестах). */
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Хранилище секретов: SecureStore (Keystore / Keychain). */
export interface SecretStorage {
  getSecret(key: string): Promise<string | null>;
  setSecret(key: string, value: string): Promise<void>;
}

/** Нормализует адрес сервера: убирает пробелы и хвостовой слеш. */
export function normalizeServerUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

/** Проверяет адрес сервера: схема http/https и хост. */
export function isValidServerUrl(raw: string): boolean {
  const value = normalizeServerUrl(raw);
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname);
  } catch {
    return false;
  }
}

/** Возвращает понятное пользователю замечание к адресу или `null`, если всё в порядке. */
export function describeServerUrlProblem(raw: string): string | null {
  const value = normalizeServerUrl(raw);
  if (!value) return 'Укажите адрес n8n';
  if (!/^https?:\/\//i.test(value)) return 'Адрес должен начинаться с http:// или https://';
  if (!isValidServerUrl(value)) return 'Не удалось разобрать адрес';
  if (/localhost|127\.0\.0\.1/i.test(value)) return 'localhost с телефона недоступен: укажите IP или домен хоста с n8n';
  return null;
}
