import { createChatStorage } from '@/chat/chatStorage';
import { appendMessage, createSession, resetSession } from '@/chat/chatSession';
import type { KeyValueStorage } from '@/storage/types';
import { describeServerUrlProblem, isValidServerUrl, normalizeServerUrl } from '@/storage/types';

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
}

let counter = 0;
const newId = () => `u${++counter}`;

describe('chatStorage', () => {
  test('первая загрузка создаёт пустую сессию и сохраняет её', async () => {
    const kv = memoryStorage();
    const storage = createChatStorage(kv, newId);
    const session = await storage.loadSession('health');
    expect(session.sessionId).toMatch(/^ai-assistant:health:u\d+$/);
    expect(session.messages).toEqual([]);
    expect(kv.data.get('ai-assistant.chat.health')).toContain('"v":1');
  });

  test('сохранение и чтение round-trip', async () => {
    const kv = memoryStorage();
    const storage = createChatStorage(kv, newId);
    let session = await storage.loadSession('family');
    session = appendMessage(session, 'user', 'привет', undefined, newId);
    session = appendMessage(session, 'assistant', 'ответ', undefined, newId);
    session = resetSession(session, newId);
    session = appendMessage(session, 'user', 'новый диалог', undefined, newId);
    await storage.saveSession(session);

    const again = await createChatStorage(kv, newId).loadSession('family');
    expect(again).toEqual(session);
    expect(again.messages.map((m) => m.content)).toEqual(['новый диалог']);
    // Другая категория не затрагивается
    expect((await storage.loadSession('finances')).messages).toEqual([]);
  });

  test('битый JSON или чужая категория — новая пустая сессия, а не падение', async () => {
    const kv = memoryStorage({ 'ai-assistant.chat.health': '{не json' });
    const storage = createChatStorage(kv, newId);
    const session = await storage.loadSession('health');
    expect(session.messages).toEqual([]);
    expect(session.sessionId).toMatch(/^ai-assistant:health:/);

    const foreign = createSession('finances', newId);
    kv.data.set('ai-assistant.chat.health', JSON.stringify({ v: 1, session: foreign }));
    const repaired = await storage.loadSession('health');
    expect(repaired.category).toBe('health');
    expect(repaired.messages).toEqual([]);

    kv.data.set('ai-assistant.chat.health', JSON.stringify({ v: 99, session: foreign }));
    expect((await storage.loadSession('health')).messages).toEqual([]);

    kv.data.set('ai-assistant.chat.health', JSON.stringify({ v: 1, session: { ...createSession('health', newId), messages: [{ bad: true }, 'строка', { id: 'ok', role: 'user', content: 'норм' }] } }));
    expect((await storage.loadSession('health')).messages).toEqual([expect.objectContaining({ id: 'ok', content: 'норм' })]);
  });

  test('последняя категория сохраняется и валидируется', async () => {
    const kv = memoryStorage();
    const storage = createChatStorage(kv, newId);
    expect(await storage.loadLastCategory()).toBeNull();
    await storage.saveLastCategory('leisure');
    expect(await storage.loadLastCategory()).toBe('leisure');
    kv.data.set('ai-assistant.last-category', 'hacking');
    expect(await storage.loadLastCategory()).toBeNull();
  });
});

describe('адрес сервера', () => {
  test('normalizeServerUrl', () => {
    expect(normalizeServerUrl('  http://10.8.65.72:5678/// ')).toBe('http://10.8.65.72:5678');
    expect(normalizeServerUrl('https://n8n.example.com/')).toBe('https://n8n.example.com');
  });

  test('валидация и подсказки', () => {
    expect(isValidServerUrl('http://10.8.65.72:5678')).toBe(true);
    expect(isValidServerUrl('https://n8n.example.com')).toBe(true);
    expect(isValidServerUrl('10.8.65.72:5678')).toBe(false);
    expect(isValidServerUrl('ftp://x')).toBe(false);

    expect(describeServerUrlProblem('')).toBe('Укажите адрес n8n');
    expect(describeServerUrlProblem('10.8.65.72:5678')).toContain('http://');
    expect(describeServerUrlProblem('http://localhost:5678')).toContain('localhost');
    expect(describeServerUrlProblem('http://127.0.0.1:5678')).toContain('localhost');
    expect(describeServerUrlProblem('http://10.8.65.72:5678')).toBeNull();
    expect(describeServerUrlProblem('https://n8n.example.com/n8n/')).toBeNull();
  });
});
