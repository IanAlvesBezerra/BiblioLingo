import Constants from 'expo-constants';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  authStorageGetItem,
  authStorageRemoveItem,
  authStorageSetItem,
} from '@/src/db/repository';

const sqliteAuthStorage = {
  getItem: (key: string) => authStorageGetItem(key),
  setItem: (key: string, value: string) => authStorageSetItem(key, value),
  removeItem: (key: string) => authStorageRemoveItem(key),
};

interface SupabaseExtraConfig {
  supabaseUrl?: string;
  supabasePublishableKey?: string;
}

export function getSupabaseConfig(): { url: string; publishableKey: string } | null {
  const extra = Constants.expoConfig?.extra as SupabaseExtraConfig | undefined;
  const url = (
    process.env.EXPO_PUBLIC_SUPABASE_URL ||
    extra?.supabaseUrl ||
    ''
  ).trim();
  const publishableKey = (
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    extra?.supabasePublishableKey ||
    ''
  ).trim();

  if (!url || !publishableKey || !/^https?:\/\//i.test(url)) {
    return null;
  }
  return { url: url.replace(/\/+$/, ''), publishableKey };
}

let cachedClient: SupabaseClient | null | undefined;

export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient !== undefined) {
    return cachedClient;
  }
  const cfg = getSupabaseConfig();
  if (!cfg) {
    cachedClient = null;
    return null;
  }

  cachedClient = createClient(cfg.url, cfg.publishableKey, {
    auth: {
      storage: sqliteAuthStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });
  return cachedClient;
}
