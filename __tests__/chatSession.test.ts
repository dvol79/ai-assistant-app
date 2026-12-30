import {
  appendMessage,
  buildChatPayload,
  createSession,
  newSessionId,
  normalizeReminders,
  parseAssistantReply,
  removeMessage,
  resetSession,
  updateMessage,
} from '@/chat/chatSession';
import type { ClientInfo } from '@/chat/types';

const fixedTime = () => new Date('2026-12-30T10:00:00.000Z');
let counter = 0;
const newId = () => `id-${++counter}`;

const client: ClientInfo = {
  deviceId: 'device-1',
  now: '2026-12-30T13:00:00+03:00',
  timezone: 'Europe/Moscow',
  platform: 'android',
  locale: 'ru-RU',
  appVersion: '1.0.0',
};

describe('сессии', () => {
  test('новая сессия: ключ памяти ai-assistant:<категория>:<id>, пустая история', () => {
    const session = createSession('health', newId, fixedTime);
    expect(session.sessionId).toBe('ai-assistant:health:id-1');
    expect(session.messages).toEqual([]);
    expect(session.category).toBe('health');
    expect(session.createdAt).toBe('2026-12-30T10:00:00.000Z');
    expect(newSessionId('finances', () => 'abc')).toBe('ai-assistant:finances:abc');
  });

  test('новый диалог: новый ключ памяти, пустая история, категория та же', () => {
    let session = createSession('family', newId, fixedTime);
    session = appendMessage(session, 'user', 'привет', undefined, newId, fixedTime);
    const reset = resetSession(session, newId, fixedTime);
    expect(reset.sessionId).not.toBe(session.sessionId);
    expect(reset.sessionId).toMatch(/^ai-assistant:family:id-\d+$/);
    expect(reset.messages).toEqual([]);
    expect(reset.createdAt).toBe(session.createdAt);
  });

  test('append / update / remove не мутируют исходную сессию', () => {
    const base = createSession('home', newId, fixedTime);
    const withUser = appendMessage(base, 'user', 'текст', undefined, newId, fixedTime);
    expect(base.messages).toHaveLength(0);
    expect(withUser.messages).toHaveLength(1);
    expect(withUser.messages[0]).toMatchObject({ role: 'user', content: 'текст' });

    const withPending = appendMessage(withUser, 'assistant', '', 'pending', newId, fixedTime);
    expect(withPending.messages[1]).toMatchObject({ role: 'assistant', status: 'pending' });

    const updated = updateMessage(withPending, withPending.messages[1]!.id, { content: 'ответ', status: undefined });
    expect(updated.messages[1]).toMatchObject({ content: 'ответ', status: undefined });
    expect(withPending.messages[1]!.content).toBe('');

    const removed = removeMessage(updated, updated.messages[0]!.id);
    expect(removed.messages).toHaveLength(1);
    expect(removed.messages[0]!.role).toBe('assistant');
  });
});

describe('запрос к n8n', () => {
  test('поля в змеином регистре, session_id — ключ памяти, история не передаётся', () => {
    const session = createSession('growth', () => 'sess-42', fixedTime);
    const payload = buildChatPayload(session, '  Привет  ', client);
    expect(payload).toEqual({
      message: '  Привет  ',
      session_id: 'ai-assistant:growth:sess-42',
      category: 'growth',
      client: {
        device_id: 'device-1',
        now: '2026-12-30T13:00:00+03:00',
        timezone: 'Europe/Moscow',
        platform: 'android',
        locale: 'ru-RU',
        app_version: '1.0.0',
      },
    });
    expect(payload).not.toHaveProperty('history');
  });
});

describe('разбор ответа n8n', () => {
  test('{output, reminders_created}', () => {
    const reply = parseAssistantReply({
      output: '  Ответ  ',
      category: 'health',
      reminders_created: [{ text: 'Позвонить маме', due_at: '2026-12-31T06:00:00.000Z', due_at_local: '31 декабря в 09:00' }],
    });
    expect(reply.output).toBe('Ответ');
    expect(reply.reminders).toEqual([{ text: 'Позвонить маме', dueAt: '2026-12-31T06:00:00.000Z' }]);
  });

  test('массив с одним объектом, {reply}, {text}, {message}, простая строка', () => {
    expect(parseAssistantReply([{ output: 'из массива' }]).output).toBe('из массива');
    expect(parseAssistantReply({ reply: 'reply' }).output).toBe('reply');
    expect(parseAssistantReply({ text: 'text' }).output).toBe('text');
    expect(parseAssistantReply({ message: 'message' }).output).toBe('message');
    expect(parseAssistantReply('просто текст')).toEqual({ output: 'просто текст', reminders: [] });
  });

  test('пустой или непонятный ответ — ошибка', () => {
    expect(() => parseAssistantReply(null)).toThrow('Пустой ответ n8n');
    expect(() => parseAssistantReply([])).toThrow();
    expect(() => parseAssistantReply({ output: '   ' })).toThrow('нет текста');
    expect(() => parseAssistantReply({ foo: 1 })).toThrow('нет текста');
  });

  test('напоминания: мусор отбрасывается, дубликаты схлопываются, сортировка по времени', () => {
    const reminders = normalizeReminders([
      { text: '  Б  ', due_at: '2027-01-02T09:00:00+03:00' },
      { text: 'А', due_at: '2027-01-01T09:00:00+03:00' },
      { text: 'А', due_at: '2027-01-01T06:00:00Z' }, // тот же момент в UTC
      { text: '', due_at: '2027-01-01T09:00:00+03:00' },
      { text: 'В', due_at: 'не дата' },
      { text: 'Г' },
      'строка',
      null,
      42,
    ]);
    expect(reminders).toEqual([
      { text: 'А', dueAt: '2027-01-01T06:00:00.000Z' },
      { text: 'Б', dueAt: '2027-01-02T06:00:00.000Z' },
    ]);
    expect(normalizeReminders(undefined)).toEqual([]);
    expect(normalizeReminders('не массив')).toEqual([]);
  });

  test('напоминаний не больше 10', () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ text: `№${i}`, due_at: new Date(Date.UTC(2027, 0, 1, 0, i)).toISOString() }));
    expect(normalizeReminders(many)).toHaveLength(10);
    expect(normalizeReminders(many)[0]).toMatchObject({ text: '№0' });
  });
});
