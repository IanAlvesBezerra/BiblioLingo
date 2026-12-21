const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Formata uma Date para YYYY-MM-DD no fuso horário local do aparelho.
 */
export function toLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseUtcMidnightMs(yyyyMmDd: string): number {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Diferença inteira em dias calendário (later - earlier), imune a horário de verão.
 */
export function diffLocalDates(laterYYYYMMDD: string, earlierYYYYMMDD: string): number {
  const diffMs = parseUtcMidnightMs(laterYYYYMMDD) - parseUtcMidnightMs(earlierYYYYMMDD);
  return Math.round(diffMs / MS_PER_DAY);
}

export function addDaysToLocalDate(yyyyMmDd: string, days: number): string {
  const ms = parseUtcMidnightMs(yyyyMmDd) + days * MS_PER_DAY;
  const dt = new Date(ms);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Verifica se uma trilha já atingiu sua data programada de liberação (YYYY-MM-DD).
 * Quando `availableFromDate` não é informado, a trilha está liberada imediatamente.
 */
export function isTrailAvailableOnDate(
  availableFromDate: string | null | undefined,
  localDate: string
): boolean {
  if (!availableFromDate) return true;
  return localDate >= availableFromDate;
}

/**
 * Verifica se uma trilha sazonal está dentro da sua janela de destaque (MM-DD).
 * Suporta janelas que viram o ano (ex.: 11-25 até 01-06).
 */
export function isSeasonActive(
  startMmDd: string | null,
  endMmDd: string | null,
  localDate: string
): boolean {
  if (!startMmDd || !endMmDd) return false;
  const currentMmDd = localDate.slice(5, 10); // "MM-DD"
  if (startMmDd <= endMmDd) {
    return currentMmDd >= startMmDd && currentMmDd <= endMmDd;
  }
  // Virada de ano
  return currentMmDd >= startMmDd || currentMmDd <= endMmDd;
}

/**
 * Retorna a data de encerramento de uma trilha sazonal ativa formatada em DD/MM/AAAA.
 * Se a janela vira o ano (ex.: 11-25 até 01-06) e hoje está antes da virada, usa o ano seguinte.
 */
export function formatSeasonEndDatePtBR(
  startMmDd: string | null,
  endMmDd: string | null,
  localDate: string
): string | null {
  if (!endMmDd || !/^\d{2}-\d{2}$/.test(endMmDd)) return null;
  const currentYear = Number(localDate.slice(0, 4));
  const currentMmDd = localDate.slice(5, 10);
  const [endMonth, endDay] = endMmDd.split('-');

  let endYear = currentYear;
  if (startMmDd && startMmDd > endMmDd && currentMmDd >= startMmDd) {
    endYear = currentYear + 1;
  }

  return `${endDay}/${endMonth}/${endYear}`;
}

/**
 * Limpa artefatos de colchetes do VPL da BLIVRE (ex.: "[veio ]" -> "veio") para leitura fluida.
 */
export function cleanVerseDisplayText(text: string): string {
  return text
    .replace(/\[\s*([^\]]*?)\s*\]/g, '$1')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
