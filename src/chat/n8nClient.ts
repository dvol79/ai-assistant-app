/**
 * Клиент n8n: вебхуки «AI-ассистент — Чат» и «— Регистрация push-токена».
 * Авторизация — Header Auth (`Authorization: Bearer <токен>`), как у остальных агентов стека.
 */
import type { AssistantReply, ChatPayload, PushRegistration } from './types';
import { parseAssistantReply } from './chatSession';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface N8nClientConfig {
  baseUrl: string;
  token: string;
  /** Таймаут запроса чата: LLM может думать дольше минуты. */
  timeoutMs?: number;
}

export type N8nErrorKind = 'timeout' | 'network' | 'auth' | 'notFound' | 'http' | 'invalid' | 'notConfigured';

export class N8nError extends Error {
  readonly kind: N8nErrorKind;
  readonly status?: number;

  constructor(kind: N8nErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'N8nError';
    this.kind = kind;
    this.status = status;
  }
}

export interface RegisterPushResult {
  ok: boolean;
  error?: string;
}

export const DEFAULT_TIMEOUT_MS = 120_000;
const PUSH_REGISTER_TIMEOUT_MS = 20_000;

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export class N8nClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchLike;

  constructor(config: N8nClientConfig, fetchImpl: FetchLike) {
    this.baseUrl = normalizeBaseUrl(config.baseUrl);
    this.token = config.token.trim();
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchImpl = fetchImpl;
  }

  get isConfigured(): boolean {
    return Boolean(this.baseUrl && this.token);
  }

  /** Отправить сообщение. Бросает N8nError с понятным пользователю текстом. */
  async chat(payload: ChatPayload): Promise<AssistantReply> {
    const data = await this.post('/webhook/ai-assistant-chat', payload, this.timeoutMs);
    return parseAssistantReply(data);
  }

  /** Проверка связи: пустое сообщение n8n отвечает `{"pong": true}`, не вызывая LLM. */
  async ping(): Promise<boolean> {
    const data = await this.post(
      '/webhook/ai-assistant-chat',
      { message: '', session_id: 'ai-assistant:ping', category: 'general' },
      PUSH_REGISTER_TIMEOUT_MS,
    );
    return Boolean(data && typeof data === 'object' && (data as Record<string, unknown>).pong === true);
  }

  /** 400 с `{ok:false, error}` — это ответ workflow о невалидных полях, а не сбой сети. */
  async registerPush(payload: PushRegistration): Promise<RegisterPushResult> {
    const data = await this.post('/webhook/ai-assistant-push-register', payload, PUSH_REGISTER_TIMEOUT_MS, [400]);
    const record = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
    if (!record || record.ok !== true) {
      return { ok: false, error: typeof record?.error === 'string' ? record.error : 'n8n не подтвердил регистрацию' };
    }
    return { ok: true };
  }

  private async post(path: string, body: unknown, timeoutMs: number, acceptableStatuses: number[] = []): Promise<unknown> {
    if (!this.isConfigured) {
      throw new N8nError('notConfigured', 'Не заданы адрес сервера или токен — заполните их в настройках');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${this.token}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof Error && (error.name === 'AbortError' || controller.signal.aborted)) {
        throw new N8nError('timeout', `n8n не ответил за ${Math.round(timeoutMs / 1000)} с. Проверьте, что workflow активен, а сервер доступен.`);
      }
      throw new N8nError('network', 'Не удалось подключиться к серверу. Проверьте адрес и сеть.', undefined);
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 401 || response.status === 403) {
      throw new N8nError('auth', 'Неверный токен: n8n отклонил запрос (401/403)', response.status);
    }
    if (response.status === 404) {
      throw new N8nError('notFound', 'Вебхук не найден (404): workflow не активен или неверный адрес', response.status);
    }
    if (!response.ok && !acceptableStatuses.includes(response.status)) {
      const detail = await this.errorDetail(response);
      throw new N8nError('http', `Ошибка n8n (${response.status})${detail ? `: ${detail}` : ''}`, response.status);
    }

    const text = await response.text();
    if (!text.trim()) {
      throw new N8nError('invalid', 'n8n вернул пустой ответ — workflow завершился без ноды «Ответ вебхуку»');
    }
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  /** Короткая причина ошибки из тела ответа n8n (JSON с message). */
  private async errorDetail(response: Response): Promise<string | null> {
    try {
      const data = (await response.json()) as Record<string, unknown>;
      return typeof data.message === 'string' ? data.message.slice(0, 300) : null;
    } catch {
      return null;
    }
  }
}

/** Создаёт клиент на глобальном fetch — для приложения; тесты передают свою реализацию. */
export function createN8nClient(config: N8nClientConfig): N8nClient {
  return new N8nClient(config, (input, init) => globalThis.fetch(input, init));
}
