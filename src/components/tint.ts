/**
 * Color helpers for everynoise genre colors.
 *
 * everynoise hexes span the full brightness range. On a white page the pale
 * ones (e.g. "#F5E8A0") vanish, so text uses `ink()` to cap luminance while
 * keeping the genre's hue — the color still identifies the genre, it just
 * stays legible.
 */

const FALLBACK: [number, number, number] = [100, 116, 139]; // slate-500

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
 * Same hue, brightened until it is readable on a DARK background.
 *
 * The white-page redesign replaced this with `ink()` for the trip UI, but the
 * dark surfaces merged from `main` (TripMap, WorldMap, StopTracks) still render
 * on near-black and still import it — so it stays exported rather than being
 * removed out from under them. Delete it only once those three are gone or
 * restyled.
 */
export function lift(hex: string, min = 0.62): string {
  const [r, g, b] = hexToRgb(hex);
  const l = luminance(hex);
  if (l >= min) return `rgb(${r}, ${g}, ${b})`;
  // t = how far to blend toward white so that lerped brightness hits `min`.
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
