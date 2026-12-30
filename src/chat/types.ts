import type { CategoryId } from '@/categories';

export type Role = 'user' | 'assistant';

/** Напоминание, созданное n8n из сообщения пользователя. `dueAt` — ISO 8601 (UTC). */
export interface Reminder {
  text: string;
  dueAt: string;
}

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  /** ISO 8601 создания. */
  createdAt: string;
  /** `pending` — ждём ответ n8n; `error` — ответ не получен. */
  status?: 'pending' | 'error';
  /** Для ответа ассистента: напоминания, которые n8n создал на это сообщение. */
  reminders?: Reminder[];
}

/** Диалог внутри одной категории. `sessionId` — ключ памяти в n8n (Postgres Chat Memory). */
export interface ChatSession {
  category: CategoryId;
  sessionId: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

/** Сведения об устройстве и времени — n8n использует их для промпта и напоминаний. */
export interface ClientInfo {
  deviceId: string;
  /** Локальное время устройства в ISO 8601 со смещением, `2026-12-30T14:05:00+03:00`. */
  now: string;
  /** IANA-часовой пояс, `Europe/Moscow`. */
  timezone: string;
  platform: 'android' | 'ios' | 'web' | 'unknown';
  locale: string;
  appVersion: string;
}

/** Тело запроса к `/webhook/ai-assistant-chat`. */
export interface ChatPayload {
  message: string;
  session_id: string;
  category: CategoryId;
  /** Те же сведения об устройстве, но в змеином регистре — так поля читают ноды n8n. */
  client: {
    device_id: string;
    now: string;
    timezone: string;
    platform: ClientInfo['platform'];
    locale: string;
    app_version: string;
  };
}

/** То, что n8n вернул после нормализации. */
export interface AssistantReply {
  output: string;
  reminders: Reminder[];
}

/** Тело запроса к `/webhook/ai-assistant-push-register`. */
export interface PushRegistration {
  device_id: string;
  expo_push_token: string;
  device_push_token?: string | null;
  platform: ClientInfo['platform'];
  app_version: string;
  timezone: string;
  locale: string;
}
