import type { JourneyItem } from '../lib/types';
import { alpha, Badge, Button, legColor, lift, PlayButton, Section } from '../ui';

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
        <PlayButton
          playing={playing}
          color={color}
          size="md"
          disabled={!url}
          label={`${playing ? 'Stop' : 'Play'} ${name}`}
          onClick={() => onPlay(playing ? null : url)}
        />
        <div className="min-w-0 flex-1">
          <span className="truncate text-sm font-medium" style={{ color: lift(color) }}>{name}</span>
          {sub && <p className="truncate text-xs text-slate-500">{sub}</p>}
        </div>
        {translated && (
          <Badge size="xs" title="no native match for your lens — the city's closest genre stands in">
            ≈ closest match here
          </Badge>
        )}
        <Badge size="xs" tone="faint" uppercase>
          {tag}
        </Badge>
      </li>
    );
  };

  return (
    <Section
      title="Journey"
      kicker={`seed ${seed}`}
      subtitle="The mix with its seams made audible — transit stops walk the genre map between cities."
      actions={
        <>
          <Button onClick={onRemix}>Remix</Button>
          <Button variant="primary" onClick={onPlayAll}>
            <span aria-hidden="true">▶</span> Play journey
          </Button>
        </>
      }
    >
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
    </Section>
  );
}
