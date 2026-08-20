import type { ReactNode } from 'react';
import { alpha } from './tokens';

const SIZES = {
  xs: 'px-1.5 py-px text-[9px]',
  sm: 'px-2 py-0.5 text-[10px]',
} as const;

export interface BadgeProps {
  /** Hex accent — colored pill (city/leg badges). Omit for the slate pill. */
  tint?: string;
  /** Slate pill tone when untinted: 'muted' (bg wash) or 'faint' (outline only). */
  tone?: 'muted' | 'faint';
  size?: keyof typeof SIZES;
  uppercase?: boolean;
  /** Tooltip; also switches the cursor to `help` (explanatory badges). */
  title?: string;
  children: ReactNode;
}

/** The pill badge — leg/city tags, bridge and translated markers, source tags. */
export default function Badge({
  tint,
  tone = 'muted',
  size = 'sm',
  uppercase,
  title,
  children,
}: BadgeProps) {
  const base = `shrink-0 rounded-full border font-medium tracking-wide ${SIZES[size]}`;
  const casing = uppercase ? ' uppercase' : '';
  const cursor = title ? ' cursor-help' : '';

  if (tint) {
    return (
      <span
        className={base + casing + cursor}
        title={title}
        style={{ color: tint, borderColor: alpha(tint, 0.4), background: alpha(tint, 0.12) }}
      >
        {children}
      </span>
    );
  }
  const slate =
    tone === 'muted'
      ? ' border-slate-700 bg-slate-950/60 text-slate-400'
      : ' border-slate-700 text-slate-500';
  return (
    <span className={base + slate + casing + cursor} title={title}>
      {children}
    </span>
  );
}
