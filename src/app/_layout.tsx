import { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { SettingsProvider, useSettings } from '@/settings/SettingsContext';
import { usePushRegistration } from '@/push/usePushRegistration';
import { categoryFromNotificationData } from '@/push/pushData';

// Заставку держим, пока не прочитаются настройки
SplashScreen.preventAutoHideAsync().catch(() => undefined);

// Каждое уведомление обрабатываем один раз: хук возвращает ответ при каждом изменении
const handledNotifications = new Set<string>();

/** Тап по уведомлению открывает чат его категории (и при холодном старте, и когда приложение в фоне). */
function navigateFromNotification(response: Notifications.NotificationResponse): void {
  const identifier = response.notification.request.identifier;
  if (handledNotifications.has(identifier)) return;
  handledNotifications.add(identifier);
  if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  const category = categoryFromNotificationData(response.notification.request.content.data);
  router.navigate(category ? `/chat/${category}` : '/categories');
}

function useNotificationTap(): void {
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    Notifications.getLastNotificationResponseAsync()
      .then((last) => last && navigateFromNotification(last))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (response) navigateFromNotification(response);
  }, [response]);
}

function RootNavigator() {
  const { loaded, configured, client, clientInfo } = useSettings();
  // Регистрирует push-токен в n8n, как только настройки заполнены
  usePushRegistration(client, clientInfo, loaded && configured);
  useNotificationTap();

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => undefined);
  }, [loaded]);

  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}

export default function RootLayout() {
  return (
    <SettingsProvider>
      <RootNavigator />
    </SettingsProvider>
  );
}
