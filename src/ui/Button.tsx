import type { ReactNode } from 'react';

const VARIANTS = {
  primary:
    'bg-emerald-500 font-semibold text-emerald-950 hover:bg-emerald-400 disabled:hover:bg-emerald-500',
  ghost:
    'border border-slate-700 font-medium text-slate-300 hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100',
} as const;

export interface ButtonProps {
  variant?: keyof typeof VARIANTS;
  disabled?: boolean;
  'aria-label'?: string;
  onClick(): void;
  children: ReactNode;
}

/** The pill action button — Remix, Play all, and friends. */
export default function Button({
  variant = 'ghost',
  disabled,
  onClick,
  children,
  ...aria
}: ButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={aria['aria-label']}
      className={`cursor-pointer rounded-full px-4 py-2 text-sm transition duration-200 disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]}`}
    >
      {children}
    </button>
  );
}
