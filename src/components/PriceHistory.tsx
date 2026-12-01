import { useMemo, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { PriceHistoryPoint } from '@/lib/types';
import { formatPrice } from '@/lib/games';
import {
  buildPriceChart,
  groupPriceHistory,
  historyChange,
} from '@/lib/priceHistory';
import { SectionCard } from '@/components/SectionCard';

const WIDTH = 640;
const HEIGHT = 180;

function shortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function money(value: number, currency: string): string {
  if (value === 0) return 'Free';
  return formatPrice(value, currency);
}

export default function PriceHistory({
  history,
}: {
  history: PriceHistoryPoint[];
}) {
  const series = useMemo(() => groupPriceHistory(history), [history]);
  const [selected, setSelected] = useState<number | null>(null);
  const active =
    series.find((item) => item.platform.id === selected) ?? series[0] ?? null;

  if (!active) return null;

  const chart = buildPriceChart(active, WIDTH, HEIGHT, 16);
  if (!chart) return null;

  const change = historyChange(active);
  const currency = active.latest?.currency ?? 'USD';
  const firstDate = active.points[0]?.recorded_at;
  const lastDate = active.points[active.points.length - 1]?.recorded_at;
  const firstPriced = active.points.find((point) => point.price !== null);
  const pricedCount = active.points.filter(
    (point) => point.price !== null
  ).length;

  return (
    <SectionCard id="history" title="Price history" icon={TrendingDown}>
      <p className="mt-1 text-xs text-gray-400">
        Daily store checks for the last 180 days. Select a store to compare its
        current price with its own past prices.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {series.map((item) => {
          const isActive = item.platform.id === active.platform.id;
          return (
            <button
              key={item.platform.id}
              onClick={() => setSelected(item.platform.id)}
              aria-pressed={isActive}
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isActive
                  ? 'border-sky-400/50 bg-sky-400/15 text-white'
                  : 'border-white/10 text-gray-400 hover:border-white/25 hover:text-white'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: item.platform.color }}
              />
              {item.platform.name}
              {item.latest && (
                <span className="text-gray-300">
                  {money(item.latest.price as number, item.latest.currency)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-lg border border-white/5 bg-black/20 px-3 pt-3">
        <p className="text-sm text-gray-400">
          Current{' '}
          <strong className="text-lg font-extrabold text-white">
            {active.latest
              ? money(active.latest.price as number, currency)
              : '—'}
          </strong>
          {active.lowest !== null && (
            <span className="ml-3 text-xs text-gray-500">
              Low {money(active.lowest, currency)}
            </span>
          )}
        </p>
        {change !== null && (
          <span
            className={`flex items-center gap-1 text-xs font-semibold ${
              change <= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {change <= 0 ? (
              <TrendingDown className="h-3.5 w-3.5" />
            ) : (
              <TrendingUp className="h-3.5 w-3.5" />
            )}
            {change === 0
              ? 'No change'
              : `${Math.abs(change)}% since tracking began`}
          </span>
        )}

        {pricedCount > 1 ? (
          <div className="mt-1 w-full pb-3">
            <div className="flex justify-between text-[10px] text-gray-500">
              <span>{money(chart.max, currency)}</span>
              <span>{money(chart.min, currency)}</span>
            </div>
            <svg
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              className="h-40 w-full"
              role="img"
              aria-label={`${active.platform.name} price history for the last 180 days`}
            >
              {[0.25, 0.5, 0.75].map((ratio) => (
                <line
                  key={ratio}
                  x1="0"
                  x2={WIDTH}
                  y1={HEIGHT * ratio}
                  y2={HEIGHT * ratio}
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                />
              ))}
              <polyline
                points={chart.path}
                fill="none"
                stroke={active.platform.color}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
              {chart.points.map(({ x, y, point }) => (
                <circle
                  key={`${point.recorded_at}-${point.price}`}
                  cx={x}
                  cy={y}
                  r="3"
                  fill={active.platform.color}
                  stroke="#0e0e12"
                  strokeWidth="1.5"
                >
                  <title>
                    {shortDate(point.recorded_at)}:{' '}
                    {money(point.price as number, point.currency)}
                  </title>
                </circle>
              ))}
            </svg>
            <div className="flex justify-between text-[11px] text-gray-500">
              <span>{firstDate ? shortDate(firstDate) : ''}</span>
              <span>{lastDate ? shortDate(lastDate) : ''}</span>
            </div>
          </div>
        ) : (
          <div className="mt-2 mb-3 w-full rounded-md border border-dashed border-white/10 px-4 py-4 text-center">
            <p className="text-sm font-semibold text-gray-300">
              Tracking began{' '}
              {firstPriced ? shortDate(firstPriced.recorded_at) : 'recently'}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Not enough history for a chart yet. This store&apos;s price is
              recorded with every daily check, so the chart appears after the
              next one.
            </p>
          </div>
        )}
      </div>
    </SectionCard>
  );
}
