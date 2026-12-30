import { useCallback, useEffect, useRef } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import Icon from '@react-native-vector-icons/material-design-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DEFAULT_CATEGORY, getCategory } from '@/categories';
import { useChat } from '@/chat/useChat';
import { useSettings } from '@/settings/SettingsContext';
import { chatStorage } from '@/services';
import { newId } from '@/device/deviceId';
import { MessageBubble } from '@/components/MessageBubble';
import { Composer } from '@/components/Composer';
import { useAppTheme } from '@/theme';

export default function ChatScreen() {
  const { category: rawCategory } = useLocalSearchParams<{ category: string }>();
  const category = getCategory(rawCategory) ?? null;
  const theme = useAppTheme();
  const { client, clientInfo, settings } = useSettings();
  const chat = useChat(category?.id ?? DEFAULT_CATEGORY, { storage: chatStorage, client, clientInfo, newId });
  const listRef = useRef<FlatList>(null);
  const messages = chat.session?.messages ?? [];

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, []);

  useEffect(() => {
    if (messages.length) scrollToEnd();
  }, [messages.length, chat.sending, scrollToEnd]);

  const startNewChat = useCallback(() => {
    Alert.alert('Новый диалог', 'История этого чата будет очищена, ассистент начнёт с чистого листа. Продолжить?', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Начать', style: 'destructive', onPress: () => void chat.reset() },
    ]);
  }, [chat]);

  if (!category) return <Redirect href="/categories" />;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={[styles.header, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/categories'))}
          accessibilityRole="button"
          accessibilityLabel="Назад к категориям"
          style={styles.headerButton}
        >
          <Icon name="arrow-left" size={24} color={theme.text} />
        </Pressable>
        <Pressable style={styles.headerTitle} onPress={() => router.replace('/categories')} accessibilityRole="button" accessibilityLabel="Все категории">
          <Text style={styles.emoji}>{category.emoji}</Text>
          <View style={styles.titleText}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
              {category.title}
            </Text>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
              Личный ассистент
            </Text>
          </View>
        </Pressable>
        <Pressable
          onPress={startNewChat}
          accessibilityRole="button"
          accessibilityLabel="Новый диалог"
          style={styles.headerButton}
          disabled={messages.length === 0 || chat.sending}
        >
          <Icon name="plus-circle-outline" size={24} color={messages.length === 0 ? theme.textSecondary : theme.text} />
        </Pressable>
        <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel="Настройки" style={styles.headerButton}>
          <Icon name="cog-outline" size={24} color={theme.text} />
        </Pressable>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(message) => message.id}
          renderItem={({ item }) => <MessageBubble message={item} />}
          ListEmptyComponent={<EmptyState category={category} onPick={(text) => void chat.send(text)} />}
          contentContainerStyle={[styles.list, messages.length === 0 && styles.listEmpty]}
          onContentSizeChange={() => messages.length > 0 && scrollToEnd()}
          onLayout={() => messages.length > 0 && scrollToEnd()}
          keyboardShouldPersistTaps="handled"
        />

        {chat.error && (
          <View style={[styles.error, { backgroundColor: theme.dangerSoft }]}>
            <Icon name="alert-circle" size={20} color={theme.danger} />
            <Text style={[styles.errorText, { color: theme.danger }]} selectable>
              {chat.error}
            </Text>
            {chat.canRetry && (
              <Pressable onPress={() => void chat.retry()} accessibilityRole="button" style={styles.retry}>
                <Text style={[styles.retryText, { color: theme.danger }]}>Повторить</Text>
              </Pressable>
            )}
          </View>
        )}

        <Composer lang={settings.speechLocale} sending={chat.sending} onSend={chat.send} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function EmptyState({ category, onPick }: { category: ReturnType<typeof getCategory> & object; onPick: (text: string) => void }) {
  const theme = useAppTheme();
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyEmoji}>{category.emoji}</Text>
      <Text style={[styles.emptyTitle, { color: theme.text }]}>{category.title}</Text>
      <Text style={[styles.emptyHint, { color: theme.textSecondary }]}>
        {category.hint}. Напишите голосом или текстом — ассистент помнит этот диалог. Чтобы получить напоминание, скажите «напомни …».
      </Text>
      <Text style={[styles.startersTitle, { color: theme.textSecondary }]}>Или начните с примера:</Text>
      {category.starters.map((text) => (
        <Pressable
          key={text}
          onPress={() => onPick(text)}
          accessibilityRole="button"
          style={[styles.starter, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Text style={[styles.starterText, { color: theme.text }]}>{text}</Text>
          <Icon name="chevron-right" size={16} color={theme.textSecondary} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6, paddingVertical: 8, borderBottomWidth: 1 },
  headerButton: { paddingHorizontal: 10, paddingVertical: 8 },
  headerTitle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  emoji: { fontSize: 22 },
  titleText: { flex: 1 },
  title: { fontSize: 17, fontWeight: '700' },
  subtitle: { fontSize: 12 },
  list: { paddingHorizontal: 4, paddingVertical: 12 },
  listEmpty: { flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  emptyEmoji: { fontSize: 48 },
  emptyTitle: { fontSize: 22, fontWeight: '800' },
  emptyHint: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  startersTitle: { fontSize: 13, marginTop: 12 },
  starter: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, width: '100%' },
  starterText: { flex: 1, fontSize: 14 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12, marginTop: 8, padding: 12, borderRadius: 12 },
  errorText: { flex: 1, fontSize: 14 },
  retry: { paddingVertical: 4 },
  retryText: { fontSize: 14, fontWeight: '700' },
});
