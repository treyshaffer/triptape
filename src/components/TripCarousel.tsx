import { Children, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export interface TripCarouselProps {
  /** One node per leg — index-aligned with `legLabels`. */
  children: ReactNode[];
  legLabels: { city: string; country: string }[];
}

/** Deterministic pseudo-barcode so each leg's stub looks distinct but stable. */
function barcode(seed: number): number[] {
  const bars: number[] = [];
  let x = seed * 9301 + 49297;
  for (let i = 0; i < 22; i++) {
    x = (x * 9301 + 49297) % 233280;
    bars.push(1 + (x % 3));
  }
  return bars;
}

/**
 * Horizontal, snap-scrolling trip: one full-width leg per screen, each topped
 * with a boarding-pass stub. Scroll position is the source of truth for the
 * active leg, so swipe, arrow keys, and dot nav all stay in sync.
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
    // also walks up and scrolls the *page*, which yanks the whole gallery around,
    // and Chrome drops it entirely on a snap-mandatory nested scroller. Sections
    // share an offsetParent, so the delta is exact even if widths ever diverge.
    const left = target.offsetLeft - first.offsetLeft;
    const from = track.scrollLeft;

    // Move the indicator now instead of waiting for the scroll to settle: the
    // dots and the leg label respond on click, and `syncActive` reconciles
    // afterwards for wheel/swipe. It also means arrow nav does not depend on
    // programmatic scrolls firing scroll events, which some environments skip.
    setActive(i);
    track.scrollTo({ left, behavior: 'smooth' });

    // Some environments (reduced-motion settings, automation profiles) silently
    // no-op smooth scrolling. Chrome moves within a frame when it honours it, so
    // if nothing has budged after 120ms, jump — never leave the arrows dead.
    // `scrollLeft === from` also means the user hasn't scrolled away themselves.
    window.setTimeout(() => {
      if (track.scrollLeft === from && from !== left) track.scrollLeft = left;
    }, 120);
  }, []);

  if (items.length === 0) return null;

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <p className="text-[10px] font-semibold tracking-[0.2em] text-slate-500 uppercase">
          Leg {String(active + 1).padStart(2, '0')} of {String(items.length).padStart(2, '0')}
        </p>

        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Go to leg ${i + 1}${legLabels[i] ? `: ${legLabels[i].city}` : ''}`}
              aria-current={i === active}
              className={`h-1.5 cursor-pointer rounded-full transition-all duration-200 ${
                i === active
                  ? 'w-7 bg-emerald-400'
                  : 'w-1.5 bg-slate-700 hover:bg-slate-500'
              }`}
            />
          ))}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => goTo(active - 1)}
            disabled={active === 0}
            aria-label="Previous leg"
            className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-slate-800 bg-slate-900 text-slate-300 transition duration-200 hover:border-slate-600 hover:bg-slate-800 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-slate-800 disabled:hover:bg-slate-900"
          >
            <span aria-hidden="true">◀</span>
          </button>
          <button
            type="button"
            onClick={() => goTo(active + 1)}
            disabled={active >= items.length - 1}
            aria-label="Next leg"
            className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-slate-800 bg-slate-900 text-slate-300 transition duration-200 hover:border-slate-600 hover:bg-slate-800 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-slate-800 disabled:hover:bg-slate-900"
          >
            <span aria-hidden="true">▶</span>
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
        className="flex snap-x snap-mandatory overflow-x-auto rounded-2xl outline-none [&::-webkit-scrollbar]:hidden focus-visible:ring-2 focus-visible:ring-emerald-500/50"
      >
        {items.map((child, i) => {
          const label = legLabels[i];
          return (
            <section
              key={i}
              ref={el => {
                sectionRefs.current[i] = el;
              }}
              aria-label={label ? `Leg ${i + 1}: ${label.city}` : `Leg ${i + 1}`}
              className="w-full shrink-0 snap-start pr-px"
            >
              {/* Boarding-pass stub */}
              <div className="relative mb-4 overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950">
                <div className="absolute inset-y-0 left-14 w-px border-l border-dashed border-slate-700/70" />
                <div className="flex items-center gap-4 px-4 py-3">
                  <span className="w-10 shrink-0 text-center text-lg text-emerald-400" aria-hidden="true">
                    ✈
                  </span>
                  <p className="min-w-0 flex-1 truncate pl-3 font-mono text-[11px] font-semibold tracking-[0.22em] text-slate-300 uppercase sm:text-xs">
                    <span className="text-slate-500">Leg {String(i + 1).padStart(2, '0')}</span>
                    {label && (
                      <>
                        <span className="mx-2 text-slate-700">·</span>
                        <span className="text-slate-100">{label.city}</span>
                        <span className="mx-2 text-slate-700">·</span>
                        <span className="text-slate-400">{label.country}</span>
                      </>
                    )}
                  </p>
                  <span className="hidden items-end gap-[2px] sm:flex" aria-hidden="true">
                    {barcode(i + 1).map((w, b) => (
                      <i
                        key={b}
                        className="block h-5 rounded-[1px] bg-slate-600"
                        style={{ width: w }}
                      />
                    ))}
                  </span>
                </div>
              </div>

              {child}
            </section>
          );
        })}
      </div>
    </div>
  );
}
