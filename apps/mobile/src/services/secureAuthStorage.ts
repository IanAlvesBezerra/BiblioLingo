import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  authStorageGetItem as legacyGetItem,
  authStorageRemoveItem as legacyRemoveItem,
  authStorageSetItem as legacySetItem,
} from '@/src/db/repository';

/**
 * Adapter de sessão do Supabase Auth usando Keystore (Android) / Keychain (iOS)
 * via `expo-secure-store`, com divisão automática em chunks (limite de ~2 KB por chave)
 * e migração transparente da tabela legada `auth_storage` do SQLite.
 */

const MAX_CHUNK_UTF8_BYTES = 1800;

function sanitizeKey(rawKey: string): string {
  const clean = rawKey.replace(/[^A-Za-z0-9._-]/g, '_');
  return clean.length > 0 ? clean : 'supabase_auth_key';
}

function splitIntoUtf8Chunks(value: string): string[] {
  if (!value) return [''];
  const chunks: string[] = [];
  let start = 0;

  while (start < value.length) {
    let end = Math.min(start + 900, value.length);
    // Garante que não divide um par substituto UTF-16 (emoji etc.) ao meio
    if (end < value.length) {
      const code = value.charCodeAt(end - 1);
      if (code >= 0xd800 && code <= 0xdbff) {
        end -= 1;
      }
    }
    let slice = value.slice(start, end);
    // Garante que o tamanho em UTF-8 fique abaixo do limite de 2048 bytes do Android Keystore
    while (slice.length > 1 && utf8ByteLength(slice) > MAX_CHUNK_UTF8_BYTES) {
      end = Math.max(start + 1, end - 100);
      if (end < value.length) {
        const code = value.charCodeAt(end - 1);
        if (code >= 0xd800 && code <= 0xdbff) {
          end -= 1;
        }
      }
      slice = value.slice(start, end);
    }
    chunks.push(slice);
    start = end;
  }

  return chunks;
}

function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return unescape(encodeURIComponent(str)).length;
}

function chunkCountKey(baseKey: string): string {
  return `${baseKey}.__chunks`;
}

function chunkItemKey(baseKey: string, index: number): string {
  return `${baseKey}.__c${index}`;
}

async function readFromSecureStore(baseKey: string): Promise<string | null> {
  const countRaw = await SecureStore.getItemAsync(chunkCountKey(baseKey));
  if (countRaw !== null) {
    const count = Number.parseInt(countRaw, 10);
    if (!Number.isFinite(count) || count <= 0) return null;
    const parts: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const part = await SecureStore.getItemAsync(chunkItemKey(baseKey, i));
      if (part === null) return null;
      parts.push(part);
    }
    return parts.join('');
  }

  return SecureStore.getItemAsync(baseKey);
}

async function writeToSecureStore(baseKey: string, value: string): Promise<void> {
  const prevCountRaw = await SecureStore.getItemAsync(chunkCountKey(baseKey));
  const prevCount = prevCountRaw ? Number.parseInt(prevCountRaw, 10) || 0 : 0;

  const chunks = splitIntoUtf8Chunks(value);
  for (let i = 0; i < chunks.length; i += 1) {
    await SecureStore.setItemAsync(chunkItemKey(baseKey, i), chunks[i]);
  }
  await SecureStore.setItemAsync(chunkCountKey(baseKey), String(chunks.length));

  // Remove eventuais chunks antigos excedentes ou chave simples legada
  for (let i = chunks.length; i < prevCount; i += 1) {
    await SecureStore.deleteItemAsync(chunkItemKey(baseKey, i)).catch(() => {});
  }
  await SecureStore.deleteItemAsync(baseKey).catch(() => {});
}

async function deleteFromSecureStore(baseKey: string): Promise<void> {
  const prevCountRaw = await SecureStore.getItemAsync(chunkCountKey(baseKey));
  const prevCount = prevCountRaw ? Number.parseInt(prevCountRaw, 10) || 0 : 0;

  for (let i = 0; i < prevCount; i += 1) {
    await SecureStore.deleteItemAsync(chunkItemKey(baseKey, i)).catch(() => {});
  }
  await SecureStore.deleteItemAsync(chunkCountKey(baseKey)).catch(() => {});
  await SecureStore.deleteItemAsync(baseKey).catch(() => {});
}

export const secureAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      return legacyGetItem(key);
    }

    const baseKey = sanitizeKey(key);
    try {
      const secureValue = await readFromSecureStore(baseKey);
      if (secureValue !== null) {
        return secureValue;
      }

      // Migração transparente: se a sessão estava no SQLite legado, move para Keystore/Keychain e apaga do SQLite
      const legacyValue = await legacyGetItem(key);
      if (legacyValue !== null) {
        await writeToSecureStore(baseKey, legacyValue);
        await legacyRemoveItem(key).catch(() => {});
        return legacyValue;
      }
      return null;
    } catch {
      return legacyGetItem(key);
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      await legacySetItem(key, value);
      return;
    }

    const baseKey = sanitizeKey(key);
    try {
      await writeToSecureStore(baseKey, value);
      await legacyRemoveItem(key).catch(() => {});
    } catch {
      await legacySetItem(key, value);
    }
  },

  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      await legacyRemoveItem(key);
      return;
    }

    const baseKey = sanitizeKey(key);
    await deleteFromSecureStore(baseKey).catch(() => {});
    await legacyRemoveItem(key).catch(() => {});
  },
};
