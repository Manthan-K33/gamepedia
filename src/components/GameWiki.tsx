import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type HlsType from 'hls.js';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Images,
  Monitor,
  MonitorSmartphone,
  Play,
  Tag as TagIcon,
  X,
  Youtube,
} from 'lucide-react';
import type {
  DescriptionSection,
  GameRequirements,
  GameVideo,
  Screenshot,
} from '@/lib/types';
import { SectionCard } from '@/components/SectionCard';
import { useModalFocus } from '@/lib/useModalFocus';

function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).filter((block) => block.trim());
  return (
    <>
      {blocks.map((block, index) => {
        const lines = block
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);
        if (lines.length > 0 && lines.every((line) => line.startsWith('•'))) {
          return (
            <ul key={index} className="mt-2 space-y-1.5">
              {lines.map((line, i) => (
                <li
                  key={i}
                  className="flex gap-2 text-sm leading-relaxed text-gray-300"
                >
                  <span className="text-sky-400">•</span>
                  <span>{line.replace(/^•\s*/, '')}</span>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p
            key={index}
            className="mt-2 text-sm leading-relaxed text-gray-300 first:mt-0"
          >
            {lines.join(' ')}
          </p>
        );
      })}
    </>
  );
}

function CollapsibleText({
  text,
  threshold = 420,
  children,
}: {
  text: string;
  threshold?: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const collapsible = text.length > threshold;

  return (
    <div className="relative mt-3">
      <div className={collapsible && !open ? 'max-h-56 overflow-hidden' : ''}>
        {children}
      </div>
      {collapsible && !open && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-ink-800 to-transparent" />
      )}
      {collapsible && (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="relative z-10 mt-3 text-xs font-semibold text-sky-300 transition-colors hover:text-sky-200"
        >
          {open ? 'Show less' : 'Read more'}
        </button>
      )}
    </div>
  );
}

function GalleryBody({ title, shots }: { title: string; shots: Screenshot[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useModalFocus(
    openIndex !== null,
    dialogRef,
    () => setOpenIndex(null),
    closeRef
  );

  useEffect(() => {
    if (openIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        setOpenIndex((current) =>
          current === null ? current : (current + 1) % shots.length
        );
      }
      if (event.key === 'ArrowLeft') {
        setOpenIndex((current) =>
          current === null ? current : (current - 1 + shots.length) % shots.length
        );
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openIndex, shots.length]);

  const visible = shots.slice(0, 6);
  const current = openIndex === null ? null : shots[openIndex];

  return (
    <>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {visible.map((shot, index) => (
          <button
            key={shot.full}
            type="button"
            onClick={() => setOpenIndex(index)}
            aria-label={`View screenshot ${index + 1} of ${shots.length} for ${title}`}
            className="group relative overflow-hidden rounded-lg border border-white/5 bg-black/40"
          >
            <img
              src={shot.thumb}
              alt=""
              loading="lazy"
              decoding="async"
              className="aspect-video w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover:bg-black/30 group-hover:opacity-100">
              <span className="rounded-full bg-black/70 p-2">
                <Images className="h-4 w-4 text-white" />
              </span>
            </span>
          </button>
        ))}
      </div>
      {shots.length > visible.length && (
        <p className="mt-2 text-xs text-gray-400">
          Showing {visible.length} of {shots.length} screenshots.
        </p>
      )}

      {current && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${title} screenshots`}
          tabIndex={-1}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => setOpenIndex(null)}
        >
          <button
            ref={closeRef}
            type="button"
            onClick={() => setOpenIndex(null)}
            aria-label="Close screenshots"
            className="absolute right-4 top-4 flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setOpenIndex((index) =>
                index === null ? index : (index - 1 + shots.length) % shots.length
              );
            }}
            aria-label="Previous screenshot"
            className="absolute left-2 flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 sm:left-6"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <figure
            className="flex max-h-full max-w-6xl flex-col items-center"
            onClick={(event) => event.stopPropagation()}
          >
            <img
              src={current.full}
              alt={`${title} screenshot ${(openIndex ?? 0) + 1}`}
              className="max-h-[82vh] w-auto max-w-full rounded-lg object-contain"
            />
            <figcaption className="mt-3 text-xs text-gray-400">
              {(openIndex ?? 0) + 1} / {shots.length} · {title}
            </figcaption>
          </figure>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setOpenIndex((index) =>
                index === null ? index : (index + 1) % shots.length
              );
            }}
            aria-label="Next screenshot"
            className="absolute right-2 flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 sm:right-6"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>
      )}
    </>
  );
}

function TrailerBody({
  title,
  videos,
  steamAppId,
}: {
  title: string;
  videos: GameVideo[];
  steamAppId?: number | null;
}) {
  const [active, setActive] = useState(false);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const video = videos[index] ?? null;
  const youtubeId = video?.youtube?.trim() || null;
  const poster =
    video?.poster ||
    (youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : '');
  const youtubeUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${title} gameplay`
  )}`;

  useEffect(() => {
    if (!active || !videoRef.current || !video || youtubeId) return;
    const element = videoRef.current;
    let instance: HlsType | null = null;
    let cancelled = false;
    setError(null);

    const attach = async () => {
      if (element.canPlayType('application/vnd.apple.mpegurl') && video.hls) {
        element.src = video.hls;
        return;
      }
      if (!video.hls) {
        setError('This trailer format is not supported here.');
        return;
      }
      try {
        const { default: Hls } = await import('hls.js');
        if (cancelled) return;
        if (!Hls.isSupported()) {
          setError('This browser cannot play the trailer.');
          return;
        }
        instance = new Hls({ maxBufferLength: 20 });
        instance.loadSource(video.hls);
        instance.attachMedia(element);
        instance.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) setError('The trailer could not be played here.');
        });
      } catch {
        setError('The trailer could not be loaded.');
      }
    };

    attach();
    return () => {
      cancelled = true;
      instance?.destroy();
    };
  }, [active, video, youtubeId]);

  return (
    <>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-white">Trailer</h3>
        <a
          href={youtubeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-[11px] font-semibold text-gray-400 transition-colors hover:text-sky-300"
        >
          <Youtube className="h-3.5 w-3.5" />
          More videos
        </a>
      </div>

      {!active && video && (
        <button
          type="button"
          onClick={() => setActive(true)}
          className="group relative mt-3 block w-full overflow-hidden rounded-lg border border-white/5 bg-black"
        >
          {poster && (
            <img
              src={poster}
              alt=""
              loading="lazy"
              decoding="async"
              className="aspect-video w-full object-cover opacity-80 transition-opacity group-hover:opacity-100"
            />
          )}
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-black shadow-lg transition-transform group-hover:scale-110">
              <Play className="ml-0.5 h-6 w-6" fill="currentColor" />
            </span>
          </span>
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-left">
            <span className="block text-sm font-semibold text-white">
              <span className="sr-only">Play </span>
              {video.name}
            </span>
            <span className="block text-xs text-gray-300">
              Official video · plays here, no account needed
            </span>
          </span>
        </button>
      )}

      {!video && (
        <p className="mt-3 text-sm text-gray-300">
          No embedded trailer for this game yet.{' '}
          <a
            href={youtubeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-sky-300 hover:text-sky-200"
          >
            Find gameplay on YouTube
          </a>
          .
        </p>
      )}

      {active && video && (
        <div className="mt-3">
          {youtubeId ? (
            <iframe
              key={youtubeId}
              src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`}
              title={`${video.name} — ${title}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="aspect-video w-full rounded-lg border-0 bg-black"
            />
          ) : (
            <video
              key={video.hls}
              ref={videoRef}
              controls
              autoPlay
              playsInline
              poster={poster}
              className="aspect-video w-full rounded-lg bg-black"
            />
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-gray-400">{video.name}</p>
            <div className="flex items-center gap-2">
              {youtubeId && (
                <a
                  href={`https://www.youtube.com/watch?v=${youtubeId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs font-semibold text-gray-400 hover:text-sky-300"
                >
                  YouTube
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {videos.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setActive(false);
                    setIndex((current) => (current + 1) % videos.length);
                  }}
                  className="text-xs font-semibold text-sky-300 hover:text-sky-200"
                >
                  Next trailer
                </button>
              )}
              {steamAppId && (
                <a
                  href={`https://store.steampowered.com/app/${steamAppId}/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs font-semibold text-gray-400 hover:text-sky-300"
                >
                  Steam page
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
          {error && (
            <p className="mt-2 rounded-md border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
              {error}{' '}
              <a
                href={youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline"
              >
                Watch it on YouTube
              </a>
              .
            </p>
          )}
        </div>
      )}
    </>
  );
}

export function MediaSection({
  title,
  videos,
  steamAppId,
  screenshots,
}: {
  title: string;
  videos: GameVideo[];
  steamAppId?: number | null;
  screenshots: Screenshot[];
}) {
  return (
    <SectionCard
      id="media"
      title="Media"
      icon={Images}
      eyebrow="Watch & see"
    >
      <TrailerBody title={title} videos={videos} steamAppId={steamAppId} />
      {screenshots.length > 0 && (
        <div className="mt-6 border-t border-white/5 pt-5">
          <h3 className="text-sm font-bold text-white">Screenshots</h3>
          <GalleryBody title={title} shots={screenshots} />
        </div>
      )}
    </SectionCard>
  );
}

export function GameplayCard({
  sections,
  features = [],
  wikiGameplay,
  wikiUrl,
  tags = [],
  platforms = [],
  onFilterTag,
  onFilterPlatform,
}: {
  sections: DescriptionSection[];
  features?: string[];
  wikiGameplay?: string | null;
  wikiUrl?: string;
  tags?: string[];
  platforms?: string[];
  onFilterTag?: (tag: string) => void;
  onFilterPlatform?: (platform: string) => void;
}) {
  const storeText = sections
    .map((section) => `${section.heading} ${section.body}`)
    .join(' ');

  return (
    <SectionCard
      id="gameplay"
      title="Gameplay"
      icon={Play}
      eyebrow="How it plays"
    >
      {features.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {features.map((feature) => (
            <li
              key={feature}
              className="flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-xs text-gray-300"
            >
              <Check className="h-3 w-3 text-emerald-400" />
              {feature}
            </li>
          ))}
        </ul>
      )}

      {platforms.length > 0 && (
        <div className="mt-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            <MonitorSmartphone className="h-3.5 w-3.5" />
            Available on
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {platforms.map((platform) => (
              <button
                key={platform}
                type="button"
                onClick={() => onFilterPlatform?.(platform)}
                className="rounded-full border border-white/10 px-2.5 py-1 text-xs font-medium text-gray-300 transition-colors hover:border-sky-400/40 hover:text-sky-200"
              >
                {platform}
              </button>
            ))}
          </div>
        </div>
      )}

      {sections.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-bold text-white">From the store page</h3>
          <CollapsibleText text={storeText}>
            {sections.map((section, index) => (
              <div
                key={`${section.heading}-${index}`}
                className="mt-4 first:mt-0"
              >
                <h4 className="text-sm font-semibold text-gray-200">
                  {section.heading}
                </h4>
                <RichText text={section.body} />
              </div>
            ))}
          </CollapsibleText>
          <p className="mt-3 text-[11px] text-gray-400">
            Description from the Steam store page.
          </p>
        </div>
      )}

      {wikiGameplay && (
        <div className="mt-6 border-t border-white/5 pt-5">
          <h3 className="text-sm font-bold text-white">How it plays</h3>
          <CollapsibleText text={wikiGameplay} threshold={480}>
            <RichText text={wikiGameplay} />
          </CollapsibleText>
          <p className="mt-3 text-[11px] text-gray-400">
            Gameplay summary from{' '}
            {wikiUrl ? (
              <a
                href={wikiUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-sky-300 hover:text-sky-200"
              >
                Wikipedia
              </a>
            ) : (
              'Wikipedia'
            )}
            , available under CC BY-SA 4.0.
          </p>
        </div>
      )}

      {tags.length > 0 && (
        <div className="mt-6 border-t border-white/5 pt-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            <TagIcon className="h-3.5 w-3.5" />
            Tags
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onFilterTag?.(tag)}
                className="rounded-full bg-sky-400/10 px-2.5 py-1 text-xs font-medium text-sky-200 transition-colors hover:bg-sky-400/20"
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      )}
    </SectionCard>
  );
}

export function RequirementsCard({
  requirements,
  languages = [],
}: {
  requirements: GameRequirements;
  languages?: string[];
}) {
  const [open, setOpen] = useState(false);
  const [allLanguages, setAllLanguages] = useState(false);
  const visibleLanguages = allLanguages ? languages : languages.slice(0, 8);
  const columns = [
    { label: 'Minimum', value: requirements.minimum },
    { label: 'Recommended', value: requirements.recommended },
  ].filter((column) => column.value);

  return (
    <SectionCard
      id="requirements"
      title="System requirements"
      icon={Monitor}
      eyebrow="Before you install"
      action={
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="text-[11px] font-semibold text-sky-300 transition-colors hover:text-sky-200"
        >
          {open ? 'Hide' : 'Show'}
        </button>
      }
    >
      {!open ? (
        <p className="mt-3 text-sm text-gray-300">
          {requirements.minimum.split('\n')[0]} —{' '}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="font-semibold text-sky-300 hover:text-sky-200"
          >
            see the full PC specs
          </button>
        </p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {columns.map((column) => (
            <div key={column.label} className="rounded-lg bg-white/[0.03] p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                {column.label}
              </h3>
              <ul className="mt-2 space-y-1.5">
                {column.value!.split('\n').map((line) => (
                  <li
                    key={line}
                    className="text-sm leading-relaxed text-gray-300"
                  >
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {languages.length > 0 && (
        <div className="mt-5 border-t border-white/5 pt-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">
            Languages
          </h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {visibleLanguages.map((language) => (
              <span
                key={language}
                className="rounded-full bg-white/5 px-2.5 py-1 text-xs text-gray-300"
              >
                {language}
              </span>
            ))}
          </div>
          {languages.length > 8 && (
            <button
              type="button"
              onClick={() => setAllLanguages((value) => !value)}
              aria-expanded={allLanguages}
              className="mt-2 min-h-9 text-[11px] font-semibold text-sky-300 hover:text-sky-200"
            >
              {allLanguages ? 'Show fewer' : `+${languages.length - 8} more`}
            </button>
          )}
        </div>
      )}
      <p className="mt-3 text-[11px] text-gray-400">
        PC specifications and languages from the Steam store page.
      </p>
    </SectionCard>
  );
}
