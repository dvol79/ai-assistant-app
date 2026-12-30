/** Синглтоны приложения: хранилище чатов и клиент n8n строятся в SettingsProvider. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createChatStorage, type ChatStorage } from '@/chat/chatStorage';
import { newId } from '@/device/deviceId';
import type { KeyValueStorage } from '@/storage/types';

/** AsyncStorage приводит к интерфейсу «ключ — значение»: сигнатуры совпадают. */
export const keyValueStorage: KeyValueStorage = AsyncStorage;

export const chatStorage: ChatStorage = createChatStorage(keyValueStorage, newId);
