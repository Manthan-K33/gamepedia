import type { Platform, PriceHistoryPoint } from './types';

export interface PriceHistorySeries {
  platform: Platform;
  /** Chronological points, including gaps where a store had no price. */
  points: PriceHistoryPoint[];
  latest: PriceHistoryPoint | null;
  lowest: number | null;
}

function time(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Groups API history by store. Stores are ordered by current price (cheapest
 * first) so the default chart matches the best available deal; stores without a
 * price fall to the end.
 */
export function groupPriceHistory(
  history: PriceHistoryPoint[]
): PriceHistorySeries[] {
  const byPlatform = new Map<number, PriceHistoryPoint[]>();
  for (const point of history) {
    if (!point.platforms) continue;
    const list = byPlatform.get(point.platform_id) ?? [];
    list.push(point);
    byPlatform.set(point.platform_id, list);
  }

  return [...byPlatform.values()]
    .map((points) => {
      const sorted = [...points].sort(
        (a, b) => time(a.recorded_at) - time(b.recorded_at)
      );
      const priced = sorted.filter(
        (point): point is PriceHistoryPoint & { price: number } =>
          point.price !== null
      );
      const lowest = priced.reduce<number | null>(
        (min, point) => (min === null || point.price < min ? point.price : min),
        null
      );
      return {
        platform: sorted[0].platforms as Platform,
        points: sorted,
        latest: priced[priced.length - 1] ?? null,
        lowest,
      };
    })
    .sort((a, b) => {
      const aPrice = a.latest?.price ?? Number.POSITIVE_INFINITY;
      const bPrice = b.latest?.price ?? Number.POSITIVE_INFINITY;
      return (
        aPrice - bPrice ||
        b.points.length - a.points.length ||
        a.platform.name.localeCompare(b.platform.name)
      );
    });
}

export interface ChartPoint {
  x: number;
  y: number;
  point: PriceHistoryPoint;
}

export interface PriceChart {
  points: ChartPoint[];
  path: string;
  min: number;
  max: number;
}

/**
 * Projects a store's priced points into an SVG viewBox. Returns null when there
 * is nothing to draw, which keeps the chart component free of geometry.
 */
export function buildPriceChart(
  series: PriceHistorySeries,
  width: number,
  height: number,
  padding = 12
): PriceChart | null {
  const priced = series.points.filter(
    (point): point is PriceHistoryPoint & { price: number } =>
      point.price !== null
  );
  if (priced.length === 0) return null;

  const prices = priced.map((point) => point.price);
  const rawMin = Math.min(...prices);
  const rawMax = Math.max(...prices);
  // Flat price lines still need vertical breathing room.
  const min = rawMin === rawMax ? Math.max(0, rawMin - 1) : rawMin;
  const max = rawMin === rawMax ? rawMax + 1 : rawMax;
  const span = max - min || 1;

  // Date gaps at either end should not stretch the axis beyond the data that
  // is actually plotted.
  const first = time(priced[0].recorded_at);
  const last = time(priced[priced.length - 1].recorded_at);
  const timeSpan = Math.max(1, last - first);

  const points = priced.map((point) => {
    const ratio = (time(point.recorded_at) - first) / timeSpan;
    const x = padding + ratio * (width - padding * 2);
    const y =
      padding + (1 - (point.price - min) / span) * (height - padding * 2);
    return { x, y, point };
  });

  return {
    points,
    path: points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
    min,
    max,
  };
}

export interface HistorySpan {
  /** Distinct days on which at least one store was checked. */
  checkCount: number;
  firstDate: string | null;
  lastDate: string | null;
}

/**
 * Summarizes the actual window covered by the snapshot instead of claiming a
 * fixed 180-day history the data does not have yet.
 */
export function historySpan(history: PriceHistoryPoint[]): HistorySpan {
  const dates = [
    ...new Set(
      history
        .map((point) => point.recorded_at.slice(0, 10))
        .filter((date) => date.length === 10)
    ),
  ].sort();
  return {
    checkCount: dates.length,
    firstDate: dates[0] ?? null,
    lastDate: dates[dates.length - 1] ?? null,
  };
}

export function historyChange(series: PriceHistorySeries): number | null {
  const priced = series.points.filter((point) => point.price !== null);
  if (priced.length < 2) return null;
  const first = priced[0].price as number;
  const last = priced[priced.length - 1]?.price as number;
  if (!first) return null;
  return Math.round(((last - first) / first) * 100);
}
