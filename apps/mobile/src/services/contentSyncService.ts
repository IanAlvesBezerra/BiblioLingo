import Constants from 'expo-constants';
import { loadCachedTrails, upsertCachedTrail } from '@/src/db/repository';
import {
  computeTrailsToDownload,
  DEFAULT_CLOUD_FLAGS,
  extractCloudFlagsFromManifest,
  isValidRemoteManifest,
  isValidTrailBundle,
  mergeTrailCatalogs,
  type RemoteCloudFlags,
} from '@/src/domain/contentSyncEngine';
import type { TrailBundle } from '@/src/domain/types';
import { getBundledTrails, setRuntimeTrails } from '@/src/services/contentService';

const FETCH_TIMEOUT_MS = 8000;

export type ContentSyncStatus =
  | 'updated'
  | 'up_to_date'
  | 'not_configured'
  | 'offline_or_error';

export interface ContentSyncResult {
  status: ContentSyncStatus;
  trails: TrailBundle[];
  downloadedCount: number;
  updatedTrailIds: string[];
  checkedAtUtc: string;
  cloudFlags?: RemoteCloudFlags;
}

/**
 * URL base do catálogo remoto estático (ex.: https://<usuario>.github.io/BiblioLingo/content).
 * Configurável via EXPO_PUBLIC_CONTENT_BASE_URL ou app.json -> expo.extra.contentBaseUrl.
 */
export function getConfiguredContentBaseUrl(): string | null {
  const fromEnv = process.env.EXPO_PUBLIC_CONTENT_BASE_URL?.trim();
  const fromConfig = (
    Constants.expoConfig?.extra as { contentBaseUrl?: string } | undefined
  )?.contentBaseUrl?.trim();

  const raw = fromEnv || fromConfig || '';
  if (!raw || !/^https?:\/\//i.test(raw)) {
    return null;
  }
  return raw.replace(/\/+$/, '');
}

export function getCurrentAppVersion(): string {
  return Constants.expoConfig?.version || '1.0.0';
}

async function fetchJsonWithTimeout(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Carrega imediatamente o catálogo local (embutido + cache SQLite) — 100% offline.
 */
export async function loadLocalTrailCatalog(): Promise<TrailBundle[]> {
  const cached = await loadCachedTrails();
  const merged = mergeTrailCatalogs(getBundledTrails(), cached);
  setRuntimeTrails(merged);
  return merged;
}

/**
 * Sincroniza silenciosamente com o manifesto remoto (`index.json`):
 * - Nunca bloqueia nem quebra o app se estiver offline;
 * - Baixa apenas trilhas novas ou com `version` maior e compatíveis com `min_app_version`;
 * - Valida cada JSON antes de gravar no SQLite local.
 */
export async function syncRemoteTrailCatalog(
  currentTrails: TrailBundle[]
): Promise<ContentSyncResult> {
  const checkedAtUtc = new Date().toISOString();
  const baseUrl = getConfiguredContentBaseUrl();

  if (!baseUrl) {
    return {
      status: 'not_configured',
      trails: currentTrails,
      downloadedCount: 0,
      updatedTrailIds: [],
      checkedAtUtc,
    };
  }

  try {
    const manifestUrl = `${baseUrl}/index.json`;
    const manifestRaw = await fetchJsonWithTimeout(manifestUrl);

    if (!isValidRemoteManifest(manifestRaw)) {
      return {
        status: 'offline_or_error',
        trails: currentTrails,
        downloadedCount: 0,
        updatedTrailIds: [],
        checkedAtUtc,
      };
    }

    const cloudFlags = extractCloudFlagsFromManifest(manifestRaw);

    const localVersionsById: Record<string, number> = {};
    for (const trail of currentTrails) {
      localVersionsById[trail.id] = trail.version;
    }

    const appVersion = getCurrentAppVersion();
    const toDownload = computeTrailsToDownload(
      manifestRaw.trails,
      localVersionsById,
      appVersion
    );

    if (toDownload.length === 0) {
      return {
        status: 'up_to_date',
        trails: currentTrails,
        downloadedCount: 0,
        updatedTrailIds: [],
        checkedAtUtc,
        cloudFlags,
      };
    }

    const updatedTrailIds: string[] = [];

    for (const entry of toDownload) {
      try {
        const trailUrl = `${baseUrl}/${entry.file.replace(/^\/+/, '')}`;
        const rawTrail = await fetchJsonWithTimeout(trailUrl);
        if (!isValidTrailBundle(rawTrail)) {
          continue;
        }
        await upsertCachedTrail(rawTrail, checkedAtUtc);
        updatedTrailIds.push(rawTrail.id);
      } catch {
        // Falha isolada em uma trilha não impede as demais
      }
    }

    const merged = await loadLocalTrailCatalog();
    return {
      status: updatedTrailIds.length > 0 ? 'updated' : 'up_to_date',
      trails: merged,
      downloadedCount: updatedTrailIds.length,
      updatedTrailIds,
      checkedAtUtc,
      cloudFlags,
    };
  } catch {
    return {
      status: 'offline_or_error',
      trails: currentTrails,
      downloadedCount: 0,
      updatedTrailIds: [],
      checkedAtUtc,
      cloudFlags: { ...DEFAULT_CLOUD_FLAGS },
    };
  }
}
