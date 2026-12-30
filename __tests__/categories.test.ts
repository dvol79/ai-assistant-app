/**
 * Синхронизация приложения с workflow n8n: категории, пути вебхуков, каналы push.
 * JSON-файлы — источник истины (экспорт из n8n); тест падает, когда их правят без приложения (и наоборот).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CATEGORIES } from '@/categories';

const workflowsDir = resolve(__dirname, '..', 'n8n', 'workflows');

interface WorkflowJson {
  name: string;
  nodes: Array<{ name: string; type: string; parameters: Record<string, unknown>; connections?: unknown }>;
  connections: Record<string, unknown>;
}

function load(fileName: string): WorkflowJson {
  return JSON.parse(readFileSync(resolve(workflowsDir, fileName), 'utf8')) as WorkflowJson;
}

function allStrings(value: unknown, found: string[] = []): string[] {
  if (typeof value === 'string') found.push(value);
  else if (Array.isArray(value)) value.forEach((v) => allStrings(v, found));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => allStrings(v, found));
  return found;
}

const appCategoryIds = CATEGORIES.map((c) => c.id).sort();

describe('workflow «AI-ассистент — Чат»', () => {
  const chat = load('AI-ассистент — Чат.json');

  test('правила ноды «Категория» совпадают с категориями приложения (+ fallback «general»)', () => {
    const switchNode = chat.nodes.find((n) => n.name === 'Категория');
    expect(switchNode?.type).toBe('n8n-nodes-base.switch');
    const params = switchNode!.parameters as { rules: { values: Array<{ outputKey: string }> }; options: { fallbackOutput: string; fallbackOutputName: string } };
    const ruleIds = params.rules.values.map((r) => r.outputKey).sort();
    expect(ruleIds).toEqual(appCategoryIds);
    // Без явного extra n8n 3.6.6 роняет сообщения неизвестной категории
    expect(params.options.fallbackOutput).toBe('extra');
    expect(params.options.fallbackOutputName).toBe('general');
  });

  test('на каждую категорию есть нода с системным промптом, и все они ведут в ответ', () => {
    const outputs = chat.connections['Категория'] as { main: Array<Array<{ node: string }>> };
    const targets = outputs.main.map((branch) => branch[0]!.node);
    const categoryNodes = targets.filter((name) => name !== 'Категория: 🧭 Общий');
    expect(categoryNodes).toHaveLength(CATEGORIES.length);
    for (const node of categoryNodes) {
      const params = chat.nodes.find((n) => n.name === node)!.parameters as { assignments: { assignments: Array<{ name: string; value: string }> } };
      const field = params.assignments.assignments.find((a) => a.name === 'category_system');
      expect(field?.value.startsWith('=')).toBe(true);
      expect(field!.value.length).toBeGreaterThan(200);
      expect((chat.connections[node] as { main: Array<Array<{ node: string }>> }).main[0]![0]!.node).toBe('Ответ ассистента');
    }
  });

  test('у каждой сквозной ноды есть выход — выполнение не оборвётся до «Ответ вебхуку»', () => {
    const terminal = new Set(['Ответ', 'Ответ: понг', 'Ответ вебхуку']);
    const subNodes = new Set(['LiteLLM (OpenAI Chat Model)', 'LiteLLM (парсер напоминаний)', 'Память диалога (Postgres)']);
    for (const node of chat.nodes) {
      if (node.type.includes('stickyNote') || subNodes.has(node.name) || terminal.has(node.name)) continue;
      expect(chat.connections[node.name]).toBeDefined();
    }
  });

  test('контракт запроса/ответа, зашитый в приложение, совпадает с workflow', () => {
    const webhook = chat.nodes.find((n) => n.type === 'n8n-nodes-base.webhook')!.parameters as { path: string; authentication: string };
    expect(webhook.path).toBe('ai-assistant-chat');
    expect(webhook.authentication).toBe('headerAuth');

    const strings = allStrings(chat.nodes.map((n) => n.parameters));
    expect(strings.some((s) => s.includes('$json.body.message'))).toBe(true);
    expect(strings.some((s) => s.includes('$json.body.session_id'))).toBe(true);
    expect(strings.some((s) => s.includes('$json.body.category'))).toBe(true);
    expect(strings.some((s) => s.includes('$json.body.client?.now'))).toBe(true);
    // Пустое сообщение → {pong: true}: так работает «Проверить соединение»
    expect(strings).toContain('={{ $json.message.length === 0 }}');
  });
});

describe('push: каналы и вебхуки', () => {
  test('регистрация push-токена: путь, обязательные поля, upsert', () => {
    const register = load('AI-ассистент — Регистрация push-токена.json');
    const webhook = register.nodes.find((n) => n.type === 'n8n-nodes-base.webhook')!.parameters as { path: string; authentication: string };
    expect(webhook.path).toBe('ai-assistant-push-register');
    expect(webhook.authentication).toBe('headerAuth');
    const sql = allStrings(register.nodes.map((n) => n.parameters)).find((s) => s.includes('INSERT INTO app.ai_assistant_devices'));
    expect(sql).toContain('ON CONFLICT (device_id) DO UPDATE');
    expect(sql).toContain('COALESCE(EXCLUDED.device_push_token, d.device_push_token)');
    for (const column of ['device_id', 'expo_push_token', 'device_push_token', 'platform', 'app_version', 'timezone', 'locale']) {
      expect(sql).toContain(column);
    }
  });

  test('каналы push в workflow совпадают с каналами приложения', () => {
    const pushService = readFileSync(resolve(__dirname, '..', 'src', 'push', 'pushService.ts'), 'utf8');
    expect(pushService).toContain("export const CHANNEL_REMINDERS = 'reminders'");
    expect(pushService).toContain("export const CHANNEL_GENERAL = 'general'");

    const reminders = load('AI-ассистент — Напоминания.json');
    const strings = allStrings(reminders.nodes.map((n) => n.parameters));
    expect(strings.some((s) => s.includes("channelId: 'reminders'"))).toBe(true);
    expect(strings.some((s) => s.includes("'aiassistant://chat/'"))).toBe(true);
    expect(strings.some((s) => s.includes('https://exp.host/--/api/v2/push/send'))).toBe(true);
    // Отправленные помечаются сразу — без дублей при наложении запусков
    expect(strings.some((s) => s.includes('FOR UPDATE OF r SKIP LOCKED'))).toBe(true);

    for (const name of ['AI-ассистент — Тест push.json', 'AI-ассистент — Утреннее сообщение.json']) {
      const test = allStrings(load(name).nodes.map((n) => n.parameters));
      expect(test.some((s) => s.includes("channelId: 'general'"))).toBe(true);
    }
  });

  test('SQL-миграция создаёт обе таблицы в схеме app', () => {
    const sql = readFileSync(resolve(__dirname, '..', 'n8n', 'sql', '001_ai_assistant.sql'), 'utf8');
    expect(sql).toContain('CREATE SCHEMA IF NOT EXISTS app');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS app.ai_assistant_devices');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS app.ai_assistant_reminders');
  });
});
