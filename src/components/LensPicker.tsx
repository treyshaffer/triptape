import type { SuperGenre } from '../lib/superGenres';
import { alpha, lift } from './tint';

export interface LensPickerProps {
  supers: SuperGenre[];
  selected: string[];
  onChange(selected: string[]): void;
}

/** Per-super accents so an active lens reads at a glance (index-aligned with SUPER_GENRES). */
const LENS_COLORS = ['#f472b6', '#fb923c', '#fbbf24', '#f87171', '#22d3ee', '#a3e635', '#2dd4bf', '#c084fc'];

/**
 * Taste Lens: pick the super-genres you actually listen to and every generated
 * mix bends toward them — cities with no native match get taste-TRANSLATED
 * (their closest genres stand in) rather than filtered out.
 */
export default function LensPicker({ supers, selected, onChange }: LensPickerProps) {
  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter(s => s !== id) : [...selected, id]);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[10px] font-semibold tracking-[0.2em] text-slate-500 uppercase">
        Taste lens
      </span>
      {supers.map((s, i) => {
        const active = selected.includes(s.id);
        const color = LENS_COLORS[i % LENS_COLORS.length];
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => toggle(s.id)}
            aria-pressed={active}
            className="cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition duration-200"
            style={
              active
                ? { borderColor: alpha(color, 0.7), background: alpha(color, 0.18), color: lift(color) }
                : { borderColor: 'rgb(51 65 85)', color: 'rgb(148 163 184)' }
            }
          >
            {s.label}
          </button>
        );
      })}
      {selected.length > 0 && (
        <button
          type="button"
          onClick={() => onChange([])}
          className="cursor-pointer rounded-full px-2 py-1 text-[11px] text-slate-500 transition duration-200 hover:text-slate-300"
        >
          ✕ clear
        </button>
      )}
    </div>
  );
}
