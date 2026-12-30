/**
 * Push-уведомления: канал Android, разрешения, токены, регистрация в n8n и разбор данных уведомления.
 *
 * Схема: приложение получает Expo push token → регистрирует его в n8n
 * (`/webhook/ai-assistant-push-register`) → любой workflow шлёт push через Expo push service.
 */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import type { ClientInfo, PushRegistration } from '@/chat/types';

/** Каналы должны совпадать с `channelId` в push-запросах workflow. */
export const CHANNEL_GENERAL = 'general';
export const CHANNEL_REMINDERS = 'reminders';

export type PermissionState = 'granted' | 'denied' | 'undetermined';

/** Открытое приложение показывает уведомление баннером, а не проглатывает его. */
export function configureForegroundHandling(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Каналы Android. На Android 13+ диалог разрешения не появится, пока не создан хотя бы один канал. */
export async function createChannels(): Promise<void> {
  if (Device.osName !== 'Android') return;
  await Promise.all([
    Notifications.setNotificationChannelAsync(CHANNEL_REMINDERS, {
      name: 'Напоминания',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
    }),
    Notifications.setNotificationChannelAsync(CHANNEL_GENERAL, {
      name: 'Общие уведомления',
      importance: AndroidImportance.DEFAULT,
    }),
  ]);
}

export async function getPermissionState(): Promise<PermissionState> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status === 'granted') return 'granted';
  if (status === 'denied') return 'denied';
  return 'undetermined';
}

export async function requestNotificationPermission(): Promise<boolean> {
  await createChannels();
  if ((await getPermissionState()) === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export interface PushTokens {
  expoPushToken: string | null;
  devicePushToken: string | null;
}

/**
 * Expo push token (для отправки через exp.host) и «сырой» FCM/APNs-токен.
 * На эмуляторе и без google-services.json возвращаются `null` — чат продолжает работать.
 */
export async function getPushTokens(): Promise<PushTokens> {
  if (!Device.isDevice) return { expoPushToken: null, devicePushToken: null };
  await createChannels();

  let devicePushToken: string | null = null;
  try {
    devicePushToken = (await Notifications.getDevicePushTokenAsync()).data;
  } catch {
    devicePushToken = null;
  }

  const projectId = readProjectId();
  try {
    const expoPushToken = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
    return { expoPushToken, devicePushToken };
  } catch {
    return { expoPushToken: null, devicePushToken };
  }
}

/** EAS project id — из app.config (`extra.eas.projectId`, добавляется `eas init`). */
function readProjectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined;
  const projectId = extra?.eas?.projectId;
  return typeof projectId === 'string' && projectId ? projectId : undefined;
}

export function buildPushRegistration(tokens: PushTokens, client: ClientInfo): PushRegistration | null {
  if (!tokens.expoPushToken) return null;
  return {
    device_id: client.deviceId,
    expo_push_token: tokens.expoPushToken,
    device_push_token: tokens.devicePushToken,
    platform: client.platform,
    app_version: client.appVersion,
    timezone: client.timezone,
    locale: client.locale,
  };
}
