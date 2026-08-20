/**
 * Taste Lens state helpers. Separate from LensPicker.tsx so that file only
 * exports a component (mixing the two breaks fast refresh) and so this logic
 * is testable without a DOM.
 */

/** Add the lens if absent, remove it if present. Never mutates. */
export function toggleLens(selected: string[], id: string): string[] {
  return selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id];
}

import { oklchHue, paletteForHue } from './tint';

/**
 * Fallback colour per super-genre, used before the data loads and for any
 * family whose genres have no dominant hue. See lensColors() below, which
 * derives the real thing from the genres each family contains.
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

/**
 * A colour per super-genre, derived from the genres it actually contains.
 *
 * Averages the HUE, not the colour. Averaging everynoise hexes channel-wise
 * lands on the same grey-olive for nearly every family — which is why these
 * were hand-assigned at first, and why the rail did not match the tags. Hue is
 * an angle, so it averages as a circular mean (sum the unit vectors) and keeps
 * the family's actual character: hip-hop's genres really are warm, electronic's
 * really are cool, and now the rail says so.
 *
 * The mean hue then snaps to the shared palette, so the result still looks like
 * the rest of the app and still clears contrast — it corresponds to the tags
 * without inheriting their mud.
 */
export function lensColors(
  genres: Record<string, { color: string }>,
  supers: Record<string, string>,
): Record<string, string> {
  const sum: Record<string, { x: number; y: number }> = {};

  for (const [slug, superId] of Object.entries(supers)) {
    const hex = genres[slug]?.color;
    if (!hex) continue;
    const { h } = oklchHue(hex);
    sum[superId] ??= { x: 0, y: 0 };
    sum[superId].x += Math.cos(h);
    sum[superId].y += Math.sin(h);
  }

  const out: Record<string, string> = {};
  for (const [id, v] of Object.entries(sum)) {
    // A family with no dominant hue (vectors cancelling out) gets the
    // hand-assigned fallback rather than a meaningless angle.
    out[id] = Math.hypot(v.x, v.y) < 1e-6 ? lensColor(id) : paletteForHue(Math.atan2(v.y, v.x));
  }
  return out;
}
