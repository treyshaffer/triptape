export interface Lens {
  id: string;
  label: string;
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
}

/**
 * Pure toggle logic, exported so the owner of the state can apply it without
 * reimplementing it (and so it can be tested without a DOM).
 */
export function toggleLens(selected: string[], id: string): string[] {
  return selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id];
}

/**
 * Taste Lens: narrow the mix to a few families of sound.
 *
 * Multi-select, and an empty selection deliberately means "no lens" rather than
 * "nothing" — the control starts inert, so a trip you have not filtered looks
 * exactly like a trip with every lens on.
 */
export default function LensPicker({ lenses, selected, onToggle, onClear }: LensPickerProps) {
  const active = selected.length > 0;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-xs text-slate-400">Taste lens</span>

      {lenses.map(lens => {
        const on = selected.includes(lens.id);
        return (
          <button
            key={lens.id}
            type="button"
            onClick={() => onToggle(lens.id)}
            aria-pressed={on}
            className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs transition duration-200 ${
              on
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 text-slate-500 hover:border-slate-400 hover:text-slate-900'
            }`}
          >
            {lens.label}
          </button>
        );
      })}

      {active && onClear && (
        <button
          type="button"
          onClick={onClear}
          className="cursor-pointer px-1.5 py-1 text-xs text-slate-400 transition duration-200 hover:text-slate-900"
        >
          clear
        </button>
      )}
    </div>
  );
}
