import { useEffect, useMemo, useRef, useState } from 'react';

/** Slim projection of `City` — the builder never needs the full genre arrays. */
export interface ItineraryCity {
  slug: string;
  name: string;
  country: string;
  genreCount: number;
  /**
   * The city's defining genre colour. Optional — the rail falls back to slate.
   * Used only as a dot on the route rail, so the itinerary picks up colour as
   * you build it without the control becoming a colour chart.
   */
  color?: string;
}

export interface ItineraryBuilderProps {
  cities: ItineraryCity[];
  /** Ordered city slugs. Starts empty — nothing is preloaded. */
  legs: string[];
  onChange(legs: string[]): void;
}

const MAX_RESULTS = 7;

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
 * A multi-city trip builder, in the shape of a multi-city flight search: the
 * stops you have added are rows, and the row below them is always the next
 * empty search field. Type a city, press Add, and it becomes the row above the
 * search — so the control always looks like the trip it is describing.
 */
export default function ItineraryBuilder({ cities, legs, onChange }: ItineraryBuilderProps) {
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const bySlug = useMemo(() => new Map(cities.map(c => [c.slug, c])), [cities]);
  const results = useMemo(() => rank(cities, query), [cities, query]);

  // Keep the highlighted option inside the scrollable dropdown — by scrolling
  // the dropdown, never the page. scrollIntoView walks up and scrolls EVERY
  // scrollable ancestor, so arrowing down to a result that sits past the fold
  // would yank the whole document out from under you. Rect deltas rather than
  // offsetTop so this holds regardless of which ancestor is positioned.
  useEffect(() => {
    const list = listRef.current;
    const option = list?.children[highlight];
    if (!list || !option) return;
    const listBox = list.getBoundingClientRect();
    const optionBox = option.getBoundingClientRect();
    if (optionBox.top < listBox.top) {
      list.scrollTop -= listBox.top - optionBox.top;
    } else if (optionBox.bottom > listBox.bottom) {
      list.scrollTop += optionBox.bottom - listBox.bottom;
    }
  }, [highlight]);

  // What Add (and Enter) would commit: whatever the list is pointing at.
  const pick = results[highlight] ?? results[0] ?? null;

  function add(slug: string) {
    onChange([...legs, slug]);
    setQuery('');
    setOpen(false);
    // preventScroll: adding a stop grows the card and pushes the field down;
    // a plain focus() would scroll the page to chase it.
    inputRef.current?.focus({ preventScroll: true });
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
    <div>
      <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm transition duration-200 hover:shadow-md">
        <ol>
          {legs.map((slug, i) => {
            const c = bySlug.get(slug);
            return (
              <li key={`${slug}-${i}`} className="group relative flex items-center gap-3 px-3 py-2.5">
                {/* Route rail: a dot per stop, joined to the row below. */}
                <span className="relative flex w-2 shrink-0 justify-center" aria-hidden="true">
                  <span
                    className="size-2 rounded-full bg-slate-900"
                    style={c?.color ? { background: c.color } : undefined}
                  />
                  <span className="absolute top-2 left-1/2 h-[calc(100%+0.75rem)] w-px -translate-x-1/2 bg-slate-200" />
                </span>

                <span className="w-5 shrink-0 font-mono text-xs tabular-nums text-slate-300">
                  {i + 1}
                </span>

                <span className="min-w-0 flex-1 truncate">
                  <span className="text-slate-900">{c?.name ?? slug}</span>
                  {c && <span className="ml-2 text-sm text-slate-400">{c.country}</span>}
                </span>

                <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition duration-200 group-hover:opacity-100 focus-within:opacity-100">
                  <button
                    type="button"
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    aria-label={`Move ${c?.name ?? slug} earlier`}
                    className="flex size-7 cursor-pointer items-center justify-center rounded-full text-xs text-slate-400 transition duration-200 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-0"
                  >
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    disabled={i === legs.length - 1}
                    aria-label={`Move ${c?.name ?? slug} later`}
                    className="flex size-7 cursor-pointer items-center justify-center rounded-full text-xs text-slate-400 transition duration-200 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-0"
                  >
                    <span aria-hidden="true">↓</span>
                  </button>
                </span>

                {/* Always visible: removing a stop is the other half of Add. */}
                <button
                  type="button"
                  onClick={() => removeAt(i)}
                  aria-label={`Remove ${c?.name ?? slug}`}
                  className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-200 text-slate-400 transition duration-200 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                >
                  <span aria-hidden="true">−</span>
                </button>
              </li>
            );
          })}
        </ol>

        {/* The next stop: always the last row, always empty. */}
        <div className="relative flex items-center gap-3 px-3 py-2.5">
          <span className="flex w-2 shrink-0 justify-center" aria-hidden="true">
            <span className="size-2 rounded-full border border-slate-300 bg-white" />
          </span>

          <span className="w-5 shrink-0 font-mono text-xs tabular-nums text-slate-300">
            {legs.length + 1}
          </span>

          <input
            ref={inputRef}
            type="text"
            value={query}
            role="combobox"
            aria-expanded={showList}
            aria-controls="itinerary-city-results"
            aria-autocomplete="list"
            aria-label="Add a city to your trip"
            aria-activedescendant={
              showList && results[highlight] ? `city-opt-${results[highlight].slug}` : undefined
            }
            placeholder={legs.length === 0 ? 'Where are you starting?' : 'Add another city'}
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
                if (pick) add(pick.slug);
              } else if (e.key === 'Escape') {
                setOpen(false);
              } else if (e.key === 'Backspace' && query === '' && legs.length > 0) {
                removeAt(legs.length - 1);
              }
            }}
            className="min-w-0 flex-1 bg-transparent py-1 text-slate-900 outline-none placeholder:text-slate-400"
          />

          <button
            type="button"
            disabled={!pick}
            // Keep focus in the input so onBlur does not close the list first.
            onMouseDown={e => e.preventDefault()}
            onClick={() => pick && add(pick.slug)}
            className="shrink-0 cursor-pointer rounded-full bg-slate-900 px-4 py-1.5 text-sm font-medium text-white transition duration-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
          >
            Add
          </button>

          {showList && (
            <ul
              ref={listRef}
              id="itinerary-city-results"
              role="listbox"
              aria-label="City results"
              className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-2xl border border-slate-100 bg-white p-1.5 shadow-xl shadow-slate-900/5"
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
                    className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-left transition duration-200 ${
                      i === highlight ? 'bg-slate-50' : ''
                    }`}
                  >
                    {/* Same colour the city will wear once added, so the search
                        result and the rail dot are recognisably one thing. */}
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: c.color ?? '#cbd5e1' }}
                    />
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
      </div>
    </div>
  );
}
