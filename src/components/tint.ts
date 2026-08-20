/**
 * Color helpers for everynoise genre colors.
 *
 * everynoise hexes span the full brightness range, so a raw hex is unreadable
 * on one background or the other. Both directions are kept because the app
 * mixes surfaces: `ink()` darkens for the white UI, `lift()` brightens for the
 * dark canvases (WorldMap, TripMap). Either way the hue survives, so the color
 * still identifies the genre.
 */

const FALLBACK: [number, number, number] = [148, 163, 184]; // slate-400
// Neutral enough for both surfaces: ink() darkens it for the white UI,
// lift() leaves it alone on the dark canvases.

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex?.trim() ?? '');
  if (!m) return FALLBACK;
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

/** Perceived brightness, 0..1. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** `rgba()` string for the genre color at a given alpha — for tints and washes. */
export function alpha(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/**
 * Same hue, darkened until it is readable on a white background.
 * Blends toward black just enough to come under `max` perceived brightness.
 */
export function ink(hex: string, max = 0.5): string {
  const [r, g, b] = hexToRgb(hex);
  const l = luminance(hex);
  if (l <= max) return `rgb(${r}, ${g}, ${b})`;
  // t = how far to blend toward black so that the result lands at `max`.
  const t = l === 0 ? 0 : Math.min(1, 1 - max / l);
  const mix = (c: number) => Math.round(c * (1 - t));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

/**
 * Same hue, brightened until it is readable on a dark background.
 * Blends toward white just enough to clear `min` perceived brightness.
 * Used by the canvas maps, which stay dark so the dots can glow.
 */
export function lift(hex: string, min = 0.62): string {
  const [r, g, b] = hexToRgb(hex);
  const l = luminance(hex);
  if (l >= min) return `rgb(${r}, ${g}, ${b})`;
  const t = Math.min(1, (min - l) / (1 - l));
  const mix = (c: number) => Math.round(c + (255 - c) * t);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

/**
 * A city's palette as one horizontal gradient — its top genres' everynoise
 * colors, in rank order. Used as a hairline accent so a city reads as coloured
 * before you have read a single genre name.
 *
 * Hard stops rather than smooth blending: the genres are distinct things, and
 * blending them muddies into brown surprisingly fast.
 */
export function spectrum(hexes: string[], softness = 0.35): string {
  const colors = hexes.slice(0, 6);
  if (colors.length === 0) return 'transparent';
  if (colors.length === 1) return ink(colors[0], 0.62);

  const step = 100 / colors.length;
  const blend = (step * softness) / 2;
  const stops = colors.flatMap((hex, i) => {
    const c = ink(hex, 0.62);
    const from = i * step;
    const to = (i + 1) * step;
    return [`${c} ${(from + blend).toFixed(2)}%`, `${c} ${(to - blend).toFixed(2)}%`];
  });
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

/* ── City colour ─────────────────────────────────────────────────────────
 * One colour per city, used everywhere that city appears: the itinerary rail,
 * the search results, the card wash, the map pin, the drawer edge.
 *
 * It is an IDENTITY colour, not a genre colour, and that distinction is load
 * bearing. Two attempts came before this one:
 *
 *  1. Use the top genre's everynoise hex directly. Unusable — half the dataset
 *     is muddy olive and contrast against white swings wildly.
 *  2. Keep the genre's hue, pin lightness and chroma in OKLCH. Contrast came
 *     out even, but a contrast-safe yellow on white does not exist, so Paris
 *     landed on rgb(122, 106, 0). Worse, genre hues CLUSTER: Paris, London and
 *     Lagos all reduce to the same olive, so a trip through them drew three
 *     identical dots and the map could not tell its own stops apart.
 *
 * So the colour is drawn from a curated palette by hashing the slug. Every
 * member was picked to look good beside the others and clears 4.5:1 on white,
 * and the spread means stops in one trip rarely collide. Genre colour still
 * carries meaning where it IS the subject — tags, the palette strip, the
 * playhead, the transport tint. City colour just says "this city".
 */

/** Hand-picked, harmonious, all past 4.5:1 on white. */
const CITY_PALETTE = [
  '#B45309', '#C2410C', '#9A3412', '#BE123C',
  '#9F1239', '#A21CAF', '#7E22CE', '#6D28D9',
  '#4338CA', '#1D4ED8', '#0369A1', '#0E7490',
  '#0F766E', '#047857', '#15803D', '#4D7C0F',
];

/**
 * The city's colour, keyed by slug. Stable across reloads and surfaces, so the
 * same city is the same colour in the itinerary, the list, the map and the
 * drawer. Returns a hex, so it composes with `alpha()` for washes.
 */
export function cityColor(slug: string | undefined): string {
  if (!slug) return '#475569'; // slate-600
  // FNV-1a: cheap, well-spread, and stable — the colour must not drift between
  // sessions or a shared trip would come back wearing different colours.
  let hash = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    hash ^= slug.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return CITY_PALETTE[hash % CITY_PALETTE.length];
}
