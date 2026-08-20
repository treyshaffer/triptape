import { useEffect, useMemo, useRef, useState } from 'react';
import { foldAccents } from '../lib/data';

/** Slim projection of `City` — the builder never needs the full genre arrays. */
export interface ItineraryCity {
  slug: string;
  name: string;
  country: string;
  genreCount: number;
}

export interface ItineraryBuilderProps {
  cities: ItineraryCity[];
  /** Ordered city slugs. */
  legs: string[];
  onChange(legs: string[]): void;
}

const MAX_RESULTS = 8;
const SUGGESTED = ['paris', 'amsterdam', 'berlin'];

/**
 * PROP-CONTRACT NOTE (integrator): filtering lives here rather than in the
 * parent, so the ranking is duplicated from `lib/data.ts#searchCities`
 * (name-prefix > word-prefix > substring > country-prefix, ties broken by
 * genre richness). If you would rather have one implementation, change the prop
 * to accept `search(query): ItineraryCity[]` and delete `rank()` below —
 * happy either way, just did not want to widen types.ts unilaterally.
 */
function rank(cities: ItineraryCity[], query: string): ItineraryCity[] {
  const q = foldAccents(query.trim());
  if (!q) return [];
  const scored: Array<[number, ItineraryCity]> = [];
  for (const c of cities) {
    const name = foldAccents(c.name);
    const country = foldAccents(c.country);
    let tier: number | null = null;
    if (name.startsWith(q)) tier = 0;
    else if (name.split(/\s+/).some(w => w.startsWith(q))) tier = 1;
    else if (name.includes(q)) tier = 2;
    else if (country.startsWith(q)) tier = 3;
    else if (country.includes(q)) tier = 4;
    if (tier !== null) scored.push([tier * 1000 - c.genreCount, c]);
  }
  return scored
    .sort((a, b) => a[0] - b[0])
    .slice(0, MAX_RESULTS)
    .map(([, c]) => c);
}

