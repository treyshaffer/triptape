/**
 * Color helpers for everynoise genre colors.
 *
 * everynoise hexes span the full brightness range (some are near-black, e.g.
 * "#1B0F5C"). On a slate-950 page those read as invisible, so text uses `lift()`
 * to guarantee a minimum luminance while keeping the genre's hue — the color
 * still identifies the genre, it just stays legible.
 */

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
  // t = how far to blend toward white so that lerped brightness hits `min`.
  const t = Math.min(1, (min - l) / (1 - l));
  const mix = (c: number) => Math.round(c + (255 - c) * t);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

/** Per-leg identity colors for city badges/borders across all trip views. */
export const LEG_COLORS = ['#34d399', '#38bdf8', '#a78bfa', '#fbbf24', '#fb7185', '#2dd4bf'];
export const legColor = (i: number) =>
  LEG_COLORS[((i % LEG_COLORS.length) + LEG_COLORS.length) % LEG_COLORS.length];
