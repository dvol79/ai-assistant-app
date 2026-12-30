/**
 * Голосовой ввод на устройстве: Android SpeechRecognizer / iOS SFSpeechRecognizer (expo-speech-recognition).
 * Один запуск — одна фраза: распознаватель сам останавливается после паузы, финальный текст уходит в `onFinal`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import type { ExpoSpeechRecognitionErrorCode } from 'expo-speech-recognition/build/ExpoSpeechRecognitionModule.types';

const ERROR_MESSAGES: Partial<Record<ExpoSpeechRecognitionErrorCode, string>> = {
  'not-allowed': 'Доступ к микрофону запрещён. Разрешите его в настройках устройства.',
  'service-not-allowed': 'Распознавание речи запрещено на устройстве.',
  'audio-capture': 'Микрофон недоступен или занят другим приложением.',
  network: 'Для распознавания речи нужна сеть.',
  'no-speech': 'Речь не услышана — попробуйте ближе к микрофону.',
  'speech-timeout': 'Слишком долгая пауза. Попробуйте ещё раз.',
  'language-not-supported': 'Выбранный язык не поддерживается распознаванием на этом устройстве.',
  busy: 'Распознаватель занят. Попробуйте через секунду.',
  'too-many-requests': 'Слишком много запросов. Подождите немного.',
  interrupted: 'Распознавание прервано.',
};

export interface SpeechInput {
  /** Распознавание доступно на устройстве. */
  supported: boolean;
  listening: boolean;
  /** Промежуточный текст, пока пользователь говорит. */
  interim: string;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
}

export function useSpeechInput(lang: string, onFinal: (text: string) => void): SpeechInput {
  const [supported] = useState(() => ExpoSpeechRecognitionModule.isRecognitionAvailable());
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const onFinalRef = useRef(onFinal);
  const langRef = useRef(lang);

  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);
  useSpeechRecognitionEvent('start', () => {
    setListening(true);
    setInterim('');
    setError(null);
  });

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results.map((result) => result.transcript).join(' ');
    if (event.isFinal) {
      if (transcript.trim()) onFinalRef.current(transcript.trim());
      setInterim('');
    } else {
      setInterim(transcript);
    }
  });

  useSpeechRecognitionEvent('error', (event) => {
    // Ошибка «client» возникает при остановке до финала — это не сбой
    if (event.error === 'client' || event.error === 'aborted') return;
    setError(ERROR_MESSAGES[event.error] ?? `Распознавание речи: ${event.message || event.error}`);
  });

  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    setInterim('');
  });

  const start = useCallback(async () => {
    setError(null);
    const permission = await ExpoSpeechRecognitionModule.getPermissionsAsync();
    if (!permission.granted) {
      const requested = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!requested.granted) {
        setError('Нужен доступ к микрофону и распознаванию речи. Разрешите его в настройках устройства.');
        return;
      }
    }
    try {
      ExpoSpeechRecognitionModule.start({
        lang: langRef.current,
        interimResults: true,
        continuous: false,
        addsPunctuation: true,
      });
    } catch {
      setError('Не удалось запустить распознавание речи.');
    }
  }, []);

  const stop = useCallback(() => {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      setListening(false);
    }
  }, []);

  return { supported, listening, interim, error, start, stop };
}