export default function ItineraryBuilder({ cities, legs, onChange }: ItineraryBuilderProps) {
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const bySlug = useMemo(() => new Map(cities.map(c => [c.slug, c])), [cities]);
  // Cities already on the itinerary aren't offered again — legs are unique by construction.
  const results = useMemo(
    () => rank(cities, query).filter(c => !legs.includes(c.slug)),
    [cities, query, legs],
  );

  // The suggested trip only makes sense if all three cities exist in the data.
  const suggestion = useMemo(() => {
    const found = SUGGESTED.map(s => bySlug.get(s));
    return found.every(Boolean) ? (found as ItineraryCity[]) : null;
  }, [bySlug]);

  useEffect(() => setHighlight(0), [query]);

  // Keep the highlighted option inside the scrollable dropdown.
  useEffect(() => {
    listRef.current?.children[highlight]?.scrollIntoView({ block: 'nearest' });
  }, [highlight]);

  function add(slug: string) {
    if (legs.includes(slug)) return; // revisits make an empty chapter (dedup gives the first visit every genre)
    onChange([...legs, slug]);
    setQuery('');
    setOpen(false);
    inputRef.current?.focus();
  }

  function removeAt(i: number) {
    onChange(legs.filter((_, j) => j !== i));
  }

  function move(i: number, delta: number) {
    const j = i + delta;
    if (j < 0 || j >= legs.length) return;
    const next = [...legs];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }

  const showList = open && query.trim().length > 0;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-lg font-semibold tracking-tight text-slate-100">Your itinerary</h2>
        {legs.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="cursor-pointer text-xs font-medium text-slate-500 transition duration-200 hover:text-slate-300"
          >
            Clear all
          </button>
        )}
      </div>
      <p className="mt-0.5 text-sm text-slate-400">
        Add the cities you are travelling through, in order.
      </p>

      <div className="relative mt-4">
        <span
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate-500"
          aria-hidden="true"
        >
          ⌕
        </span>
        <input
          ref={inputRef}
          type="text"
          value={query}
          role="combobox"
          aria-expanded={showList}
          aria-controls="itinerary-city-results"
          aria-autocomplete="list"
          aria-activedescendant={
            showList && results[highlight] ? `city-opt-${results[highlight].slug}` : undefined
          }
          placeholder="Search a city — Paris, Tokyo, São Paulo…"
          onChange={e => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
              setHighlight(h => (results.length ? (h + 1) % results.length : 0));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setOpen(true);
              setHighlight(h => (results.length ? (h - 1 + results.length) % results.length : 0));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const pick = results[highlight];
              if (pick) add(pick.slug);
            } else if (e.key === 'Escape') {
              setOpen(false);
            } else if (e.key === 'Backspace' && query === '' && legs.length > 0) {
              removeAt(legs.length - 1);
            }
          }}
          className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pr-4 pl-10 text-sm text-slate-100 outline-none transition duration-200 placeholder:text-slate-600 focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20"
        />

        {showList && (
          <ul
            ref={listRef}
            id="itinerary-city-results"
            role="listbox"
            aria-label="City results"
            className="absolute inset-x-0 top-full z-30 mt-2 max-h-72 overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-1 shadow-2xl shadow-black/60"
          >
            {results.length === 0 && (
              <li className="px-3 py-3 text-sm text-slate-500">
                No city matches “{query.trim()}”.
              </li>
            )}
            {results.map((c, i) => (
              <li key={c.slug}>
                <button
                  type="button"
                  id={`city-opt-${c.slug}`}
                  role="option"
                  aria-selected={i === highlight}
                  // Keep focus in the input so onBlur does not close the list first.
                  onMouseDown={e => e.preventDefault()}
                  onMouseEnter={() => setHighlight(i)}
                  onClick={() => add(c.slug)}
                  className={`flex w-full cursor-pointer items-baseline gap-2 rounded-lg px-3 py-2 text-left transition duration-200 ${
                    i === highlight ? 'bg-slate-800' : 'hover:bg-slate-800/60'
                  }`}
                >
                  <span className="truncate text-sm font-medium text-slate-100">{c.name}</span>
                  <span className="shrink-0 text-sm text-slate-500">— {c.country}</span>
                  <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums text-slate-500">
                    {c.genreCount} {c.genreCount === 1 ? 'genre' : 'genres'}
                  </span>
                  {legs.includes(c.slug) && (
                    <span className="shrink-0 rounded-full border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-500">
                      added
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {legs.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-800 px-4 py-6 text-center">
          <p className="text-sm text-slate-500">No stops yet.</p>
          {suggestion && (
            <button
              type="button"
              onClick={() => onChange(SUGGESTED)}
              className="mt-3 cursor-pointer rounded-full border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-300 transition duration-200 hover:border-emerald-400 hover:bg-emerald-500/20"
            >
              Try: {suggestion.map(c => c.name).join(' → ')}
            </button>
          )}
        </div>
      ) : (
        <ol className="mt-4 flex flex-wrap items-center gap-2">
          {legs.map((slug, i) => {
            const c = bySlug.get(slug);
            return (
              <li
                key={`${slug}-${i}`}
                className="flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950 py-1 pr-1 pl-3 transition duration-200 hover:border-slate-600"
              >
                <span className="font-mono text-[10px] text-slate-600">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="max-w-40 truncate text-sm font-medium text-slate-100">
                  {c?.name ?? slug}
                </span>
                {c && <span className="text-xs text-slate-500">{c.country}</span>}

                <span className="ml-1 flex items-center">
                  <button
                    type="button"
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    aria-label={`Move ${c?.name ?? slug} earlier`}
                    className="flex size-6 cursor-pointer items-center justify-center rounded-full text-[10px] text-slate-500 transition duration-200 hover:bg-slate-800 hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:bg-transparent"
                  >
                    <span aria-hidden="true">◀</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    disabled={i === legs.length - 1}
                    aria-label={`Move ${c?.name ?? slug} later`}
                    className="flex size-6 cursor-pointer items-center justify-center rounded-full text-[10px] text-slate-500 transition duration-200 hover:bg-slate-800 hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:bg-transparent"
                  >
                    <span aria-hidden="true">▶</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeAt(i)}
                    aria-label={`Remove ${c?.name ?? slug}`}
                    className="flex size-6 cursor-pointer items-center justify-center rounded-full text-xs text-slate-500 transition duration-200 hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <span aria-hidden="true">✕</span>
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
