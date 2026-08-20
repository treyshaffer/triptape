import { useEffect } from 'react';
import type { ReactNode } from 'react';

export interface DrawerProps {
  open: boolean;
  title?: string;
  onClose(): void;
  children: ReactNode;
}

/**
 * Side panel on wide screens, bottom sheet on narrow ones — the map keeps its
 * full width either way, so you can still see where you are while you listen.
 */
export default function Drawer({ open, title, onClose, children }: DrawerProps) {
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
        className={`fixed inset-0 z-40 bg-slate-900/10 transition duration-200 ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      <aside
        role="dialog"
        aria-modal="false"
        aria-label={title ?? 'Details'}
        aria-hidden={!open}
        className={`fixed z-50 flex flex-col border-slate-200 bg-white transition-transform duration-200 ${
          'inset-x-0 bottom-0 max-h-[85vh] rounded-t-2xl border-t'
        } md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-[26rem] md:rounded-none md:border-t-0 md:border-l ${
          open
            ? 'translate-y-0 md:translate-x-0'
            : 'pointer-events-none translate-y-full md:translate-y-0 md:translate-x-full'
        }`}
      >
        <header className="flex shrink-0 items-center justify-end px-4 pt-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-8 cursor-pointer items-center justify-center rounded-full text-slate-400 transition duration-200 hover:bg-slate-100 hover:text-slate-900"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-8">{children}</div>
      </aside>
    </>
  );
}
