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
