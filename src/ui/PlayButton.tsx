import { alpha, lift } from './tokens';

const SIZES = {
  sm: 'size-6 text-[9px]',
  md: 'size-7 text-[10px]',
  lg: 'size-9 text-xs',
} as const;

export interface PlayButtonProps {
  playing: boolean;
  /** Genre/accent hex; drives border, tint, and glyph color. */
  color: string;
  size?: keyof typeof SIZES;
  disabled?: boolean;
  /** Accessible name, e.g. "Play french touch from Paris". */
  label: string;
  title?: string;
  onClick(): void;
}

/** The circular preview toggle — one affordance for every playable thing. */
export default function PlayButton({
  playing,
  color,
  size = 'lg',
  disabled,
  label,
  title,
  onClick,
}: PlayButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={title}
      className={`flex ${SIZES[size]} shrink-0 cursor-pointer items-center justify-center rounded-full border transition duration-200 disabled:cursor-not-allowed disabled:opacity-30`}
      style={{
        borderColor: alpha(color, playing ? 0.9 : 0.4),
        background: alpha(color, playing ? 0.28 : 0.1),
        color: lift(color),
      }}
    >
      <span aria-hidden="true">{playing ? '⏸' : '▶'}</span>
    </button>
  );
}
