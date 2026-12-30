import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Icon from '@react-native-vector-icons/material-design-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CATEGORIES, type CategoryId } from '@/categories';
import { CategoryCard } from '@/components/CategoryCard';
import { chatStorage } from '@/services';
import { useAppTheme } from '@/theme';

export default function CategoriesScreen() {
  const theme = useAppTheme();
  const [counts, setCounts] = useState<Partial<Record<CategoryId, number>>>({});

  // Счётчики сообщений обновляются при каждом возврате на экран (после чата)
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all(CATEGORIES.map((category) => chatStorage.loadSession(category.id)))
        .then((sessions) => {
          if (!active) return;
          setCounts(Object.fromEntries(sessions.map((session) => [session.category, session.messages.length])));
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: theme.text }]}>AI-ассистент</Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>Выберите сферу — у каждой свой контекст и память</Text>
        </View>
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Настройки"
          style={styles.gear}
        >
          <Icon name="cog-outline" size={26} color={theme.text} />
        </Pressable>
      </View>
      <FlatList
        data={CATEGORIES}
        keyExtractor={(category) => category.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <CategoryCard
            category={item}
            messageCount={counts[item.id] ?? 0}
            onPress={() => router.push(`/chat/${item.id}`)}
          />
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 12 },
  headerText: { flex: 1, gap: 2 },
  title: { fontSize: 28, fontWeight: '800' },
  subtitle: { fontSize: 14 },
  gear: { padding: 8 },
  list: { padding: 8 },
  row: { paddingHorizontal: 4, gap: 12 },
});
