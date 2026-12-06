import { describe, expect, it } from 'vitest';
import {
  buildPriceChart,
  groupPriceHistory,
  historyChange,
  historySpan,
} from './priceHistory';
import type { PriceHistoryPoint, Platform } from './types';

const steam: Platform = {
  id: 1,
  name: 'Steam',
  slug: 'steam',
  color: '#66c0f4',
};
const xbox: Platform = {
  id: 3,
  name: 'Xbox',
  slug: 'xbox',
  color: '#107c10',
};

function point(
  recorded_at: string,
  price: number | null,
  platform: Platform = steam
): PriceHistoryPoint {
  return {
    platform_id: platform.id,
    price,
    regular_price: price,
    on_sale: false,
    currency: 'USD',
    recorded_at,
    platforms: platform,
  };
}

describe('groupPriceHistory', () => {
  it('groups stores, sorts points and ignores unknown platforms', () => {
    const series = groupPriceHistory([
      point('2026-11-03', 30),
      point('2026-11-01', 20),
      point('2026-11-02', null),
      { ...point('2026-11-01', 15, xbox), platforms: null },
    ]);

    expect(series).toHaveLength(1);
    expect(series[0].platform.name).toBe('Steam');
    expect(series[0].points.map((item) => item.recorded_at)).toEqual([
      '2026-11-01',
      '2026-11-02',
      '2026-11-03',
    ]);
    expect(series[0].latest?.price).toBe(30);
    expect(series[0].lowest).toBe(20);
  });

  it('orders stores by current price and prefers stores with more history', () => {
    const series = groupPriceHistory([
      point('2026-11-01', 20),
      point('2026-11-05', 10, xbox),
      point('2026-11-05', null, { ...steam, id: 6, name: 'GOG' }),
    ]);
    expect(series.map((item) => item.platform.name)).toEqual([
      'Xbox',
      'Steam',
      'GOG',
    ]);
  });

  it('keeps a store with only unpriced points out of the latest price', () => {
    const series = groupPriceHistory([point('2026-11-01', null)]);
    expect(series[0].latest).toBeNull();
    expect(series[0].lowest).toBeNull();
  });
});

describe('buildPriceChart', () => {
  it('returns null when there is nothing to plot', () => {
    const series = groupPriceHistory([point('2026-11-01', null)])[0];
    expect(buildPriceChart(series, 100, 100)).toBeNull();
  });

  it('projects priced points inside the padded viewBox', () => {
    const series = groupPriceHistory([
      point('2026-11-01', 20),
      point('2026-11-02', 10),
      point('2026-11-03', 30),
    ])[0];
    const chart = buildPriceChart(series, 100, 100, 10);
    expect(chart).not.toBeNull();
    expect(chart!.points).toHaveLength(3);
    expect(chart!.points[0].x).toBe(10);
    expect(chart!.points[2].x).toBe(90);
    // The cheapest point sits at the bottom of the plot.
    expect(chart!.points[1].y).toBe(90);
    expect(chart!.min).toBe(10);
    expect(chart!.max).toBe(30);
  });

  it('draws a flat line in the vertical middle', () => {
    const series = groupPriceHistory([
      point('2026-11-01', 20),
      point('2026-11-02', 20),
    ])[0];
    const chart = buildPriceChart(series, 100, 100, 10);
    expect(chart!.points.every((item) => item.y === 50)).toBe(true);
  });

  it('spans the priced points, not unpriced gaps at either end', () => {
    const series = groupPriceHistory([
      point('2026-10-01', null),
      point('2026-11-01', 20),
      point('2026-11-03', 10),
      point('2026-12-01', null),
    ])[0];
    const chart = buildPriceChart(series, 100, 100, 10);
    expect(chart!.points[0].x).toBe(10);
    expect(chart!.points[chart!.points.length - 1].x).toBe(90);
  });
});

describe('historySpan', () => {
  it('reports the actual first and last day of the snapshot', () => {
    expect(
      historySpan([
        point('2026-11-30', 20),
        point('2026-12-02', 20),
        point('2026-12-01', 15, xbox),
        point('2026-12-02', 18, xbox),
      ])
    ).toEqual({
      checkCount: 3,
      firstDate: '2026-11-30',
      lastDate: '2026-12-02',
    });
  });

  it('returns an empty span without history', () => {
    expect(historySpan([])).toEqual({
      checkCount: 0,
      firstDate: null,
      lastDate: null,
    });
  });
});

describe('historyChange', () => {
  it('reports percent change from the first priced point', () => {
    const series = groupPriceHistory([
      point('2026-11-01', 20),
      point('2026-11-02', 15),
    ])[0];
    expect(historyChange(series)).toBe(-25);
  });

  it('returns null until there are two priced points', () => {
    expect(historyChange(groupPriceHistory([point('2026-11-01', 20)])[0])).toBeNull();
  });
});
