import { btnGhost, focusRing } from './styles';

export interface Lens {
  id: string;
  label: string;
  /** The family's colour. Falls back to neutral when absent. */
  color?: string;
}

export interface LensPickerProps {
  /**
   * The lenses to offer, in display order — normally SUPER_GENRES from the
   * engine. Passed in rather than imported so this stays a pure control with
   * no data access, like the other components here.
   */
  lenses: Lens[];
  /** Currently active lens ids. Empty means no lens: everything is in scope. */
  selected: string[];
  onToggle(id: string): void;
  /** Optional shortcut back to "no lens". Hidden when nothing is selected. */
  onClear?(): void;
  /**
   * `rail` stands the list up as a filter column beside the content — vertical
   * on desktop, still wrapping to chips on narrow screens where a nine-item
   * column would push the content off the page.
   */
  layout?: 'row' | 'rail';
}

/**
 * Filter by genre: narrow the mix to a few families of sound.
 *
 * The control is called "Filter by genre" in the UI and "lens" in the code —
 * the engine option is `lens`, and renaming that would ripple through
 * buildTripMix and its tests for no user-visible gain.
 *
 * Multi-select, and an empty selection deliberately means "no lens" rather than
 * "nothing" — the control starts inert, so a trip you have not filtered looks
 * exactly like a trip with every lens on.
 */
export default function LensPicker({
  lenses,
  selected,
  onToggle,
  onClear,
  layout = 'row',
}: LensPickerProps) {
  const rail = layout === 'rail';
  const active = selected.length > 0;

  return (
    <div className={rail ? '' : 'flex flex-wrap items-center gap-1.5'}>
      <div
        className={
          rail
            ? 'mb-3 flex items-baseline justify-between'
            : 'contents'
        }
      >
        <span
          className={
            rail
              ? 'text-[10px] font-medium tracking-[0.14em] whitespace-nowrap text-slate-400 uppercase'
              : 'mr-1 text-xs text-slate-400'
          }
        >
          Filter by genre
        </span>
        {/*
         * Always laid out, only sometimes visible. Mounting "clear" on demand
         * made the header outgrow the 10rem rail and wrap, which shunted every
         * row below it down a line the moment you picked a filter. Reserving
         * the space costs nothing and the rail stays perfectly still.
         */}
        {rail && onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-hidden={!active}
            tabIndex={active ? 0 : -1}
            className={`${btnGhost} whitespace-nowrap transition-opacity duration-200 ${
              active ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
          >
            clear
          </button>
        )}
      </div>

      <div className={rail ? 'flex flex-wrap gap-1.5 md:flex-col md:flex-nowrap md:gap-0.5' : 'contents'}>
        {lenses.map(lens => {
          const on = selected.includes(lens.id);

          if (!rail) {
            return (
              <button
                key={lens.id}
                type="button"
                onClick={() => onToggle(lens.id)}
                aria-pressed={on}
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs transition duration-200 ${focusRing} ${
                  on ? 'text-white' : 'border-slate-200 text-slate-500 hover:border-slate-400 hover:text-slate-900'
                }`}
                style={
                  on
                    ? { background: lens.color ?? '#0f172a', borderColor: lens.color ?? '#0f172a' }
                    : undefined
                }
              >
                {lens.label}
              </button>
            );
          }

          return (
            <button
              key={lens.id}
              type="button"
              onClick={() => onToggle(lens.id)}
              aria-pressed={on}
              // Filled pills would make an eight-item column shout louder than
              // the playlist beside it, so the rail marks state with a dot and
              // weight instead.
              className={`flex cursor-pointer items-center gap-2 rounded-full border px-2.5 py-1 text-xs transition duration-200 md:w-full md:rounded-lg md:border-0 md:px-2 md:py-1.5 md:text-left md:text-sm ${focusRing} ${
                on
                  ? 'border-slate-900 bg-slate-900 text-white md:border-0 md:bg-slate-100 md:font-medium'
                  : 'border-slate-200 text-slate-500 hover:border-slate-400 hover:text-slate-900 md:hover:bg-slate-50'
              }`}
              style={on ? { color: lens.color } : undefined}
            >
              {/* The family's colour, so the rail is scannable by hue and
                  matches the colour language used everywhere else. Off state
                  keeps the hue but drops to a ring, so eight saturated dots do
                  not compete with the playlist. */}
              <span
                aria-hidden="true"
                className="hidden size-2 shrink-0 rounded-full transition duration-200 md:block"
                style={{
                  background: on ? (lens.color ?? '#475569') : 'transparent',
                  boxShadow: on ? undefined : `inset 0 0 0 1.5px ${lens.color ?? '#cbd5e1'}`,
                  opacity: on ? 1 : 0.55,
                }}
              />
              <span className="truncate">{lens.label}</span>
            </button>
          );
        })}
      </div>

      {!rail && active && onClear && (
        <button
          type="button"
          onClick={onClear}
          className={btnGhost}
        >
          clear
        </button>
      )}
    </div>
  );
}
