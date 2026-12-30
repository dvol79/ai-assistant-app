/**
 * Локальное хранение чатов: история каждой категории и последняя открытая категория.
 * AsyncStorage достаточно: данные небольшие, секретов в них нет.
 */
import type { CategoryId } from '@/categories';
import type { ChatSession } from './types';
import { createSession, type IdGenerator } from './chatSession';
import type { KeyValueStorage } from '@/storage/types';
import { isCategory } from '@/categories';

const SESSION_KEY = (category: CategoryId) => `ai-assistant.chat.${category}`;
const LAST_CATEGORY_KEY = 'ai-assistant.last-category';

/** Формат на диске: `v` позволит мигрировать, если структура сессии изменится. */
interface StoredSession {
  v: 1;
  session: ChatSession;
}

export interface ChatStorage {
  /** Сессия категории или новая пустая, если её ещё нет / данные повреждены. */
  loadSession(category: CategoryId): Promise<ChatSession>;
  saveSession(session: ChatSession): Promise<void>;
  loadLastCategory(): Promise<CategoryId | null>;
  saveLastCategory(category: CategoryId): Promise<void>;
}

/** `newId` — генератор UUID (expo-crypto); отдельным аргументом, чтобы тесты могли подставить свой. */
export function createChatStorage(storage: KeyValueStorage, newId: IdGenerator): ChatStorage {
  return {
    async loadSession(category) {
      const raw = await storage.getItem(SESSION_KEY(category));
      if (raw) {
        const session = parseStoredSession(raw, category);
        if (session) return session;
      }
      const fresh = createSession(category, newId);
      await storage.setItem(SESSION_KEY(category), JSON.stringify({ v: 1, session: fresh } satisfies StoredSession));
      return fresh;
    },

    async saveSession(session) {
      await storage.setItem(SESSION_KEY(session.category), JSON.stringify({ v: 1, session } satisfies StoredSession));
    },

    async loadLastCategory() {
      const raw = await storage.getItem(LAST_CATEGORY_KEY);
      return isCategory(raw) ? raw : null;
    },

    async saveLastCategory(category) {
      await storage.setItem(LAST_CATEGORY_KEY, category);
    },
  };
}

/** Аккуратно разбирает сохранённую сессию: битые данные не должны ломать приложение. */
function parseStoredSession(raw: string, category: CategoryId): ChatSession | null {
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    const session = parsed.session;
    if (parsed.v !== 1 || !session || typeof session !== 'object') return null;
    if (session.category !== category || typeof session.sessionId !== 'string' || !Array.isArray(session.messages)) return null;
    const messages = session.messages.filter(
      (message) =>
        message &&
        typeof message === 'object' &&
        typeof message.id === 'string' &&
        (message.role === 'user' || message.role === 'assistant') &&
        typeof message.content === 'string',
    );
    return {
      category,
      sessionId: session.sessionId,
      messages: messages.map((message) => ({ ...message, status: undefined })),
      createdAt: typeof session.createdAt === 'string' ? session.createdAt : new Date(0).toISOString(),
      updatedAt: typeof session.updatedAt === 'string' ? session.updatedAt : new Date(0).toISOString(),
    };
  } catch {
    return null;
  }
}
