/** Разбор данных push-уведомления, которые присылают workflow n8n (поле `data`). Без нативных модулей. */
import { isCategory, type CategoryId } from '@/categories';

/** Куда вести по тапу: `data.url` (`aiassistant://chat/<категория>`) или `data.category`. */
export function categoryFromNotificationData(data: unknown): CategoryId | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  const fromUrl = typeof record.url === 'string' ? record.url.split('/chat/')[1]?.split(/[?#]/)[0] : undefined;
  const candidate = fromUrl ?? (typeof record.category === 'string' ? record.category : undefined);
  return isCategory(candidate) ? candidate : null;
}
