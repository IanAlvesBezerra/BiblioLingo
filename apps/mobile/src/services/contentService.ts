import quemEJesusJoao from '@/assets/content/quem-e-jesus-joao.json';
import adventoPromessaCumprida from '@/assets/content/advento-promessa-cumprida.json';
import { mergeTrailCatalogs } from '@/src/domain/contentSyncEngine';
import { isSeasonActive, isTrailAvailableOnDate } from '@/src/domain/dateUtils';
import type { Lesson, TrailBundle } from '@/src/domain/types';

export const BLIVRE_ATTRIBUTION =
  'Textos bíblicos da Bíblia Livre (BLIVRE), Copyright © Diego Santos, Mario Sérgio e Marco Teles. Licença Creative Commons Atribuição Brasil (CC BY).';

const BUNDLED_TRAILS: TrailBundle[] = [
  quemEJesusJoao as unknown as TrailBundle,
  adventoPromessaCumprida as unknown as TrailBundle,
];

// Catálogo ativo em memória (embutido + trilhas baixadas do SQLite/CDN)
let runtimeTrails: TrailBundle[] = mergeTrailCatalogs(BUNDLED_TRAILS, []);

export function getBundledTrails(): TrailBundle[] {
  return BUNDLED_TRAILS;
}

export function setRuntimeTrails(trails: TrailBundle[]): void {
  runtimeTrails = trails;
}

export function getAllTrails(): TrailBundle[] {
  return runtimeTrails;
}

export function filterMainPathTrails(trails: TrailBundle[]): TrailBundle[] {
  return trails
    .filter((t) => t.category === 'main_path')
    .sort((a, b) => (a.order_in_main_path ?? 999) - (b.order_in_main_path ?? 999));
}

export function filterSeasonalTrails(trails: TrailBundle[]): TrailBundle[] {
  return trails.filter((t) => t.category === 'seasonal');
}

export function filterVisibleSeasonalTrails(
  trails: TrailBundle[],
  localDate: string
): TrailBundle[] {
  return filterSeasonalTrails(trails).filter((t) =>
    isTrailAvailableOnDate(t.available_from_date, localDate)
  );
}

export function filterActiveSeasonalTrails(
  trails: TrailBundle[],
  localDate: string
): TrailBundle[] {
  return filterVisibleSeasonalTrails(trails, localDate).filter((t) =>
    isSeasonActive(t.season_start_mmdd, t.season_end_mmdd, localDate)
  );
}

export function getMainPathTrails(): TrailBundle[] {
  return filterMainPathTrails(runtimeTrails);
}

export function getSeasonalTrails(): TrailBundle[] {
  return filterSeasonalTrails(runtimeTrails);
}

export function getActiveSeasonalTrails(localDate: string): TrailBundle[] {
  return filterActiveSeasonalTrails(runtimeTrails, localDate);
}

export function getTrailById(
  trailId: string,
  trails: TrailBundle[] = runtimeTrails
): TrailBundle | undefined {
  return trails.find((t) => t.id === trailId);
}

export function getLessonByIds(
  trailId: string,
  lessonId: string,
  trails: TrailBundle[] = runtimeTrails
): { trail: TrailBundle; lesson: Lesson } | undefined {
  const trail = getTrailById(trailId, trails);
  if (!trail) return undefined;
  const lesson = trail.lessons.find((l) => l.id === lessonId);
  if (!lesson) return undefined;
  return { trail, lesson };
}
