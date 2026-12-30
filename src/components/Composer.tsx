import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Icon from '@react-native-vector-icons/material-design-icons';
import { useAppTheme } from '@/theme';
import { useSpeechInput } from '@/voice/useSpeechInput';

interface Props {
  /** Язык распознавания, напр. `ru-RU`. */
  lang: string;
  sending: boolean;
  onSend: (text: string) => Promise<void>;
}

/**
 * Поле ввода с микрофоном и кнопкой отправки.
 * Распознанная фраза попадает в поле (к уже набранному тексту) — пользователь правит и отправляет.
 * Пока идёт запись, промежуточный текст показываем в поле серым.
 */
export function Composer({ lang, sending, onSend }: Props) {
  const theme = useAppTheme();
  const [text, setText] = useState('');

  const applySpokenText = useCallback((spoken: string) => {
    setText((current) => (current.trim() ? `${current.trim()} ${spoken}` : spoken));
  }, []);
  const speech = useSpeechInput(lang, applySpokenText);

  const submit = useCallback(async () => {
    const value = text.trim();
    if (!value || sending) return;
    setText('');
    await onSend(value);
  }, [text, sending, onSend]);

  const toggleSpeech = useCallback(async () => {
    if (speech.listening) {
      speech.stop();
      return;
    }
    await speech.start();
  }, [speech]);

  const canSend = Boolean(text.trim()) && !sending;
  const displayValue = speech.listening && speech.interim ? `${text.trimEnd()} ${speech.interim}`.trim() : text;

  return (
    <View style={[styles.wrap, { borderColor: theme.border, backgroundColor: theme.surface }]}>
      {speech.error && (
        <Text style={[styles.speechError, { color: theme.danger }]} numberOfLines={2}>
          {speech.error}
        </Text>
      )}
      <View style={styles.row}>
        {speech.supported && (
          <Pressable
            onPress={() => void toggleSpeech()}
            accessibilityRole="button"
            accessibilityLabel={speech.listening ? 'Остановить запись' : 'Голосовой ввод'}
            style={styles.iconButton}
          >
            {speech.listening ? (
              <Icon name="stop" size={28} color={theme.danger} />
            ) : (
              <Icon name="microphone-outline" size={28} color={theme.primary} />
            )}
          </Pressable>
        )}
        <TextInput
          value={displayValue}
          onChangeText={setText}
          placeholder={speech.listening ? 'Говорите…' : 'Напишите ассистенту'}
          placeholderTextColor={theme.textSecondary}
          style={[styles.input, { color: speech.listening && speech.interim ? theme.textSecondary : theme.text }]}
          multiline
          maxLength={4000}
          accessibilityLabel="Сообщение ассистенту"
        />
        <Pressable
          onPress={() => void submit()}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="Отправить"
          style={({ pressed }) => [styles.iconButton, !canSend && styles.disabled, pressed && { opacity: 0.7 }]}
        >
          {sending ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <Icon name="arrow-up-circle" size={32} color={canSend ? theme.primary : theme.textSecondary} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderTopWidth: 1, paddingHorizontal: 6, paddingTop: 6, paddingBottom: 8 },
  speechError: { fontSize: 12, paddingHorizontal: 10, paddingTop: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  input: { flex: 1, fontSize: 16, lineHeight: 22, maxHeight: 120, paddingHorizontal: 8, paddingTop: 10, paddingBottom: 8 },
  iconButton: { paddingHorizontal: 6, paddingVertical: 8 },
  disabled: { opacity: 0.6 },
});
