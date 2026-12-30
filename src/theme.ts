/** Цвета приложения: светлая и тёмная темы. */
import { useColorScheme } from 'react-native';
import type { MarkdownStyleMap } from '@ronradtke/react-native-markdown-display';

export interface AppTheme {
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textSecondary: string;
  border: string;
  primary: string;
  primarySoft: string;
  danger: string;
  dangerSoft: string;
  userBubble: string;
  userBubbleText: string;
  assistantBubble: string;
}

const light: AppTheme = {
  background: '#f4f6fb',
  surface: '#ffffff',
  surfaceMuted: '#e9edf5',
  text: '#151b2c',
  textSecondary: '#5c667c',
  border: '#dfe4ee',
  primary: '#3f6fe0',
  primarySoft: '#e3ebfb',
  danger: '#c0392b',
  dangerSoft: '#fdecea',
  userBubble: '#3f6fe0',
  userBubbleText: '#ffffff',
  assistantBubble: '#ffffff',
};

const dark: AppTheme = {
  background: '#0f1420',
  surface: '#1a2133',
  surfaceMuted: '#232c42',
  text: '#eef1f8',
  textSecondary: '#a4adc2',
  border: '#2a3349',
  primary: '#7c9bff',
  primarySoft: '#1f2a44',
  danger: '#ff8a80',
  dangerSoft: '#3a1f1f',
  userBubble: '#3b63d8',
  userBubbleText: '#ffffff',
  assistantBubble: '#1a2133',
};

export function useAppTheme(): AppTheme {
  return useColorScheme() === 'dark' ? dark : light;
}

export const markdownStyles = (theme: AppTheme): MarkdownStyleMap => ({
  body: { color: theme.text, fontSize: 16, lineHeight: 24 },
  paragraph: { marginTop: 0, marginBottom: 10 },
  bullet_list: { marginBottom: 10 },
  ordered_list: { marginBottom: 10 },
  strong: { fontWeight: '700' },
  em: { fontStyle: 'italic' },
  code_inline: {
    fontFamily: 'monospace',
    backgroundColor: theme.surfaceMuted,
    color: theme.text,
    paddingHorizontal: 4,
    borderRadius: 4,
  },
  fence: {
    backgroundColor: theme.surfaceMuted,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginVertical: 8,
  },
  code_block: { fontFamily: 'monospace', fontSize: 13, color: theme.text },
  blockquote: { backgroundColor: theme.surfaceMuted, borderLeftWidth: 3, borderLeftColor: theme.primary, paddingHorizontal: 10, marginVertical: 8 },
  heading: { color: theme.text, fontWeight: '700' },
  heading1: { fontSize: 20, marginBottom: 8 },
  heading2: { fontSize: 18, marginBottom: 6 },
  heading3: { fontSize: 16, marginBottom: 4 },
  link: { color: theme.primary },
  hr: { borderBottomColor: theme.border, borderBottomWidth: 1 },
});
