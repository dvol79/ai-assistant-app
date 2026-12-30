/**
 * Состояние чата одной категории: история из хранилища, отправка в n8n, повтор после ошибки, новый диалог.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CategoryId } from '@/categories';
import type { ChatStorage } from './chatStorage';
import { appendMessage, buildChatPayload, removeMessage, resetSession, updateMessage, type IdGenerator } from './chatSession';
import { N8nError, type N8nClient } from './n8nClient';
import type { ChatSession, ClientInfo } from './types';
import { toLocalIsoString } from '@/utils/time';

export interface ChatController {
  session: ChatSession | null;
  /** История ещё читается из хранилища. */
  loading: boolean;
  sending: boolean;
  /** Текст последней ошибки (ответ не получен). */
  error: string | null;
  /** Последнее сообщение пользователя не получило ответ — можно повторить. */
  canRetry: boolean;
  send: (text: string) => Promise<void>;
  retry: () => Promise<void>;
  reset: () => Promise<void>;
}

export interface ChatDependencies {
  storage: ChatStorage;
  client: N8nClient | null;
  clientInfo: ClientInfo | null;
  newId: IdGenerator;
}

type State = { category: CategoryId; session: ChatSession } | null;

export function useChat(category: CategoryId, deps: ChatDependencies): ChatController {
  const { storage, client, clientInfo, newId } = deps;
  const [state, setState] = useState<State>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const retryText = useRef<string | null>(null);
  const busyRef = useRef(false);

  // Сессия хранится вместе со своей категорией: при переходе в другой чат старая не мигает на экране,
  // пока читается новая (тогда session === null → loading)
  const session = state?.category === category ? state.session : null;

  useEffect(() => {
    let active = true;
    storage
      .loadSession(category)
      .then((loaded) => {
        if (!active) return;
        // Незавершённый ответ с прошлого запуска больше не ждём
        const messages = loaded.messages.filter((message) => message.status !== 'pending');
        setState((prev) => ({ category, session: prev?.category === category ? prev.session : { ...loaded, messages } }));
      })
      .catch(() => undefined);
    void storage.saveLastCategory(category).catch(() => undefined);
    return () => {
      active = false;
    };
  }, [category, storage]);

  const commit = useCallback(
    (next: ChatSession) => {
      setState({ category: next.category, session: next });
      void storage.saveSession(next).catch(() => undefined);
    },
    [storage],
  );

  /** `withUserMessage` — добавить реплику пользователя (отправка) или только ждать ответ (повтор). */
  const request = useCallback(
    async (text: string, withUserMessage: boolean): Promise<void> => {
      if (!session || !client || !clientInfo) {
        setError('Не заданы адрес сервера или токен — заполните их в настройках.');
        return;
      }
      const pendingId = newId();
      let current = withUserMessage ? appendMessage(session, 'user', text) : session;
      current = appendMessage(current, 'assistant', '', 'pending', () => pendingId);
      commit(current);
      setSending(true);
      setError(null);
      setCanRetry(false);
      retryText.current = text;

      try {
        const payload = buildChatPayload(current, text, { ...clientInfo, now: toLocalIsoString(new Date()) });
        const reply = await client.chat(payload);
        commit(
          updateMessage(current, pendingId, {
            content: reply.output,
            status: undefined,
            reminders: reply.reminders.length ? reply.reminders : undefined,
          }),
        );
      } catch (caught) {
        const message =
          caught instanceof N8nError
            ? caught.message
            : `Не удалось получить ответ${caught instanceof Error && caught.message ? `: ${caught.message}` : ''}`;
        commit(removeMessage(current, pendingId));
        setError(message);
        setCanRetry(true);
      } finally {
        busyRef.current = false;
        setSending(false);
      }
    },
    [session, client, clientInfo, newId, commit],
  );

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || busyRef.current) return;
      busyRef.current = true;
      await request(trimmed, true);
    },
    [request],
  );

  const retry = useCallback(async () => {
    const text = retryText.current;
    if (!text || busyRef.current) return;
    busyRef.current = true;
    await request(text, false);
  }, [request]);

  const reset = useCallback(async () => {
    const current = session ?? (await storage.loadSession(category));
    commit(resetSession(current, newId));
    setError(null);
    setCanRetry(false);
    retryText.current = null;
  }, [category, commit, newId, session, storage]);

  return { session, loading: session === null, sending, error, canRetry, send, retry, reset };
}
