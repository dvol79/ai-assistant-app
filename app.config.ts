import type { ConfigContext, ExpoConfig } from 'expo/config';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Конфигурация Expo (Prebuild/EAS Build).
 *
 * EXPO_PUBLIC_ALLOW_HTTP=0 запрещает открытый http:// — так делают, когда n8n опубликован
 * за nginx с TLS. По умолчанию (1) разрешаем: n8n в локальной сети работает по http.
 * google-services.json (Firebase) подключается, только если файл лежит в корне проекта —
 * без push сборка проходит, уведомления просто не регистрируются.
 */
const allowHttp = process.env.EXPO_PUBLIC_ALLOW_HTTP !== '0';
const hasGoogleServices = existsSync(resolve(process.cwd(), 'google-services.json'));

const plugins: NonNullable<ExpoConfig['plugins']> = [
  'expo-router',
  ['expo-splash-screen', { backgroundColor: '#1f2a44', image: './assets/splash-icon.png', imageWidth: 160 }],
  ['expo-notifications', { icon: './assets/notification-icon.png', color: '#4f7cff', defaultChannel: 'general' }],
  [
    'expo-speech-recognition',
    {
      microphonePermission: 'Приложение использует микрофон, чтобы превратить вашу речь в текст в чате.',
      speechRecognitionPermission: 'Приложение использует распознавание речи, чтобы превратить вашу речь в текст в чате.',
    },
  ],
];
if (allowHttp) plugins.push(['expo-build-properties', { android: { usesCleartextTraffic: true } }]);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'AI-ассистент',
  slug: 'ai-assistent',
  scheme: 'aiassistant',
  version: '1.0.0',
  platforms: ['ios', 'android'],
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  android: {
    package: 'ru.agat.aiassistant',
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#1f2a44',
    },
    ...(hasGoogleServices ? { googleServicesFile: './google-services.json' } : {}),
  },
  ios: {
    bundleIdentifier: 'ru.agat.aiassistant',
    supportsTablet: false,
  },
  plugins,
  experiments: {
    reactCompiler: true,
  },
});
