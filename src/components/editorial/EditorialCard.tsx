import type { GameSummary } from '@/lib/types';
import { gamePath } from '@/lib/routes';
import { heroSrcSet } from '@/lib/images';
import { Eyebrow } from '@/components/editorial/Eyebrow';

export function EditorialCard({
  game,
  eyebrow,
  priority = false,
  className = '',
}: {
  game: GameSummary;
  eyebrow?: string;
  priority?: boolean;
  className?: string;
}) {
  const art = game.hero_image ?? game.box_image ?? '';
  const meta = [
    game.rating !== null ? `Metacritic ${Number(game.rating).toFixed(0)}` : null,
    game.genres[0],
    game.price_display,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <a
      href={gamePath(game.slug)}
      className={`group relative block overflow-hidden rounded-xl border border-white/10 bg-ink-800 transition-colors duration-200 hover:border-sky-400/50 focus-visible:border-sky-400 ${className}`}
    >
      <div className="relative aspect-[16/9] overflow-hidden bg-ink-700">
        {art && (
          <img
            src={art}
            srcSet={heroSrcSet(art)}
            sizes="(min-width: 1024px) 380px, (min-width: 640px) 55vw, 85vw"
            alt={`${game.title} artwork`}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/30 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <h3 className="mt-1.5 font-display text-xl font-bold tracking-display text-white sm:text-2xl">
            {game.title}
          </h3>
          <p className="mt-1 text-xs text-gray-300">{meta}</p>
        </div>
      </div>
    </a>
  );
}
