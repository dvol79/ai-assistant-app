import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Icon from '@react-native-vector-icons/material-design-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { StyleProp, ViewStyle } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useSettings } from '@/settings/SettingsContext';
import { SPEECH_LOCALES, BUILD_DEFAULTS, type SpeechLocale } from '@/settings/settingsStorage';
import { usePushRegistration } from '@/push/usePushRegistration';
import { createN8nClient, N8nError } from '@/chat/n8nClient';
import { describeServerUrlProblem, normalizeServerUrl } from '@/storage/types';
import { useAppTheme } from '@/theme';
import { formatMessageTime } from '@/utils/time';

type CheckState = { kind: 'idle' } | { kind: 'running' } | { kind: 'ok'; message: string } | { kind: 'fail'; message: string };

const LOCALE_LABELS: Record<SpeechLocale, string> = {
  'ru-RU': 'Русский',
  'en-US': 'English',
  'uk-UA': 'Українська',
  'be-BY': 'Беларуская',
  'kk-KZ': 'Қазақша',
};

export default function SettingsScreen() {
  const theme = useAppTheme();
  const { settings, save, client, clientInfo, configured } = useSettings();
  const { status: push, requestPermission, register } = usePushRegistration(client, clientInfo, configured);

  const [serverUrl, setServerUrl] = useState(settings.serverUrl);
  const [apiToken, setApiToken] = useState(settings.apiToken);
  const [showToken, setShowToken] = useState(false);
  const [speechLocale, setSpeechLocale] = useState<SpeechLocale>(settings.speechLocale);
  const [saving, setSaving] = useState(false);
  const [check, setCheck] = useState<CheckState>({ kind: 'idle' });

  const dirty = serverUrl !== settings.serverUrl || apiToken !== settings.apiToken || speechLocale !== settings.speechLocale;
  const urlProblem = describeServerUrlProblem(serverUrl);
  const tokenProblem = apiToken.trim() ? null : 'Укажите токен — значение из credential «AI-ассистент (Bearer)» в n8n';
  const formProblem = urlProblem ?? tokenProblem;

  const saveSettings = async (): Promise<void> => {
    if (formProblem) return;
    setSaving(true);
    try {
      await save({ serverUrl: normalizeServerUrl(serverUrl), apiToken: apiToken.trim(), speechLocale });
    } finally {
      setSaving(false);
    }
  };

  const checkConnection = async (): Promise<void> => {
    setCheck({ kind: 'running' });
    try {
      if (dirty) await saveSettings();
      const probe = createN8nClient({ baseUrl: serverUrl, token: apiToken });
      const ok = await probe.ping();
      setCheck(
        ok
          ? { kind: 'ok', message: 'Соединение и токен в порядке.' }
          : { kind: 'fail', message: 'n8n ответил, но не подтвердил связь. Проверьте адрес вебхука.' },
      );
    } catch (error) {
      setCheck({ kind: 'fail', message: error instanceof N8nError ? error.message : 'Не удалось подключиться.' });
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={[styles.header, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Назад" style={styles.headerButton}>
          <Icon name="arrow-left" size={24} color={theme.text} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>Настройки</Text>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Section title="Сервер n8n" theme={theme}>
            <Label text="Адрес" theme={theme} />
            <Field value={serverUrl} onChangeText={setServerUrl} placeholder="http://10.8.65.72:5678" theme={theme} kind="url" />
            {urlProblem ? <Hint text={urlProblem} tone="danger" theme={theme} /> : <Hint text="Хост с n8n без /webhook/… — путь приложение добавит само." theme={theme} />}

            <Label text="Токен" theme={theme} />
            <View style={styles.tokenRow}>
              <Field
                value={apiToken}
                onChangeText={setApiToken}
                placeholder="длинный случайный токен"
                theme={theme}
                kind="token"
                secure={!showToken}
                style={styles.tokenInput}
              />
              <Pressable onPress={() => setShowToken((v) => !v)} accessibilityRole="button" accessibilityLabel={showToken ? 'Скрыть токен' : 'Показать токен'} style={styles.eye}>
                <Icon name={showToken ? 'eye-off-outline' : 'eye-outline'} size={22} color={theme.textSecondary} />
              </Pressable>
            </View>
            {tokenProblem ? <Hint text={tokenProblem} tone="danger" theme={theme} /> : <Hint text="Header Auth webhook-нод workflow «AI-ассистент — …», без слова Bearer." theme={theme} />}

            <View style={styles.actions}>
              <Button title="Сохранить" onPress={() => void saveSettings()} disabled={!dirty || Boolean(formProblem) || saving} primary theme={theme} />
              <Button title="Проверить соединение" onPress={() => void checkConnection()} disabled={check.kind === 'running' || Boolean(formProblem)} theme={theme} />
            </View>
            {!dirty && !formProblem && <Hint text="Сохранено. Адрес и токен можно менять без пересборки приложения." tone="ok" theme={theme} />}
            {check.kind === 'running' && (
              <View style={styles.checkRow}>
                <ActivityIndicator color={theme.primary} />
                <Hint text="Проверяем…" theme={theme} />
              </View>
            )}
            {check.kind === 'ok' && <Hint text={check.message} tone="ok" theme={theme} />}
            {check.kind === 'fail' && <Hint text={check.message} tone="danger" theme={theme} />}
          </Section>

          <Section title="Голосовой ввод" theme={theme}>
            <Hint text="Распознавание идёт на устройстве (Android — сервис Google, iOS — Siri). Язык:" theme={theme} />
            <View style={styles.chips}>
              {SPEECH_LOCALES.map((locale) => (
                <Pressable
                  key={locale}
                  onPress={() => setSpeechLocale(locale)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: speechLocale === locale }}
                  style={[styles.chip, { backgroundColor: speechLocale === locale ? theme.primary : theme.surface, borderColor: theme.border }]}
                >
                  <Text style={[styles.chipText, { color: speechLocale === locale ? '#ffffff' : theme.text }]}>{LOCALE_LABELS[locale]}</Text>
                </Pressable>
              ))}
            </View>
          </Section>

          <Section title="Уведомления" theme={theme}>
            <PushStatusText push={push} theme={theme} />
            <View style={styles.actions}>
              {push.permission !== 'granted' && <Button title="Разрешить уведомления" onPress={() => void requestPermission()} primary theme={theme} />}
              {push.hasToken && <Button title="Перерегистрировать" onPress={() => void register()} theme={theme} />}
            </View>
          </Section>

          <Section title="О приложении" theme={theme}>
            <Fact label="Версия" value={Constants.expoConfig?.version ?? '—'} theme={theme} />
            <Fact label="ID устройства" value={clientInfo?.deviceId ?? '—'} theme={theme} />
            <Fact label="Часовой пояс" value={clientInfo?.timezone ?? '—'} theme={theme} />
            <Fact label="Адрес из сборки" value={BUILD_DEFAULTS.serverUrl || 'не задан'} theme={theme} />
          </Section>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PushStatusText({ push, theme }: { push: ReturnType<typeof usePushRegistration>['status']; theme: ReturnType<typeof useAppTheme> }) {
  let text: string;
  if (push.error) text = push.error;
  else if (push.permission === 'denied') text = 'Уведомления запрещены в настройках устройства. Включите их для приложения в системе.';
  else if (push.permission !== 'granted') text = 'Разрешение ещё не запрошено.';
  else if (!push.hasToken) text = 'Разрешение есть, но push-токен не получен: нужна сборка с Firebase (google-services.json) через EAS; на эмуляторе push не работает.';
  else text = push.registeredAt ? `Зарегистрировано в n8n в ${formatMessageTime(push.registeredAt)}. Напоминания и рассылки приходят на это устройство.` : 'Токен получен, регистрация в n8n…';
  return (
    <View style={styles.statusRow}>
      <Icon
        name={push.hasToken && !push.error ? 'check-circle' : 'information-outline'}
        size={20}
        color={push.hasToken && !push.error ? '#2e9e5b' : push.error ? theme.danger : theme.textSecondary}
      />
      <Text style={[styles.hint, { color: push.error ? theme.danger : theme.textSecondary, flex: 1 }]}>{text}</Text>
    </View>
  );
}

// ---------- мелкие элементы формы ----------

type Theme = ReturnType<typeof useAppTheme>;

function Section({ title, children, theme }: { title: string; children: ReactNode; theme: Theme }) {
  return (
    <View style={[styles.section, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text style={[styles.sectionTitle, { color: theme.primary }]}>{title}</Text>
      {children}
    </View>
  );
}

function Label({ text, theme }: { text: string; theme: Theme }) {
  return <Text style={[styles.label, { color: theme.textSecondary }]}>{text}</Text>;
}

function Hint({ text, tone, theme }: { text: string; tone?: 'danger' | 'ok'; theme: Theme }) {
  const color = tone === 'danger' ? theme.danger : tone === 'ok' ? '#2e9e5b' : theme.textSecondary;
  return <Text style={[styles.hint, { color }]}>{text}</Text>;
}

function Field(props: { value: string; onChangeText: (v: string) => void; placeholder: string; theme: Theme; kind: 'url' | 'token'; secure?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <TextInput
      value={props.value}
      onChangeText={props.onChangeText}
      placeholder={props.placeholder}
      placeholderTextColor={props.theme.textSecondary}
      style={[styles.input, props.style, { color: props.theme.text, borderColor: props.theme.border, backgroundColor: props.theme.background }]}
      autoCapitalize="none"
      autoCorrect={false}
      secureTextEntry={props.secure ?? false}
      keyboardType={props.kind === 'url' ? 'url' : 'default'}
      multiline={false}
      accessibilityLabel={props.kind === 'url' ? 'Адрес n8n' : 'Токен'}
    />
  );
}

function Button(props: { title: string; onPress: () => void; disabled?: boolean; primary?: boolean; theme: Theme }) {
  const { theme } = props;
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: props.primary ? theme.primary : theme.surfaceMuted, opacity: props.disabled ? 0.5 : 1 },
        pressed && !props.disabled && { opacity: 0.8 },
      ]}
    >
      <Text style={[styles.buttonText, { color: props.primary ? '#ffffff' : theme.text }]}>{props.title}</Text>
    </Pressable>
  );
}

function Fact({ label, value, theme }: { label: string; value: string; theme: Theme }) {
  return (
    <View style={styles.fact}>
      <Text style={[styles.factLabel, { color: theme.textSecondary }]}>{label}</Text>
      <Text style={[styles.factValue, { color: theme.text }]} selectable>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6, paddingVertical: 8, borderBottomWidth: 1 },
  headerButton: { paddingHorizontal: 10, paddingVertical: 8 },
  title: { fontSize: 17, fontWeight: '700' },
  content: { padding: 12, gap: 12, paddingBottom: 40 },
  section: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
  sectionTitle: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 },
  label: { fontSize: 13, marginTop: 4 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  tokenRow: { flexDirection: 'row', alignItems: 'center' },
  tokenInput: { flex: 1 },
  eye: { padding: 8 },
  hint: { fontSize: 12, lineHeight: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  button: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14 },
  buttonText: { fontSize: 14, fontWeight: '600' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  chipText: { fontSize: 13, fontWeight: '600' },
  statusRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  factLabel: { fontSize: 13 },
  factValue: { fontSize: 13, flexShrink: 1, textAlign: 'right' },
});
