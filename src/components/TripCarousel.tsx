import { Children, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ink } from './tint';

export interface TripCarouselProps {
  /** One node per leg — index-aligned with `legLabels`. */
  children: ReactNode[];
  legLabels: { city: string; country: string; color?: string }[];
}

/**
 * Horizontal, snap-scrolling trip: one full-width leg per screen.
 * Scroll position and the arrows/dots stay in sync, so swipe, click, and
 * arrow keys all agree on which leg you are looking at.
 */
export default function TripCarousel({ children, legLabels }: TripCarouselProps) {
  const items = Children.toArray(children);
  const trackRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const [activeRaw, setActive] = useState(0);
  // Derived, not an effect: removing the last leg can leave the stored index
  // past the end of the list, and clamping during render avoids a second pass.
  const active = Math.max(0, Math.min(items.length - 1, activeRaw));

  const syncActive = useCallback(() => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const i = Math.round(track.scrollLeft / track.clientWidth);
    setActive(Math.max(0, Math.min(items.length - 1, i)));
  }, [items.length]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    track.addEventListener('scroll', syncActive, { passive: true });
    return () => track.removeEventListener('scroll', syncActive);
  }, [syncActive]);

  const goTo = useCallback((i: number) => {
    const track = trackRef.current;
    const target = sectionRefs.current[i];
    const first = sectionRefs.current[0];
    if (!track || !target || !first) return;
    // Scrolling the track itself rather than target.scrollIntoView(): scrollIntoView
    // also walks up and scrolls the *page*, which yanks the layout around, and
    // Chrome drops it entirely on a snap-mandatory nested scroller. Sections
    // share an offsetParent, so the delta is exact even if widths ever diverge.
    const left = target.offsetLeft - first.offsetLeft;
    const from = track.scrollLeft;

    // Move the indicator now instead of waiting for the scroll to settle, so
    // the dots respond on click. `syncActive` reconciles for wheel/swipe.
    setActive(i);
    track.scrollTo({ left, behavior: 'smooth' });

    // Some environments silently no-op smooth scrolling. Chrome moves within a
    // frame when it honours it, so if nothing has budged after 120ms, jump —
    // never leave the arrows dead. `scrollLeft === from` also means the user
    // has not scrolled away themselves in the meantime.
    window.setTimeout(() => {
      if (track.scrollLeft === from && from !== left) track.scrollLeft = left;
    }, 120);
  }, []);

  if (items.length === 0) return null;

  const arrow =
    'flex size-9 cursor-pointer items-center justify-center rounded-full border border-slate-200 text-slate-500 transition duration-200 hover:border-slate-900 hover:text-slate-900 disabled:cursor-not-allowed disabled:border-slate-100 disabled:text-slate-300';

  return (
    <div>
      <div className="mb-5 flex items-center gap-4">
        <p className="text-sm text-slate-400 tabular-nums">
          {String(active + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}
        </p>

        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Go to leg ${i + 1}${legLabels[i] ? `: ${legLabels[i].city}` : ''}`}
              aria-current={i === active}
              className={`h-1 cursor-pointer rounded-full transition-all duration-200 ${
                i === active ? 'w-8 bg-slate-900' : 'w-4 bg-slate-200 hover:bg-slate-400'
              }`}
              // Only the active dot takes colour: a full row of coloured dots
              // reads as decoration, one reads as "you are here".
              style={
                i === active && legLabels[i]?.color
                  ? { background: ink(legLabels[i].color) }
                  : undefined
              }
            />
          ))}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => goTo(active - 1)}
            disabled={active === 0}
            aria-label="Previous city"
            className={arrow}
          >
            <span aria-hidden="true">←</span>
          </button>
          <button
            type="button"
            onClick={() => goTo(active + 1)}
            disabled={active >= items.length - 1}
            aria-label="Next city"
            className={arrow}
          >
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        tabIndex={0}
        role="group"
        aria-roledescription="carousel"
        aria-label="Trip legs"
        onKeyDown={e => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            goTo(Math.min(items.length - 1, active + 1));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            goTo(Math.max(0, active - 1));
          }
        }}
        style={{ scrollbarWidth: 'none' }}
        className="flex snap-x snap-mandatory overflow-x-auto outline-none [&::-webkit-scrollbar]:hidden focus-visible:ring-2 focus-visible:ring-slate-900/10"
      >
        {items.map((child, i) => (
          <section
            key={i}
            ref={el => {
              sectionRefs.current[i] = el;
            }}
            aria-label={legLabels[i] ? `Leg ${i + 1}: ${legLabels[i].city}` : `Leg ${i + 1}`}
            className="w-full shrink-0 snap-start pr-px"
          >
            {child}
          </section>
        ))}
      </div>
    </div>
  );
}
