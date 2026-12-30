import { categoryFromNotificationData } from '@/push/pushData';
import { CATEGORIES, DEFAULT_CATEGORY, getCategory, isCategory } from '@/categories';

describe('данные push-уведомления', () => {
  test('url вида aiassistant://chat/<категория>', () => {
    expect(categoryFromNotificationData({ url: 'aiassistant://chat/family', category: 'family', type: 'reminder' })).toBe('family');
    expect(categoryFromNotificationData({ url: 'aiassistant://chat/health?x=1#y' })).toBe('health');
  });

  test('только category', () => {
    expect(categoryFromNotificationData({ category: 'leisure' })).toBe('leisure');
  });

  test('неизвестная категория, мусор, отсутствие данных → null', () => {
    expect(categoryFromNotificationData({ url: 'aiassistant://chat/general', category: 'general' })).toBeNull();
    expect(categoryFromNotificationData({ category: 'nope' })).toBeNull();
    expect(categoryFromNotificationData({})).toBeNull();
    expect(categoryFromNotificationData(null)).toBeNull();
    expect(categoryFromNotificationData('string')).toBeNull();
    expect(categoryFromNotificationData({ url: 42, category: [] })).toBeNull();
  });
});

describe('категории', () => {
  test('ровно шесть, id уникальны и латиницей, у каждой есть подсказки', () => {
    expect(CATEGORIES).toHaveLength(6);
    const ids = CATEGORIES.map((c) => c.id);
    expect(new Set(ids).size).toBe(6);
    for (const category of CATEGORIES) {
      expect(category.id).toMatch(/^[a-z]+$/);
      expect(category.title.length).toBeGreaterThan(2);
      expect(category.starters.length).toBeGreaterThanOrEqual(2);
    }
    expect(DEFAULT_CATEGORY).toBe('health');
  });

  test('getCategory / isCategory', () => {
    expect(getCategory('finances')?.title).toBe('Финансы');
    expect(getCategory('xxx')).toBeUndefined();
    expect(getCategory(undefined)).toBeUndefined();
    expect(isCategory('home')).toBe(true);
    expect(isCategory('General')).toBe(false);
  });
});
