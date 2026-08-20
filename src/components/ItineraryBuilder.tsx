import { useEffect, useMemo, useRef, useState } from 'react';

/** Slim projection of `City` — the builder never needs the full genre arrays. */
export interface ItineraryCity {
  slug: string;
  name: string;
  country: string;
  genreCount: number;
}

export interface ItineraryBuilderProps {
  cities: ItineraryCity[];
  /** Ordered city slugs. Starts empty — nothing is preloaded. */
  legs: string[];
  onChange(legs: string[]): void;
}

const MAX_RESULTS = 7;
const SUGGESTED = ['paris', 'amsterdam', 'berlin'];

/**
 * PROP-CONTRACT NOTE (integrator): filtering lives here rather than in the
 * parent, so the ranking is duplicated from `lib/data.ts#searchCities`
 * (name-prefix > word-prefix > substring > country-prefix, ties broken by
 * genre richness). If you would rather have one implementation, change the prop
 * to accept `search(query): ItineraryCity[]` and delete `rank()` below.
 */
function rank(cities: ItineraryCity[], query: string): ItineraryCity[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const scored: Array<[number, ItineraryCity]> = [];
  for (const c of cities) {
    const name = c.name.toLowerCase();
    const country = c.country.toLowerCase();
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

/**
 * The whole landing experience: one box, type a city, hit enter.
 *
 * Chosen cities read back as the trip itself — Paris → Amsterdam → Berlin —
 * rather than as a list of form rows.
 */
export default function ItineraryBuilder({ cities, legs, onChange }: ItineraryBuilderProps) {
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const bySlug = useMemo(() => new Map(cities.map(c => [c.slug, c])), [cities]);
  const results = useMemo(() => rank(cities, query), [cities, query]);

  // The suggested trip only makes sense if all three cities exist in the data.
  const suggestion = useMemo(() => {
    const found = SUGGESTED.map(s => bySlug.get(s));
    return found.every(Boolean) ? (found as ItineraryCity[]) : null;
  }, [bySlug]);

  // Keep the highlighted option inside the scrollable dropdown.
  useEffect(() => {
    listRef.current?.children[highlight]?.scrollIntoView({ block: 'nearest' });
  }, [highlight]);

  function add(slug: string) {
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
    <div className="relative">
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={query}
          role="combobox"
          aria-expanded={showList}
          aria-controls="itinerary-city-results"
          aria-autocomplete="list"
          aria-label="Search for a city"
          aria-activedescendant={
            showList && results[highlight] ? `city-opt-${results[highlight].slug}` : undefined
          }
          placeholder="Add a city"
          onChange={e => {
            setQuery(e.target.value);
            // Reset here rather than in an effect on `query`: a new query means a
            // new result list, and the first row should be the Enter target.
            setHighlight(0);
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
          className="w-full rounded-full border border-slate-200 bg-white py-4 pr-5 pl-14 text-lg text-slate-900 shadow-sm outline-none transition duration-200 placeholder:text-slate-400 hover:shadow-md focus:border-slate-300 focus:shadow-md"
        />
        <span
          className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-xl text-slate-300"
          aria-hidden="true"
        >
          ⌕
        </span>

        {showList && (
          <ul
            ref={listRef}
            id="itinerary-city-results"
            role="listbox"
            aria-label="City results"
            className="absolute inset-x-0 top-full z-30 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-slate-100 bg-white p-1.5 shadow-xl shadow-slate-900/5"
          >
            {results.length === 0 && (
              <li className="px-4 py-3 text-sm text-slate-400">
                Nothing matches “{query.trim()}”.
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
                  className={`flex w-full cursor-pointer items-baseline gap-2 rounded-xl px-4 py-2.5 text-left transition duration-200 ${
                    i === highlight ? 'bg-slate-50' : ''
                  }`}
                >
                  <span className="truncate text-slate-900">{c.name}</span>
                  <span className="shrink-0 text-sm text-slate-400">{c.country}</span>
                  {legs.includes(c.slug) && (
                    <span className="ml-auto shrink-0 text-xs text-slate-300">added</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {legs.length === 0
        ? suggestion && (
            <p className="mt-5 text-center text-sm text-slate-400">
              or{' '}
              <button
                type="button"
                onClick={() => onChange(SUGGESTED)}
                className="cursor-pointer text-slate-500 underline decoration-slate-200 underline-offset-4 transition duration-200 hover:text-slate-900 hover:decoration-slate-400"
              >
                {suggestion.map(c => c.name).join(' → ')}
              </button>
            </p>
          )
        : (
          <ol className="mt-6 flex flex-wrap items-center justify-center gap-x-1 gap-y-2">
            {legs.map((slug, i) => {
              const c = bySlug.get(slug);
              return (
                <li key={`${slug}-${i}`} className="flex items-center gap-1">
                  {i > 0 && (
                    <span className="px-1 text-slate-300" aria-hidden="true">
                      →
                    </span>
                  )}
                  <span className="group flex items-center gap-1 rounded-full bg-slate-100 py-1.5 pr-1.5 pl-3.5 transition duration-200 hover:bg-slate-200/70">
                    <span className="max-w-44 truncate text-sm text-slate-900">
                      {c?.name ?? slug}
                    </span>

                    <span className="flex items-center opacity-0 transition duration-200 group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => move(i, -1)}
                        disabled={i === 0}
                        aria-label={`Move ${c?.name ?? slug} earlier`}
                        className="flex size-5 cursor-pointer items-center justify-center rounded-full text-[10px] text-slate-500 transition duration-200 hover:bg-white hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:bg-transparent"
                      >
                        <span aria-hidden="true">←</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => move(i, 1)}
                        disabled={i === legs.length - 1}
                        aria-label={`Move ${c?.name ?? slug} later`}
                        className="flex size-5 cursor-pointer items-center justify-center rounded-full text-[10px] text-slate-500 transition duration-200 hover:bg-white hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:bg-transparent"
                      >
                        <span aria-hidden="true">→</span>
                      </button>
                    </span>

                    <button
                      type="button"
                      onClick={() => removeAt(i)}
                      aria-label={`Remove ${c?.name ?? slug}`}
                      className="flex size-5 cursor-pointer items-center justify-center rounded-full text-xs text-slate-400 transition duration-200 hover:bg-white hover:text-slate-900"
                    >
                      <span aria-hidden="true">✕</span>
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
    </div>
  );
}
