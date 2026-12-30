/**
 * Категории ассистента — единственный источник истины для приложения.
 *
 * Каждой категории соответствует свой чат, своя ветка памяти в n8n (session_id)
 * и свой системный промпт в workflow «AI-ассистент — Чат» (нода «Категория»).
 *
 * Как добавить категорию:
 *   1. Запись сюда (id — латиницей, она же ключ профиля в n8n).
 *   2. В workflow «Чат»: правило в ноде «Категория» + нода «Категория: …» с профилем.
 *   Тест __tests__/categories.test.ts сверяет оба списка и упадёт, если они разошлись.
 */
export const CATEGORIES = [
  {
    id: 'health',
    title: 'Здоровье',
    emoji: '❤️',
    color: '#e5533d',
    hint: 'Сон, питание, привычки, самочувствие',
    starters: ['Как наладить сон?', 'Составь план тренировок на неделю', 'Как снять стресс после работы?'],
  },
  {
    id: 'family',
    title: 'Семья',
    emoji: '👨‍👩‍👧',
    color: '#9b59b6',
    hint: 'Отношения, дети, родители, планы',
    starters: ['Чем заняться с детьми в выходные?', 'Как поговорить с подростком об учёбе?', 'Идеи семейного ужина'],
  },
  {
    id: 'finances',
    title: 'Финансы',
    emoji: '💰',
    color: '#2e9e5b',
    hint: 'Бюджет, накопления, крупные покупки',
    starters: ['Как составить семейный бюджет?', 'Накопить на подушку за год', 'На что смотреть при ипотеке?'],
  },
  {
    id: 'growth',
    title: 'Саморазвитие',
    emoji: '📚',
    color: '#2f7de1',
    hint: 'Цели, привычки, обучение, карьера',
    starters: ['Помоги поставить цель на квартал', 'Как выработать привычку читать?', 'Что освоить для роста в профессии?'],
  },
  {
    id: 'leisure',
    title: 'Отдых',
    emoji: '✈️',
    color: '#e58e26',
    hint: 'Путешествия, хобби, развлечения',
    starters: ['Куда съездить на выходных?', 'Что посмотреть вечером?', 'Идеи хобби для ума и рук'],
  },
  {
    id: 'home',
    title: 'Дом и ремонт',
    emoji: '🏠',
    color: '#8d6e63',
    hint: 'Ремонт, материалы, техника, дача',
    starters: ['С чего начать ремонт квартиры?', 'Рассчитай бюджет на ремонт ванной', 'Как выбрать мастера по электрике?'],
  },
] as const;

export type Category = (typeof CATEGORIES)[number];
export type CategoryId = Category['id'];

const BY_ID = new Map<string, Category>(CATEGORIES.map((category) => [category.id, category]));

export function isCategory(id: unknown): id is CategoryId {
  return typeof id === 'string' && BY_ID.has(id);
}

export function getCategory(id: unknown): Category | undefined {
  return typeof id === 'string' ? BY_ID.get(id) : undefined;
}

/** Первая категория — открывается после установки, пока нет последней сессии. */
export const DEFAULT_CATEGORY: CategoryId = CATEGORIES[0].id;
