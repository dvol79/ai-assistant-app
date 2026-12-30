import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from '@react-native-vector-icons/material-design-icons';
import type { Category } from '@/categories';
import { useAppTheme } from '@/theme';

interface Props {
  category: Category;
  /** Сколько сообщений уже есть в чате этой категории. */
  messageCount: number;
  onPress: () => void;
}

export function CategoryCard({ category, messageCount, onPress }: Props) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${category.title}: ${category.hint}`}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.surface, borderColor: pressed ? category.color : theme.border },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: `${category.color}22` }]}>
        <Text style={styles.emoji}>{category.emoji}</Text>
      </View>
      <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
        {category.title}
      </Text>
      <Text style={[styles.hint, { color: theme.textSecondary }]} numberOfLines={2}>
        {category.hint}
      </Text>
      <View style={styles.footer}>
        {messageCount > 0 ? (
          <Text style={[styles.count, { color: theme.primary }]}>
            {messageCount} {plural(messageCount, 'сообщение', 'сообщения', 'сообщений')}
          </Text>
        ) : (
          <Text style={[styles.count, { color: theme.textSecondary }]}>Новый диалог</Text>
        )}
        <Icon name="chevron-right" size={16} color={theme.textSecondary} />
      </View>
    </Pressable>
  );
}

function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
    minHeight: 150,
  },
  pressed: { transform: [{ scale: 0.98 }] },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emoji: { fontSize: 24 },
  title: { fontSize: 16, fontWeight: '700' },
  hint: { fontSize: 13, lineHeight: 17 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 6 },
  count: { fontSize: 12 },
});
