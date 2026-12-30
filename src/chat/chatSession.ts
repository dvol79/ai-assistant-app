/**
 * Чистая логика чата: сессии, сборка запроса к n8n и разбор ответа.
 * Без React и нативных модулей — покрыто юнит-тестами.
 */
import type { CategoryId } from '@/categories';
import type { AssistantReply, ChatMessage, ChatPayload, ChatSession, ClientInfo, Reminder, Role } from './types';

/** Префикс ключа памяти: по нему таблицу n8n_chat_histories легко читать — `ai-assistant:<категория>:<id диалога>`. */
export const SESSION_ID_PREFIX = 'ai-assistant';

export type IdGenerator = () => string;
export type Clock = () => Date;

const fallbackId: IdGenerator = () => `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;

export function newSessionId(category: CategoryId, newId: IdGenerator = fallbackId): string {
  return `${SESSION_ID_PREFIX}:${category}:${newId()}`;
}

export function createSession(category: CategoryId, newId?: IdGenerator, clock: Clock = () => new Date()): ChatSession {
  const now = clock().toISOString();
  return { category, sessionId: newSessionId(category, newId), messages: [], createdAt: now, updatedAt: now };
}

/** «Новый диалог»: новая ветка памяти в n8n и пустая история. */
export function resetSession(session: ChatSession, newId?: IdGenerator, clock: Clock = () => new Date()): ChatSession {
  const fresh = createSession(session.category, newId, clock);
  return { ...fresh, createdAt: session.createdAt };
}

export function appendMessage(
  session: ChatSession,
  role: Role,
  content: string,
  status?: ChatMessage['status'],
  newId: IdGenerator = fallbackId,
  clock: Clock = () => new Date(),
): ChatSession {
  const now = clock().toISOString();
  const message: ChatMessage = { id: newId(), role, content, createdAt: now, ...(status ? { status } : {}) };
  return { ...session, messages: [...session.messages, message], updatedAt: now };
}

/** Заменяет сообщение (например, `pending` → готовый ответ). */
export function updateMessage(session: ChatSession, messageId: string, patch: Partial<Omit<ChatMessage, 'id'>>): ChatSession {
  return {
    ...session,
    messages: session.messages.map((message) => (message.id === messageId ? { ...message, ...patch } : message)),
  };
}

export function removeMessage(session: ChatSession, messageId: string): ChatSession {
  return { ...session, messages: session.messages.filter((message) => message.id !== messageId) };
}

/** Последнее сообщение пользователя — для повтора после ошибки. */
export function lastUserMessage(session: ChatSession): ChatMessage | undefined {
  for (let i = session.messages.length - 1; i >= 0; i -= 1) {
    const message = session.messages[i];
    if (message && message.role === 'user') return message;
  }
  return undefined;
}

/** Тело запроса к n8n. `session_id` = ключ памяти, поэтому n8n помнит контекст без передачи истории. */
export function buildChatPayload(session: ChatSession, text: string, client: ClientInfo): ChatPayload {
  return {
    message: text,
    session_id: session.sessionId,
    category: session.category,
    client: {
      device_id: client.deviceId,
      now: client.now,
      timezone: client.timezone,
      platform: client.platform,
      locale: client.locale,
      app_version: client.appVersion,
    },
  };
}

/** Ответ n8n → `AssistantReply`. Терпим к форматам `{output}`, `{reply|text|message}`, `[...]`, простой строке. */
export function parseAssistantReply(data: unknown, now: Date = new Date()): AssistantReply {
  const source = Array.isArray(data) ? data[0] : data;
  if (typeof source === 'string') return { output: source, reminders: [] };
  if (!source || typeof source !== 'object') throw new Error('Пустой ответ n8n');
  const record = source as Record<string, unknown>;
  for (const key of ['output', 'reply', 'text', 'message']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return { output: value.trim(), reminders: normalizeReminders(record.reminders_created, now) };
    }
  }
  throw new Error('В ответе n8n нет текста');
}

/** Отбрасывает напоминания с пустым текстом или неверной датой; дубликаты схлопывает. */
export function normalizeReminders(raw: unknown, now: Date = new Date()): Reminder[] {
  const list = Array.isArray(raw) ? raw : [];
  const seen = new Set<string>();
  const result: Reminder[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const { text, due_at: dueAt } = item as Record<string, unknown>;
    if (typeof text !== 'string' || !text.trim() || typeof dueAt !== 'string') continue;
    const time = Date.parse(dueAt);
    if (Number.isNaN(time)) continue;
    const key = `${text.trim()}|${time}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ text: text.trim(), dueAt: new Date(time).toISOString() });
  }
  return result.sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt)).slice(0, 10);
}
