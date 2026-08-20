/**
 * Taste Lens state helpers. Separate from LensPicker.tsx so that file only
 * exports a component (mixing the two breaks fast refresh) and so this logic
 * is testable without a DOM.
 */

/** Add the lens if absent, remove it if present. Never mutates. */
export function toggleLens(selected: string[], id: string): string[] {
  return selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id];
}
