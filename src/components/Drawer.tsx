import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { focusRing } from './styles';

export interface DrawerProps {
  open: boolean;
  title?: string;
  onClose(): void;
  /**
   * Space to keep clear at the bottom, in rem — the transport bar's height when
   * it is showing. The bar is fixed and sits above this panel, so without it the
   * last of the drawer's content would be permanently under the transport.
   */
  bottomInset?: number;
  /** Hairline accent along the top edge — a CSS color or gradient. */
  accent?: string;
  children: ReactNode;
}

/**
 * Side panel on wide screens, bottom sheet on narrow ones.
 *
 * The two layouts handle the transport bar differently on purpose. On mobile
 * the sheet lifts to sit *above* the bar, because a bottom sheet and a bottom
 * bar competing for the same edge is unreadable. On desktop the bar crosses the
 * panel's bottom edge — it is global chrome and stays clickable — so the panel
 * just pads its content out of the way instead.
 */
export default function Drawer({
  open,
  title,
  onClose,
  bottomInset = 0,
  accent,
  children,
}: DrawerProps) {
  // Escape closes from anywhere, including while focus is inside the embed.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-40 cursor-pointer bg-slate-900/10 transition duration-200 ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      <aside
        role="dialog"
        aria-modal="false"
        aria-label={title ?? 'Details'}
        aria-hidden={!open}
        style={{
          // Only the sheet lifts; the desktop panel stays full-height and pads.
          '--inset': `${bottomInset}rem`,
        } as React.CSSProperties}
        className={`fixed inset-x-0 bottom-[var(--inset)] z-50 flex max-h-[calc(85vh-var(--inset))] flex-col rounded-t-2xl border-t border-slate-200 bg-white transition-[transform,bottom] duration-200 md:inset-y-0 md:right-0 md:bottom-0 md:left-auto md:max-h-none md:w-[26rem] md:rounded-none md:border-t-0 md:border-l ${
          open
            ? 'translate-y-0 md:translate-x-0'
            : 'pointer-events-none translate-y-[calc(100%+var(--inset))] md:translate-y-0 md:translate-x-full'
        }`}
      >
        {accent && (
          <div
            aria-hidden="true"
            className="h-[3px] w-full shrink-0 md:h-full md:w-[3px] md:absolute md:inset-y-0 md:left-0"
            style={{ background: accent }}
          />
        )}

        <header className="flex shrink-0 items-center justify-end px-4 pt-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`flex size-8 cursor-pointer items-center justify-center rounded-full text-slate-400 transition duration-200 hover:bg-slate-100 hover:text-slate-900 ${focusRing}`}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </header>

        {/* Mobile already sits above the bar, so only desktop pads for it. */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-8 md:pb-[calc(2rem+var(--inset))]">
          {children}
        </div>
      </aside>
    </>
  );
}
