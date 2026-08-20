/**
 * Taste Lens state helpers. Separate from LensPicker.tsx so that file only
 * exports a component (mixing the two breaks fast refresh) and so this logic
 * is testable without a DOM.
 */

/** Add the lens if absent, remove it if present. Never mutates. */
export function toggleLens(selected: string[], id: string): string[] {
  return selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id];
}

/**
 * A colour per super-genre, for the filter rail.
 *
 * Hand-assigned rather than derived from the genres each one contains: an
 * average of everynoise hexes lands on the same olive for most families, which
 * is exactly the muddiness this is meant to fix. These are drawn from the same
 * curated set the city colours use, so the whole app stays one palette.
 *
 * Keyed by the engine's SUPER_GENRES ids. An unknown id falls back to slate, so
 * adding a family upstream degrades to neutral rather than breaking.
 */
const LENS_COLORS: Record<string, string> = {
  rnb: '#7E22CE', // violet
  hiphop: '#B45309', // bronze
  jazz: '#1D4ED8', // blue
  rock: '#BE123C', // rose
  electronic: '#0E7490', // cyan
  folk: '#4D7C0F', // moss
  world: '#C2410C', // burnt orange
  pop: '#A21CAF', // fuchsia
};

export function lensColor(id: string): string {
  return LENS_COLORS[id] ?? '#475569'; // slate-600
}
