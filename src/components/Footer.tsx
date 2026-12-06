import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowUp, Gamepad2 } from 'lucide-react';
import type { Filters } from '@/lib/types';
import { fetchPricesUpdatedAt, formatSnapshotDate } from '@/lib/games';

interface FooterProps {
  onNavigate: (path: string) => void;
  onBrowseFilters: (patch: Partial<Filters>) => void;
  gameCount: number;
}

function FooterColumn({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div>
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-400">
        {title}
      </h2>
      <ul className="mt-4 space-y-2.5 text-sm text-gray-400">{children}</ul>
    </div>
  );
}

function FooterLink({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        onClick={onClick}
        className="text-left transition-colors hover:text-white"
      >
        {children}
      </button>
    </li>
  );
}

export default function Footer({
  onNavigate,
  onBrowseFilters,
  gameCount,
}: FooterProps) {
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchPricesUpdatedAt()
      .then((value) => {
        if (!cancelled) setUpdatedAt(value);
      })
      .catch(() => {
        // The footer date is informational; a failure must not break the page.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const backToTop = () => {
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <footer className="border-t border-white/10 bg-ink-900">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="max-w-sm">
            <div className="flex items-center gap-2 text-white">
              <Gamepad2 className="h-6 w-6 text-sky-400" />
              <span className="font-display text-lg font-extrabold tracking-tight">
                GAME<span className="text-sky-400">PEDIA</span>
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-gray-400">
              An independent game wiki and price tracker. Screenshots, trailers,
              requirements, and store prices in one place.
            </p>
            <div className="mt-4 h-6">
              {updatedAt && (
                <p className="inline-flex rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-gray-400">
                  Prices checked {formatSnapshotDate(updatedAt)}
                </p>
              )}
            </div>
          </div>

          <FooterColumn title="Explore">
            <FooterLink onClick={() => onNavigate('/')}>Home</FooterLink>
            <FooterLink onClick={() => onNavigate('/browse')}>
              Browse all games
            </FooterLink>
            <FooterLink onClick={() => onNavigate('/wishlist')}>
              Your wishlist
            </FooterLink>
          </FooterColumn>

          <FooterColumn title="Library">
            <FooterLink
              onClick={() => onBrowseFilters({ sort: 'rating-desc' })}
            >
              Highest rated
            </FooterLink>
            <FooterLink
              onClick={() => onBrowseFilters({ sort: 'release-desc' })}
            >
              Newest releases
            </FooterLink>
            <FooterLink onClick={() => onBrowseFilters({ onSaleOnly: true })}>
              On sale now
            </FooterLink>
          </FooterColumn>

          <FooterColumn title="Data">
            <li>Metacritic scores</li>
            <li>Wikipedia summaries</li>
            <li>Store prices, checked daily</li>
            <li>{gameCount} games tracked</li>
          </FooterColumn>
        </div>

        <div className="mt-10 border-t border-white/10 pt-6 text-xs leading-relaxed text-gray-400">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p>
              GamePedia is a game information wiki. Prices and availability are
              shown for reference only — purchases happen on the linked stores.
              Artwork and trademarks belong to their respective owners.
            </p>
            <button
              onClick={backToTop}
              className="flex shrink-0 items-center gap-1.5 self-start rounded-full border border-white/10 px-3 py-1.5 font-semibold text-gray-400 transition-colors hover:border-white/25 hover:text-white sm:self-auto"
            >
              Back to top
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
