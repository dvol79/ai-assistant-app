import { StyleSheet, Text, View } from 'react-native';
import Markdown from '@ronradtke/react-native-markdown-display';
import Icon from '@react-native-vector-icons/material-design-icons';
import type { ChatMessage } from '@/chat/types';
import { markdownStyles, useAppTheme } from '@/theme';
import { formatMessageTime, formatReminderDate } from '@/utils/time';

interface Props {
  message: ChatMessage;
}

export function MessageBubble({ message }: Props) {
  const theme = useAppTheme();
  const isUser = message.role === 'user';
  const isPending = message.status === 'pending';

  return (
    <View style={[styles.row, isUser && styles.rowUser]}>
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: isUser ? theme.userBubble : theme.assistantBubble,
            borderColor: isUser ? theme.userBubble : theme.border,
          },
        ]}
      >
        {isUser ? (
          <Text style={[styles.userText, { color: theme.userBubbleText }]} selectable>
            {message.content}
          </Text>
        ) : isPending ? (
          <Text style={[styles.pending, { color: theme.textSecondary }]}>Ассистент печатает…</Text>
        ) : (
          <Markdown style={markdownStyles(theme)} mergeStyle>
            {message.content}
          </Markdown>
        )}
      </View>
      {message.reminders && message.reminders.length > 0 && (
        <View style={[styles.reminders, { backgroundColor: theme.primarySoft }]}>
          {message.reminders.map((reminder, index) => (
            <View key={`${reminder.dueAt}-${index}`} style={styles.reminderRow}>
              <Icon name="bell-outline" size={16} color={theme.primary} />
              <Text style={[styles.reminderText, { color: theme.text }]}>
                {reminder.text} — {formatReminderDate(reminder.dueAt)}
              </Text>
            </View>
          ))}
        </View>
      )}
      <Text style={[styles.time, { color: theme.textSecondary }]}>{formatMessageTime(message.createdAt)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { maxWidth: '92%', paddingHorizontal: 12, paddingVertical: 4, gap: 4, alignSelf: 'flex-start' },
  rowUser: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubble: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
  userText: { fontSize: 16, lineHeight: 22 },
  pending: { fontSize: 15, fontStyle: 'italic' },
  time: { fontSize: 11, paddingHorizontal: 4 },
  reminders: { borderRadius: 12, padding: 10, gap: 6 },
  reminderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reminderText: { fontSize: 13, flexShrink: 1 },
});
