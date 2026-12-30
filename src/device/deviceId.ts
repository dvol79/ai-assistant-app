/** Идентификатор устройства: генерируется один раз и хранится в AsyncStorage. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

const DEVICE_ID_KEY = 'ai-assistant.device-id';

let cached: string | null = null;

/** UUID, сгенерированный Expo Crypto — без нативного модуля здесь не обойтись, поэтому идёт отдельно от чистой логики. */
export function newId(): string {
  return Crypto.randomUUID();
}

export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  let id = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = newId();
    await AsyncStorage.setItem(DEVICE_ID_KEY, id);
  }
  cached = id;
  return id;
}
