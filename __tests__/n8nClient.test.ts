import { DEFAULT_TIMEOUT_MS, N8nClient, N8nError, type FetchLike } from '@/chat/n8nClient';

const config = { baseUrl: 'http://10.8.65.72:5678/', token: 'secret-token', timeoutMs: 5000 };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function recordingFetch(status: number, body: unknown, log: { url?: string; init?: RequestInit }[] = []): FetchLike {
  return async (input, init) => {
    log.push({ url: input, init });
    return jsonResponse(status, body);
  };
}

const payload = { message: 'Привет', session_id: 'ai-assistant:health:1', category: 'health' as const, client: { device_id: 'd', now: '', timezone: 'UTC', platform: 'android' as const, locale: 'ru', app_version: '1' } };

describe('N8nClient: запрос', () => {
  test('адрес без лишнего слеша, Bearer-токен и JSON-заголовки', async () => {
    const log: { url?: string; init?: RequestInit }[] = [];
    const client = new N8nClient(config, recordingFetch(200, { output: 'Привет!', reminders_created: [] }, log));
    const reply = await client.chat(payload);
    expect(reply.output).toBe('Привет!');
    expect(log).toHaveLength(1);
    expect(log[0]!.url).toBe('http://10.8.65.72:5678/webhook/ai-assistant-chat');
    const headers = log[0]!.init!.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer secret-token');
    expect(headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(log[0]!.init!.body as string)).toEqual(payload);
    expect(client.isConfigured).toBe(true);
  });

  test('не настроен — ошибка до запроса', async () => {
    let called = 0;
    const client = new N8nClient({ baseUrl: '', token: 'x' }, async () => {
      called += 1;
      return jsonResponse(200, {});
    });
    await expect(client.chat(payload)).rejects.toMatchObject({ kind: 'notConfigured' });
    expect(called).toBe(0);
  });

  test('пустой ответ — invalid (workflow без ноды ответа)', async () => {
    const client = new N8nClient(config, async () => new Response('', { status: 200 }));
    await expect(client.chat(payload)).rejects.toMatchObject({ kind: 'invalid' });
  });

  test('не-JSON ответ отдаётся как строка', async () => {
    const client = new N8nClient(config, async () => new Response('голый текст', { status: 200 }));
    await expect(client.chat(payload)).resolves.toEqual({ output: 'голый текст', reminders: [] });
  });
});

describe('N8nClient: ошибки', () => {
  test.each([
    [401, 'auth'],
    [403, 'auth'],
    [404, 'notFound'],
    [500, 'http'],
    [502, 'http'],
  ])('HTTP %i → kind %s', async (status, kind) => {
    const client = new N8nClient(config, recordingFetch(status as number, { message: 'Workflow failed' }));
    const error = await client.chat(payload).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(N8nError);
    expect(error).toMatchObject({ kind, status });
    if (status === 500) expect((error as N8nError).message).toContain('Workflow failed');
  });

  test('таймаут: fetch отклоняется по сигналу', async () => {
    const hanging: FetchLike = (_input, init) =>
      new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const e = new Error('The operation was aborted');
          e.name = 'AbortError';
          reject(e);
        });
      });
    const client = new N8nClient({ ...config, timeoutMs: 50 }, hanging);
    const error = await client.chat(payload).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: 'timeout' });
    expect((error as N8nError).message).toContain('0 с');
  });

  test('сеть недоступна → network', async () => {
    const client = new N8nClient(config, async () => {
      throw new TypeError('Network request failed');
    });
    await expect(client.chat(payload)).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('N8nClient: ping и регистрация push', () => {
  test('ping: пустое сообщение, короткий таймаут, {pong:true}', async () => {
    const log: { url?: string; init?: RequestInit }[] = [];
    const client = new N8nClient(config, recordingFetch(200, { pong: true, category: 'general' }, log));
    await expect(client.ping()).resolves.toBe(true);
    expect(JSON.parse(log[0]!.init!.body as string)).toEqual({ message: '', session_id: 'ai-assistant:ping', category: 'general' });

    const silent = new N8nClient(config, recordingFetch(200, { output: 'не понг' }));
    await expect(silent.ping()).resolves.toBe(false);
    await expect(new N8nClient(config, recordingFetch(403, {})).ping()).rejects.toMatchObject({ kind: 'auth' });
  });

  test('регистрация: ok true / ошибка из n8n / HTTP-ошибка', async () => {
    const registration = { device_id: 'd1', expo_push_token: 'ExponentPushToken[abc]', platform: 'android' as const, app_version: '1.0.0', timezone: 'UTC', locale: 'ru-RU' };
    const log: { url?: string; init?: RequestInit }[] = [];
    await expect(new N8nClient(config, recordingFetch(200, { ok: true, device_id: 'd1' }, log)).registerPush(registration)).resolves.toEqual({ ok: true });
    expect(log[0]!.url).toBe('http://10.8.65.72:5678/webhook/ai-assistant-push-register');
    await expect(new N8nClient(config, recordingFetch(400, { ok: false, error: 'Нужны device_id и expo_push_token' })).registerPush(registration)).resolves.toEqual({ ok: false, error: 'Нужны device_id и expo_push_token' });
    await expect(new N8nClient(config, recordingFetch(500, {})).registerPush(registration)).rejects.toMatchObject({ kind: 'http' });
  });

  test('таймаут по умолчанию — две минуты: LLM может думать долго', () => {
    expect(DEFAULT_TIMEOUT_MS).toBe(120_000);
  });
});
