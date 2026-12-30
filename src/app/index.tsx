import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { useSettings } from '@/settings/SettingsContext';
import { chatStorage } from '@/services';
import { useAppTheme } from '@/theme';

/** Точка входа: открывает последний чат (сессия сохраняется), либо список категорий, либо настройки при первом запуске. */
export default function Index() {
  const { loaded, configured } = useSettings();
  const theme = useAppTheme();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!loaded) return;
    chatStorage
      .loadLastCategory()
      .then((category) => router.replace(!configured ? '/settings' : category ? `/chat/${category}` : '/categories'))
      .catch(() => router.replace('/categories'))
      .finally(() => setReady(true));
  }, [loaded, configured]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center' }}>
      {ready ? null : <ActivityIndicator color={theme.primary} />}
    </View>
  );
}
