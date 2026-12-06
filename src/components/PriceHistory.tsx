import { useMemo, useState } from 'react';
import { ArrowUpRight, TrendingDown, TrendingUp } from 'lucide-react';
import type { Price, PriceHistoryPoint } from '@/lib/types';
import {
  discountPercent,
  formatPrice,
  formatSnapshotDate,
  storeHref,
} from '@/lib/games';
import {
  buildPriceChart,
  groupPriceHistory,
  historyChange,
  historySpan,
} from '@/lib/priceHistory';
import { SectionCard } from '@/components/SectionCard';

const WIDTH = 640;
const HEIGHT = 180;

function shortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function longDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function money(value: number, currency: string): string {
  if (value === 0) return 'Free';
  return formatPrice(value, currency);
}

function StoreRows({
  prices,
  title,
}: {
  prices: Price[];
  title: string;
}) {
  if (prices.length === 0) return null;

  return (
    <div className="mt-5 border-t border-white/5 pt-4">
      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">
        Where to buy
      </h3>
      <div className="mt-2 divide-y divide-white/5">
        {prices.map((price) => {
          const platform = price.platforms;
          const discount = discountPercent(price);
          return (
            <div
              key={price.id}
              className="flex items-center gap-3 py-3 first:pt-1 last:pb-0"
            >
              <span
                className="h-8 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: platform?.color ?? '#94a3b8' }}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">
                  {platform?.name ?? 'Unknown store'}
                </p>
                <p className="text-xs text-gray-400">
                  {discount !== null ? (
                    <span className="font-semibold text-emerald-400">
                      Save {discount}%
                    </span>
                  ) : (
                    'Standard edition'
                  )}
                  {price.updated_at
                    ? ` · Updated ${formatSnapshotDate(price.updated_at)}`
                    : ''}
                </p>
              </div>
              <div className="text-right">
                {price.price === 0 ? (
                  <span className="text-sm font-bold text-emerald-400">
                    Free
                  </span>
                ) : (
                  <div className="flex items-baseline justify-end gap-2">
                    {discount !== null && price.regular_price !== null && (
                      <span className="text-xs text-gray-400 line-through">
                        {formatPrice(price.regular_price, price.currency)}
                      </span>
                    )}
                    <span
                      className={`text-sm font-bold ${
                        discount !== null ? 'text-emerald-400' : 'text-white'
                      }`}
                    >
                      {formatPrice(price.price, price.currency)}
                    </span>
                  </div>
                )}
              </div>
              {(price.product_url || price.store_url) && (
                <a
                  href={storeHref(price, title)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={
                    price.product_url
                      ? `Visit ${title} on ${platform?.name ?? 'the store'}`
                      : `Search ${platform?.name ?? 'the store'} for ${title}`
                  }
                  className="flex min-h-9 shrink-0 items-center gap-1 rounded-md border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-gray-300 transition-colors hover:border-sky-400/50 hover:text-sky-300"
                >
                  {price.product_url ? 'Visit' : 'Search'}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] text-gray-400">
        Purchases happen on the store&apos;s website. Prices are snapshots from
        the latest check and may change before checkout.
      </p>
    </div>
  );
}

export default function PriceHistory({
  history,
  prices,
  title,
}: {
  history: PriceHistoryPoint[];
  prices: Price[];
  title: string;
}) {
  const series = useMemo(() => groupPriceHistory(history), [history]);
  const [selected, setSelected] = useState<number | null>(null);
  const active =
    series.find((item) => item.platform.id === selected) ?? series[0] ?? null;

  if (!active) return null;

  const chart = buildPriceChart(active, WIDTH, HEIGHT, 16);
  const change = historyChange(active);
  const currency = active.latest?.currency ?? 'USD';
  const pricedPoints = active.points.filter((point) => point.price !== null);
  const firstPriced = pricedPoints[0] ?? null;
  const lastPriced = pricedPoints[pricedPoints.length - 1] ?? null;
  const pricedCount = pricedPoints.length;
  const highest = pricedPoints.reduce(
    (max, point) => Math.max(max, Number(point.price)),
    0
  );
  const flat = pricedCount > 0 && highest === active.lowest;
  // Describe the selected store's own tracking window; the number of checks
  // should match the points plotted for that store, not the whole catalog.
  const span = historySpan(active.points);

  const trackingCopy = span.firstDate
    ? `Tracking since ${longDate(span.firstDate)}${
        span.lastDate && span.lastDate !== span.firstDate
          ? ` through ${longDate(span.lastDate)}`
          : ''
      } · ${span.checkCount} daily check${span.checkCount === 1 ? '' : 's'}.`
    : 'No price checks recorded yet.';

  return (
    <SectionCard
      id="history"
      title="Prices & history"
      icon={TrendingDown}
      eyebrow="The market"
    >
      <p className="mt-3 text-sm leading-relaxed text-gray-300">
        {trackingCopy} Select a store to compare its current price with its own
        past checks.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {series.map((item) => {
          const isActive = item.platform.id === active.platform.id;
          return (
            <button
              key={item.platform.id}
              onClick={() => setSelected(item.platform.id)}
              aria-pressed={isActive}
              className={`flex min-h-9 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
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

      <div className="mt-4 rounded-lg border border-white/5 bg-black/20 px-3 pt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-sm text-gray-400">
            Current{' '}
            <strong className="text-lg font-extrabold text-white">
              {active.latest
                ? money(active.latest.price as number, currency)
                : '—'}
            </strong>
            {active.lowest !== null && (
              <span className="ml-3 text-xs text-gray-400">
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
        </div>

        {pricedCount >= 3 ? (
          flat ? (
            <div className="mt-2 w-full pb-3">
              <p className="text-xs text-gray-400">
                Held at{' '}
                <strong className="font-semibold text-gray-200">
                  {money(highest, currency)}
                </strong>{' '}
                across {pricedCount} checks
              </p>
              <svg
                viewBox={`0 0 ${WIDTH} 40`}
                className="mt-1 h-10 w-full"
                role="img"
                aria-label={`${active.platform.name} price held at ${money(
                  highest,
                  currency
                )} across ${pricedCount} checks from ${shortDate(
                  firstPriced?.recorded_at ?? ''
                )} to ${shortDate(lastPriced?.recorded_at ?? '')}`}
              >
                <line
                  x1="16"
                  x2={WIDTH - 16}
                  y1="20"
                  y2="20"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="1"
                />
                {chart!.points.map(({ x, point }) => (
                  <circle
                    key={`${point.recorded_at}-${point.price}`}
                    cx={x}
                    cy="20"
                    r="3.5"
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
              <div className="flex justify-between text-[11px] text-gray-400">
                <span>
                  {firstPriced ? shortDate(firstPriced.recorded_at) : ''}
                </span>
                <span>
                  {lastPriced ? shortDate(lastPriced.recorded_at) : ''}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-1 w-full pb-3">
              <div className="flex justify-between text-[10px] text-gray-400">
                <span>{money(highest, currency)}</span>
                <span>
                  {active.lowest !== null ? money(active.lowest, currency) : ''}
                </span>
              </div>
              <svg
                viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                className="h-40 w-full"
                role="img"
                aria-label={`${active.platform.name} price history from ${shortDate(
                  firstPriced?.recorded_at ?? ''
                )} to ${shortDate(
                  lastPriced?.recorded_at ?? ''
                )}, ${pricedCount} priced checks`}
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
                  points={chart!.path}
                  fill="none"
                  stroke={active.platform.color}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
                {chart!.points.map(({ x, y, point }) => (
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
              <div className="flex justify-between text-[11px] text-gray-400">
                <span>
                  {firstPriced ? shortDate(firstPriced.recorded_at) : ''}
                </span>
                <span>
                  {lastPriced ? shortDate(lastPriced.recorded_at) : ''}
                </span>
              </div>
            </div>
          )
        ) : (
          <div className="mb-3 mt-2 w-full rounded-md border border-dashed border-white/10 px-4 py-4 text-center">
            <p className="text-sm font-semibold text-gray-300">
              {pricedCount === 0
                ? 'No price recorded for this store yet'
                : `Tracking began ${
                    firstPriced ? shortDate(firstPriced.recorded_at) : 'recently'
                  }`}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              {pricedCount === 0
                ? 'The next daily check will add the first point.'
                : `The chart appears after three priced checks. This store has ${pricedCount}.`}
            </p>
          </div>
        )}
      </div>

      <StoreRows prices={prices} title={title} />
    </SectionCard>
  );
}
