import type { JourneyItem } from '../lib/types';
import { alpha, lift } from './tint';

const LEG_COLORS = ['#34d399', '#38bdf8', '#a78bfa', '#fbbf24', '#fb7185', '#2dd4bf'];
const legColor = (i: number) => LEG_COLORS[i % LEG_COLORS.length];

export interface JourneyViewProps {
  items: JourneyItem[];
  seed: number;
  playingUrl: string | null;
  onPlay(url: string | null): void;
  onPlayAll(): void;
  onRemix(): void;
  /** Display name for a city slug (transit stops carry slugs). */
  cityName(slug: string): string;
  /** Super-genre label for a genre slug (Taste Lens tag). */
  superLabel(slug: string): string;
}

/**
 * The Journey: the Trip Mix as a vertical timeline whose seams are audible —
 * between two city chapters, transit stops walk the genre embedding from one
 * sound to the next (see src/lib/journey.ts).
 */
export default function JourneyView({ items, seed, playingUrl, onPlay, onPlayAll, onRemix, cityName, superLabel }: JourneyViewProps) {
  if (items.length === 0) return null;

  // Group into chapter blocks / transit runs while preserving order.
  const blocks: Array<{ kind: 'city'; legIndex: number; citySlug: string; items: JourneyItem[] } | { kind: 'transit'; items: JourneyItem[] }> = [];
  for (const item of items) {
    const last = blocks[blocks.length - 1];
    if (item.kind === 'stop') {
      if (last?.kind === 'city' && last.legIndex === item.stop.legIndex) last.items.push(item);
      else blocks.push({ kind: 'city', legIndex: item.stop.legIndex, citySlug: item.stop.citySlug, items: [item] });
    } else {
      if (last?.kind === 'transit') last.items.push(item);
      else blocks.push({ kind: 'transit', items: [item] });
    }
  }

  const row = (
    key: string,
    color: string,
    name: string,
    sub: string | null,
    url: string | null,
    tag: string,
    translated = false,
  ) => {
    const playing = !!url && url === playingUrl;
    return (
      <li key={key} className="flex items-center gap-3 py-1.5" style={playing ? { background: alpha(color, 0.08) } : undefined}>
        <button
          type="button"
          onClick={() => onPlay(playing ? null : url)}
          disabled={!url}
          aria-label={`${playing ? 'Stop' : 'Play'} ${name}`}
          className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border text-[10px] transition duration-200 disabled:cursor-not-allowed disabled:opacity-30"
          style={{ borderColor: alpha(color, playing ? 0.9 : 0.4), background: alpha(color, playing ? 0.28 : 0.1), color: lift(color) }}
        >
          <span aria-hidden="true">{playing ? '⏸' : '▶'}</span>
        </button>
        <div className="min-w-0 flex-1">
          <span className="truncate text-sm font-medium" style={{ color: lift(color) }}>{name}</span>
          {sub && <p className="truncate text-xs text-slate-500">{sub}</p>}
        </div>
        {translated && (
          <span
            className="shrink-0 cursor-help rounded-full border border-slate-700 bg-slate-950/60 px-1.5 py-px text-[9px] tracking-wide text-slate-400"
            title="no native match for your lens — the city's closest genre stands in"
          >
            ≈ closest match here
          </span>
        )}
        <span className="shrink-0 rounded-full border border-slate-700 px-1.5 py-px text-[9px] tracking-wide text-slate-500 uppercase">
          {tag}
        </span>
      </li>
    );
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-slate-800 bg-gradient-to-r from-emerald-500/10 via-transparent to-transparent px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight">
            Journey
            <span className="ml-2 font-mono text-xs font-normal tracking-wide text-slate-500">· seed {seed}</span>
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            The mix with its seams made audible — transit stops walk the genre map between cities.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onRemix}
            className="cursor-pointer rounded-full border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 transition duration-200 hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100"
          >
            <span aria-hidden="true">🎲</span> Remix
          </button>
          <button
            type="button"
            onClick={onPlayAll}
            className="cursor-pointer rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition duration-200 hover:bg-emerald-400"
          >
            <span aria-hidden="true">▶</span> Play journey
          </button>
        </div>
      </header>

      <div className="space-y-1 px-4 py-4 sm:px-6">
        {blocks.map((b, bi) =>
          b.kind === 'city' ? (
            <div key={bi} className="rounded-xl border p-3" style={{ borderColor: alpha(legColor(b.legIndex), 0.35) }}>
              <p className="mb-1 text-[10px] font-semibold tracking-[0.2em] uppercase" style={{ color: legColor(b.legIndex) }}>
                {cityName(b.citySlug)}
              </p>
              <ol className="divide-y divide-slate-800/50">
                {b.items.map(it =>
                  it.kind === 'stop'
                    ? row(
                        `s-${it.stop.genre.slug}`,
                        it.stop.genre.color,
                        it.stop.genre.name,
                        it.stop.genre.example,
                        it.stop.genre.previewUrl,
                        it.stop.isBridge ? '⌁ bridge' : superLabel(it.stop.genre.slug),
                        it.stop.via === 'translated',
                      )
                    : null,
                )}
              </ol>
            </div>
          ) : (
            <div key={bi} className="ml-5 border-l border-dashed border-slate-700 py-1 pl-4 opacity-80">
              {b.items.map(it =>
                it.kind === 'transit' ? (
                  <div key={`t-${it.transit.genreSlug}`}>
                    <p className="text-[10px] tracking-wide text-slate-600 uppercase">
                      in transit: {cityName(it.transit.fromCity)} → {cityName(it.transit.toCity)}
                    </p>
                    <ol>
                      {row(
                        `tr-${it.transit.genreSlug}`,
                        it.transit.color,
                        it.transit.name,
                        it.transit.example,
                        it.transit.previewUrl,
                        superLabel(it.transit.genreSlug),
                      )}
                    </ol>
                  </div>
                ) : null,
              )}
            </div>
          ),
        )}
      </div>
    </section>
  );
}
