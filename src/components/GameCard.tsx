import { useState } from 'react';
import { Heart, Star, Tag } from 'lucide-react';
import type { GameSummary } from '@/lib/types';
import { bestDeal, discountPercent, formatPrice } from '@/lib/games';
import { gamePath } from '@/lib/routes';
import { useWishlist } from '@/lib/wishlist';
import { boxFit, imageSrcSet } from '@/lib/images';
import GameCover from '@/components/GameCover';

interface GameCardProps {
  game: GameSummary;
  onOpen: (slug: string) => void;
}

export default function GameCard({ game, onOpen }: GameCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const [wideArt, setWideArt] = useState(false);
  const { has, toggle } = useWishlist();

  const cover = game.box_image ?? game.hero_image ?? '';
  const artFit = boxFit(cover);
  const showLogo = artFit === 'logo';
  const showContained = artFit === 'contain' || (artFit === 'cover' && wideArt);
  const wishlisted = has(game.slug);

  const deal = bestDeal(game);
  const discount = deal ? discountPercent(deal) : null;
  const platformCount = game.game_prices.length;

  return (
    <article className="group relative overflow-hidden rounded-lg border border-white/5 bg-[#1a1a22] transition-all duration-200 hover:-translate-y-1 hover:border-sky-400/40 hover:shadow-lg hover:shadow-sky-500/10 focus-within:border-sky-400/40">
      <div className="relative aspect-[2/3] overflow-hidden bg-[#14141b]">
        {!cover || imageFailed ? (
          <GameCover game={game} />
        ) : showLogo ? (
          // Wide transparent wordmarks (Fortnite, Minecraft) are title cards,
          // not posters: show the whole logo on a light panel.
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#dfe7f3] via-[#f3f6fb] to-[#c9d5e8] p-5">
            <img
              src={cover}
              srcSet={imageSrcSet(cover)}
              sizes="(min-width: 1280px) 220px, (min-width: 640px) 30vw, 45vw"
              alt={`${game.title} logo`}
              loading="lazy"
              decoding="async"
              className="max-h-[42%] w-[88%] object-contain drop-shadow-sm"
              onError={() => setImageFailed(true)}
            />
          </div>
        ) : showContained ? (
          // Square key art stays whole over a blurred copy instead of being
          // cropped down to a narrow poster.
          <div className="h-full w-full">
            <img
              src={cover}
              srcSet={imageSrcSet(cover)}
              sizes="(min-width: 1280px) 220px, (min-width: 640px) 30vw, 45vw"
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-lg"
            />
            <img
              src={cover}
              srcSet={imageSrcSet(cover)}
              sizes="(min-width: 1280px) 220px, (min-width: 640px) 30vw, 45vw"
              alt={`${game.title} cover art`}
              loading="lazy"
              decoding="async"
              className="relative h-full w-full object-contain p-2"
              onError={() => setImageFailed(true)}
            />
          </div>
        ) : (
          <img
            src={cover}
            srcSet={imageSrcSet(cover)}
            sizes="(min-width: 1280px) 220px, (min-width: 640px) 30vw, 45vw"
            alt={`${game.title} cover art`}
            loading="lazy"
            decoding="async"
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              if (naturalHeight > 0 && naturalWidth / naturalHeight > 1.15) {
                setWideArt(true);
              }
            }}
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1a1a22] via-transparent to-transparent" />
        {discount !== null && (
          <span className="absolute left-2 top-2 rounded bg-emerald-400 px-1.5 py-0.5 text-xs font-bold text-emerald-950">
            -{discount}%
          </span>
        )}
        {game.featured && (
          <span className="absolute right-2 top-2 rounded bg-amber-500/90 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-black">
            Featured
          </span>
        )}
        <button
          type="button"
          onClick={() => toggle(game.slug)}
          aria-label={
            wishlisted
              ? `Remove ${game.title} from wishlist`
              : `Add ${game.title} to wishlist`
          }
          aria-pressed={wishlisted}
          className={`absolute bottom-2 right-2 z-10 flex h-10 w-10 items-center justify-center rounded-full backdrop-blur transition-colors ${
            wishlisted
              ? 'bg-rose-500 text-white'
              : 'bg-black/50 text-gray-300 hover:bg-black/70 hover:text-white'
          }`}
        >
          <Heart className="h-4 w-4" fill={wishlisted ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-1 text-sm font-semibold text-white">
              <a
                href={gamePath(game.slug)}
                onClick={(event) => {
                  if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey ||
                    event.button !== 0
                  ) {
                    return;
                  }
                  event.preventDefault();
                  onOpen(game.slug);
                }}
                className="py-0.5 transition-colors after:absolute after:inset-0 after:content-[''] group-hover:text-sky-400"
              >
                {game.title}
              </a>
            </h3>
          </div>
          {game.rating !== null && (
            <span className="flex shrink-0 items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-xs font-semibold text-amber-400">
              <Star className="h-3 w-3" fill="currentColor" />
              {Number(game.rating).toFixed(0)}
            </span>
          )}
        </div>
        <p className="mt-1 line-clamp-1 text-xs text-gray-400">
          {game.genres.slice(0, 3).join(' • ')}
        </p>
        <div className="mt-2 flex items-center justify-between">
          {deal ? (
            <div className="flex items-baseline gap-1.5">
              {discount !== null && deal.regular_price !== null && (
                <span className="text-xs text-gray-400 line-through">
                  {formatPrice(deal.regular_price)}
                </span>
              )}
              <span className="text-sm font-bold text-white">
                {formatPrice(deal.price, deal.currency)}
              </span>
            </div>
          ) : (
            <span className="text-sm font-bold text-white">Free</span>
          )}
          <span className="flex items-center gap-1 text-[11px] text-gray-400">
            <Tag className="h-3 w-3" />
            {platformCount} store{platformCount !== 1 ? 's' : ''}
          </span>
        </div>
      </div>
    </article>
  );
}
