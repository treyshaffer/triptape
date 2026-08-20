import { alpha, lift } from './tokens';

export interface ScoreBarProps {
  /** 0..1 affinity score. */
  score: number;
  color: string;
  className?: string;
}

/** The thin affinity bar under a genre name — how distinctively a city listens. */
export default function ScoreBar({ score, color, className = '' }: ScoreBarProps) {
  return (
    <div
      className={`h-1 w-full overflow-hidden rounded-full ${className}`}
      style={{ background: alpha(color, 0.14) }}
      role="img"
      aria-label={`Affinity score ${Math.round(score * 100)} out of 100`}
    >
      <div
        className="h-full rounded-full transition-[width] duration-200"
        style={{
          width: `${Math.max(2, Math.min(100, score * 100))}%`,
          background: lift(color),
        }}
      />
    </div>
  );
}
