/**
 * Shared class recipes.
 *
 * These are not new design tokens — every string below is ordinary Tailwind
 * utilities, chosen as the value the majority of components had already
 * converged on. The point is that the majority now has a name, so the next
 * person writing a button copies a constant instead of copying whichever
 * neighbour happened to be closest.
 *
 * Compose with a template literal when a component needs a variant:
 *   className={`${btnPrimary} shrink-0`}
 *
 * Adopting a constant should never change how a component looks except where
 * it was the odd one out. Where it does change something, that is the point.
 *
 * Class names here are always written out in full. Tailwind extracts classes by
 * scanning source text, so an interpolated name (`size-${n}`) would compile to
 * nothing — see ICON_SIZE below.
 */

/**
 * Every interactive element gets this. Before it existed there was exactly one
 * focus style in the whole app (the carousel track), so keyboard users had
 * nothing on ~24 buttons and on the search input, which also cleared the UA
 * outline without replacing it. `/20` rather than the carousel's `/10`: on a
 * 28px circular button `/10` is not perceptible.
 */
export const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/20';

/** Filled dark pill. The call to action — one per view, ideally. */
export const btnPrimary =
  `cursor-pointer rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white transition duration-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 ${focusRing}`;

/**
 * Outlined pill. Rests at slate-500/slate-200 and darkens both border and label
 * to slate-900 on hover — the app had three different hover targets for this
 * (slate-900, slate-400, slate-300); slate-900 was the majority.
 */
export const btnSecondary =
  `cursor-pointer rounded-full border border-slate-200 px-4 py-2 text-sm text-slate-500 transition duration-200 hover:border-slate-900 hover:text-slate-900 disabled:cursor-not-allowed disabled:border-slate-100 disabled:text-slate-300 ${focusRing}`;

/** Text-only affordance: "+47 more", "clear". No border, no fill. */
export const btnGhost =
  `cursor-pointer rounded-full px-2 py-1 text-xs text-slate-400 transition duration-200 hover:text-slate-900 ${focusRing}`;

/**
 * Circular icon button. Four sizes were in use with no rule; the mapping is:
 * 7 for controls inside a list row, 8 for a row's own play control, 9 for
 * standalone chrome (transport, carousel arrows).
 *
 * Spelled out per size rather than interpolated so Tailwind's scanner sees
 * each `size-*` literally.
 */
const ICON_SIZE = {
  7: 'size-7',
  8: 'size-8',
  9: 'size-9',
} as const;

export function btnIcon(size: keyof typeof ICON_SIZE = 8): string {
  return `flex ${ICON_SIZE[size]} shrink-0 cursor-pointer items-center justify-center rounded-full transition duration-200 disabled:cursor-not-allowed ${focusRing}`;
}

/** Surface for a content card. Flat — elevation is not part of this system. */
export const card = 'rounded-2xl border border-slate-100 bg-white';
