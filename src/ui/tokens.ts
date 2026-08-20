/**
 * Design tokens: the single source for cross-component visual conventions.
 * Color math lives here; `components/tint.ts` re-exports for back-compat.
 */

/** Per-leg identity colors for city badges/blocks. Cycles past 6 legs. */
export const LEG_COLORS = ['#34d399', '#38bdf8', '#a78bfa', '#fbbf24', '#fb7185', '#2dd4bf'];

export const legColor = (i: number): string =>
  LEG_COLORS[((i % LEG_COLORS.length) + LEG_COLORS.length) % LEG_COLORS.length];

const FALLBACK: [number, number, number] = [148, 163, 184]; // slate-400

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

/** `rgba()` string for the genre color at a given alpha — for tints and glows. */
export function alpha(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/**
 * Same hue, brightened until it is readable on a near-black background.
 * Blends toward white just enough to clear `min` perceived brightness.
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

/* ── Vivid ───────────────────────────────────────────────────────────────
 * everynoise hexes are frequently desaturated, and a wash built from them
 * straight looks like dust rather than colour. `vivid()` keeps the hue and
 * pushes chroma up while holding lightness high, so the result reads as light
 * with a colour in it — which is what a wash behind text needs to be.
 */

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Hue angle of a colour in OKLCH, in radians. */
export function oklchHue(hex: string): { h: number } {
  const [r8, g8, b8] = hexToRgb(hex);
  const r = srgbToLinear(r8 / 255);
  const g = srgbToLinear(g8 / 255);
  const b = srgbToLinear(b8 / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s2 = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s2;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s2;
  return { h: Math.atan2(bb, a) };
}

function linearToSrgb(c: number): number {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

/** Same hue, forced saturated and light. Returns `r, g, b` for rgba() splicing. */
function vividChannels(hex: string, L = 0.72, C = 0.15): [number, number, number] {
  const { h } = oklchHue(hex);
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l3 = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m3 = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s3 = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    linearToSrgb(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3),
    linearToSrgb(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3),
    linearToSrgb(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3),
  ];
}

/**
 * A city's palette as ambient light: overlapping soft blobs of its top genres,
 * positioned so they read as one atmosphere without merging into one colour.
 *
 * Deliberately NOT a single blended gradient across the whole palette. That was
 * the first attempt, and averaging six unrelated hues lands on grey-brown —
 * over a playlist it looked like a rendering fault rather than colour. Keeping
 * the top few hues in their own regions preserves the blending where they
 * overlap while leaving each one recognisable.
 *
 * Every stop reaches transparent well inside the box, so this needs no mask and
 * no blur: it cannot spill onto whatever is rendered next to it.
 */
export function cityWash(hexes: string[]): string {
  const top = hexes.slice(0, 3);
  if (top.length === 0) return 'transparent';

  // Arranged around the centre, because the city name sits centred above them.
  const blobs = [
    { at: '28% 16%', size: '48% 52%', a: 0.5 },
    { at: '72% 20%', size: '46% 50%', a: 0.42 },
    { at: '50% 46%', size: '54% 50%', a: 0.3 },
  ];

  return blobs
    .map((b, i) => {
      const [r, g, bl] = vividChannels(top[i % top.length]);
      return `radial-gradient(${b.size} at ${b.at}, rgba(${r}, ${g}, ${bl}, ${b.a}) 0%, transparent 70%)`;
    })
    .join(', ');
}

/**
 * The palette colour whose hue is closest to `h` (radians).
 *
 * Lets a colour be *derived* from real genre colours while still coming out of
 * the curated set — the hue carries the meaning, the palette guarantees it is
 * legible and sits well beside the others.
 */
export function paletteForHue(h: number): string {
  let best = CITY_PALETTE[0];
  let bestD = Infinity;
  for (const hex of CITY_PALETTE) {
    const ph = oklchHue(hex).h;
    const d = Math.abs(Math.atan2(Math.sin(h - ph), Math.cos(h - ph)));
    if (d < bestD) {
      bestD = d;
      best = hex;
    }
  }
  return best;
}

/**
 * The palette in hue order. Lets a caller walk the colour wheel rather than
 * the declaration order, which is what makes an evenly-spread assignment
 * possible.
 */
export const PALETTE_BY_HUE: string[] = [...CITY_PALETTE].sort(
  (a, b) => oklchHue(a).h - oklchHue(b).h,
);
