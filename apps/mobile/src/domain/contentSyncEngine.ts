import type { TrailBundle, TrailCategory } from './types';

export interface RemoteTrailManifestEntry {
  id: string;
  version: number;
  min_app_version?: string;
  file: string;
  category: TrailCategory;
  order_in_main_path: number | null;
  title: string;
  subtitle: string;
  season_start_mmdd: string | null;
  season_end_mmdd: string | null;
  available_from_date?: string | null;
  theme_color: string;
  theme_color_dark?: string;
  lesson_count: number;
}

export interface RemoteCloudFlags {
  sync_enabled: boolean;
  signup_enabled: boolean;
  maintenance_message: string | null;
}

export const DEFAULT_CLOUD_FLAGS: RemoteCloudFlags = {
  sync_enabled: true,
  signup_enabled: true,
  maintenance_message: null,
};

export interface RemoteContentManifest {
  schema_version: number;
  generated_at: string;
  cloud?: Partial<RemoteCloudFlags>;
  trails: RemoteTrailManifestEntry[];
}

export function extractCloudFlagsFromManifest(
  manifest: RemoteContentManifest
): RemoteCloudFlags {
  const c = manifest.cloud;
  if (!c || typeof c !== 'object') {
    return { ...DEFAULT_CLOUD_FLAGS };
  }
  return {
    sync_enabled: typeof c.sync_enabled === 'boolean' ? c.sync_enabled : true,
    signup_enabled: typeof c.signup_enabled === 'boolean' ? c.signup_enabled : true,
    maintenance_message:
      typeof c.maintenance_message === 'string' && c.maintenance_message.trim()
        ? c.maintenance_message.trim().slice(0, 240)
        : null,
  };
}

/**
 * Compara duas versões SemVer simples ("major.minor.patch").
 * Retorna > 0 se a > b, < 0 se a < b, 0 se iguais.
 */
export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va !== vb) return va - vb;
  }
  return 0;
}

/**
 * Verifica se uma trilha remota é compatível com a versão instalada do aplicativo.
 */
export function isCompatibleWithApp(
  minAppVersion: string | undefined,
  currentAppVersion: string
): boolean {
  if (!minAppVersion) return true;
  return compareSemver(currentAppVersion, minAppVersion) >= 0;
}

/**
 * Determina quais trilhas do manifesto remoto precisam ser baixadas:
 * - Ignora trilhas incompatíveis com a versão atual do app (`min_app_version`)
 * - Seleciona trilhas novas ou com `version` maior que a instalada localmente
 */
export function computeTrailsToDownload(
  manifestEntries: RemoteTrailManifestEntry[],
  localVersionsById: Record<string, number>,
  currentAppVersion: string
): RemoteTrailManifestEntry[] {
  return manifestEntries.filter((entry) => {
    if (!entry.id || !entry.file || typeof entry.version !== 'number') {
      return false;
    }
    if (!isCompatibleWithApp(entry.min_app_version, currentAppVersion)) {
      return false;
    }
    const localVersion = localVersionsById[entry.id] ?? 0;
    return entry.version > localVersion;
  });
}

/**
 * Mescla trilhas embutidas no pacote do app com trilhas baixadas no cache local.
 * Quando o mesmo `id` existe em ambos, vence a versão maior (em caso de empate,
 * preserva a versão embutida). Mantém ordenação determinística.
 */
export function mergeTrailCatalogs(
  bundledTrails: TrailBundle[],
  cachedTrails: TrailBundle[]
): TrailBundle[] {
  const byId = new Map<string, TrailBundle>();

  for (const trail of bundledTrails) {
    byId.set(trail.id, trail);
  }

  for (const cached of cachedTrails) {
    const existing = byId.get(cached.id);
    if (!existing || cached.version > existing.version) {
      byId.set(cached.id, cached);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (a.category !== b.category) {
      return a.category === 'main_path' ? -1 : 1;
    }
    if (a.category === 'main_path') {
      return (a.order_in_main_path ?? 999) - (b.order_in_main_path ?? 999);
    }
    return a.title.localeCompare(b.title);
  });
}

/**
 * Validação estrutural leve em runtime para proteger o app contra JSON remoto corrompido
 * ou incompleto antes de gravá-lo no SQLite local.
 */
export function isValidTrailBundle(raw: unknown): raw is TrailBundle {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.id !== 'string' || obj.id.length === 0) return false;
  if (typeof obj.version !== 'number' || !Number.isInteger(obj.version) || obj.version < 1) {
    return false;
  }
  if (obj.category !== 'main_path' && obj.category !== 'seasonal') return false;
  if (obj.review_status !== 'approved') return false;
  if (typeof obj.title !== 'string' || typeof obj.subtitle !== 'string') return false;
  if (!Array.isArray(obj.lessons) || obj.lessons.length === 0) return false;

  for (const lesson of obj.lessons) {
    if (!lesson || typeof lesson !== 'object') return false;
    const l = lesson as Record<string, unknown>;
    if (typeof l.id !== 'string' || typeof l.title !== 'string') return false;
    if (typeof l.day_number !== 'number') return false;
    if (!l.passage || typeof l.passage !== 'object') return false;
    const p = l.passage as Record<string, unknown>;
    if (!Array.isArray(p.verses) || p.verses.length === 0) return false;
    if (!Array.isArray(l.questions) || l.questions.length === 0) return false;

    for (const q of l.questions) {
      if (!q || typeof q !== 'object') return false;
      const qr = q as Record<string, unknown>;
      if (qr.type !== 'multiple_choice' && qr.type !== 'true_false') return false;
      if (typeof qr.prompt !== 'string' || !Array.isArray(qr.options)) return false;
      if (typeof qr.correct_index !== 'number') return false;
      if (qr.correct_index < 0 || qr.correct_index >= qr.options.length) return false;
    }
  }

  return true;
}

export function isValidRemoteManifest(raw: unknown): raw is RemoteContentManifest {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.schema_version !== 'number') return false;
  if (!Array.isArray(obj.trails)) return false;
  return true;
}
