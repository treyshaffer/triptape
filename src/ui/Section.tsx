import type { ReactNode } from 'react';

export interface SectionProps {
  title: string;
  /** Monospace annotation after the title, e.g. "seed 42". */
  kicker?: string;
  subtitle?: ReactNode;
  /** Right-aligned header actions (Buttons). */
  actions?: ReactNode;
  children: ReactNode;
}

/** The card shell every major view shares: rounded panel + gradient header. */
export default function Section({ title, kicker, subtitle, actions, children }: SectionProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-slate-800 bg-gradient-to-r from-emerald-500/10 via-transparent to-transparent px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight text-slate-100">
            {title}
            {kicker && (
              <span className="ml-2 font-mono text-xs font-normal tracking-wide text-slate-500">
                · {kicker}
              </span>
            )}
          </h2>
          {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
      </header>
      {children}
    </section>
  );
}
