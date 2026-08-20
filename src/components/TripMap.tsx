import { useEffect, useMemo, useRef, useState } from 'react';
import type { GenreInfo, TripStop } from '../lib/types';
import { alpha, lift } from './tint';

// NOTE: a third leg palette, tuned for this dark canvas — it does NOT match the
// one in WorldMap/ComboPlaylistView, so a stop is a different colour here.
// Reconcile if TripMap ever joins the main flow.
const LEG_COLORS = ['#34d399', '#38bdf8', '#a78bfa', '#fbbf24', '#fb7185', '#2dd4bf'];
const legColor = (i: number) => LEG_COLORS[i % LEG_COLORS.length];

export interface TripMapProps {
  stops: TripStop[];
  /** The full 6,291-genre everynoise embedding — the backdrop "world of music". */
  genres: Record<string, GenreInfo>;
  playingUrl: string | null;
  onPlay(url: string | null): void;
}

interface Pt { x: number; y: number; stop: TripStop; color: string }

/**
 * The trip plotted in the everynoise 2D sound-similarity embedding.
 * Every genre on the map is a faint dot in its own sonic color; the Trip Mix
 * is drawn as a route through that space, stop by stop, so you can literally
 * see the mix leave French rap, cross into Dutch pop, and land in German house
 * — and see why the ⌁ bridge stops sit where two cities' sounds meet.
 */
export default function TripMap({ stops, genres, playingUrl, onPlay }: TripMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<{ px: number; py: number; stop: TripStop } | null>(null);

  // Project trip stops into canvas space: fit the trip's bbox with padding.
  // The everynoise embedding is ~10x taller than wide, so we rotate it 90°
  // (u = map y, v = map x) — a distance-preserving swap that fills a wide canvas.
  const layout = useMemo(() => {
    const W = 960;
    const pts = stops
      .map(s => ({ g: genres[s.genre.slug], s }))
      .filter((p): p is { g: GenreInfo; s: TripStop } => !!p.g);
    if (pts.length === 0) return null;
    const xs = pts.map(p => p.g.y); // rotated: horizontal axis is map-y
    const ys = pts.map(p => p.g.x);
    const pad = 0.18;
    const spanX = Math.max(Math.max(...xs) - Math.min(...xs), 200);
    const spanY = Math.max(Math.max(...ys) - Math.min(...ys), 200);
    const x0 = Math.min(...xs) - spanX * pad;
    const y0 = Math.min(...ys) - spanY * pad;
    const uSpan = spanX * (1 + 2 * pad);
    const vSpan = spanY * (1 + 2 * pad);
    // Height follows the trip's real shape (clamped) so a thin sonic band
    // renders as a dense strip instead of floating in dead space.
    let sc = W / uSpan;
    const H = Math.max(220, Math.min(440, Math.round(vSpan * sc)));
    sc = Math.min(sc, H / vSpan);
    const ox = (W - uSpan * sc) / 2;
    const oy = (H - vSpan * sc) / 2;
    // Takes MAP coordinates (gx, gy) and returns canvas coords, applying the rotation.
    const px = (gx: number, gy: number) => ({ px: ox + (gy - x0) * sc, py: oy + (gx - y0) * sc });
    const points: Pt[] = pts.map(({ g, s }) => {
      const { px: x, py: y } = px(g.x, g.y);
      return { x, y, stop: s, color: legColor(s.legIndex) };
    });
    return { W, H, px, points, view: { x0, y0, x1: x0 + spanX * (1 + 2 * pad), y1: y0 + spanY * (1 + 2 * pad) } };
  }, [stops, genres]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !layout) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = layout.W * dpr;
    canvas.height = layout.H * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, layout.W, layout.H);

    // Backdrop: every genre in view, faint, in its own sonic color.
    for (const g of Object.values(genres)) {
      if (g.y < layout.view.x0 || g.y > layout.view.x1 || g.x < layout.view.y0 || g.x > layout.view.y1) continue;
      const { px, py } = layout.px(g.x, g.y);
      ctx.fillStyle = alpha(g.color, 0.28);
      ctx.fillRect(px, py, 1.6, 1.6);
    }

    // Route line, colored per leg segment.
    for (let i = 1; i < layout.points.length; i++) {
      const a = layout.points[i - 1];
      const b = layout.points[i];
      ctx.strokeStyle = alpha(b.color, b.stop.isBridge ? 0.9 : 0.45);
      ctx.lineWidth = b.stop.isBridge ? 2 : 1.25;
      ctx.setLineDash(b.stop.legIndex !== a.stop.legIndex ? [5, 4] : []);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Stops: genre-colored core with a leg-colored ring; playing stop glows.
    layout.points.forEach((p, i) => {
      const playing = !!p.stop.genre.previewUrl && p.stop.genre.previewUrl === playingUrl;
      if (playing) {
        ctx.fillStyle = alpha(p.color, 0.25);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.stop.isBridge ? 6.5 : 5, 0, Math.PI * 2);
      ctx.fillStyle = lift(p.stop.genre.color);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = p.color;
      ctx.stroke();
      ctx.fillStyle = alpha('#e2e8f0', 0.9);
      ctx.font = '9px ui-monospace, monospace';
      ctx.fillText(String(i + 1), p.x + 8, p.y - 6);
    });
  }, [layout, genres, playingUrl]);

  if (!layout) return null;

  const findHit = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * layout.W;
    const my = ((e.clientY - rect.top) / rect.height) * layout.H;
    let best: { d: number; p: Pt } | null = null;
    for (const p of layout.points) {
      const d = Math.hypot(p.x - mx, p.y - my);
      if (d < 12 && (!best || d < best.d)) best = { d, p };
    }
    return best?.p ?? null;
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
      <header className="border-b border-slate-800 px-5 py-4 sm:px-6">
        <h2 className="text-xl font-semibold tracking-tight text-slate-100">The route through music-space</h2>
        <p className="mt-0.5 text-sm text-slate-400">
          Every dot is one of 6,291 genres on the everynoise similarity map — your mix is the line.
          Dashed hops cross between cities; ⌁ bridges land where their sounds meet.
        </p>
      </header>
      <div className="relative">
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: 'auto', cursor: hover ? 'pointer' : 'default' }}
          onMouseMove={e => {
            const p = findHit(e);
            setHover(p ? { px: p.x, py: p.y, stop: p.stop } : null);
          }}
          onMouseLeave={() => setHover(null)}
          onClick={e => {
            const p = findHit(e);
            if (p) onPlay(p.stop.genre.previewUrl === playingUrl ? null : p.stop.genre.previewUrl);
          }}
        />
        {hover && (
          <div
            className="pointer-events-none absolute z-10 rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 text-xs shadow-lg"
            style={{
              left: `${(hover.px / layout.W) * 100}%`,
              top: `${(hover.py / layout.H) * 100}%`,
              transform: 'translate(-50%, -130%)',
            }}
          >
            <span className="font-semibold" style={{ color: lift(hover.stop.genre.color) }}>
              {hover.stop.genre.name}
            </span>
            <span className="ml-2 text-slate-400">{hover.stop.cityName}</span>
            {hover.stop.isBridge && <span className="ml-2 text-slate-500">⌁ bridge</span>}
            <div className="mt-0.5 text-slate-500">click to {hover.stop.genre.previewUrl === playingUrl ? 'stop' : 'play'}</div>
          </div>
        )}
      </div>
    </section>
  );
}
