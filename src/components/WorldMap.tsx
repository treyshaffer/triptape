import { useEffect, useMemo, useRef, useState } from 'react';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import type { City } from '../lib/types';
import { alpha, lift } from './tint';

export interface WorldMapProps {
  cities: City[];
  geo: Record<string, { lat: number; lon: number }>;
  playingUrl: string | null;
  /** Click a dot: hear the city (its weighted sampler). */
  onListen(city: City): void;
  /** Cmd/Ctrl-click a dot: add the city to the itinerary. */
  onAddToTrip(slug: string): void;
}

// Equirectangular, clipped to inhabited latitudes (Antarctica wastes a third
// of the canvas otherwise). 1° of lon == 1° of lat in px.
const W = 960;
const LAT_TOP = 84;
const LAT_BOT = -58;
const H = Math.round((W / 360) * (LAT_TOP - LAT_BOT));
const project = (lon: number, lat: number) => ({
  x: ((lon + 180) / 360) * W,
  y: ((LAT_TOP - lat) / (LAT_TOP - LAT_BOT)) * H,
});

interface Dot { x: number; y: number; r: number; city: City }

/**
 * Every city in the dataset as a dot on a world map, colored by its top
 * genre's everynoise color and sized by how many distinctive genres it has.
 * Click = hear the city. Cmd/Ctrl-click = add it to the trip.
 */
export default function WorldMap({ cities, geo, playingUrl, onListen, onAddToTrip }: WorldMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [land, setLand] = useState<GeoJSON.FeatureCollection | GeoJSON.Feature | null>(null);
  const [hover, setHover] = useState<Dot | null>(null);

  useEffect(() => {
    fetch('/data/land-110m.json')
      .then(r => r.json())
      .then((topo: Topology) => setLand(feature(topo, topo.objects.land)))
      .catch(err => console.error('land outline failed to load', err));
  }, []);

  const dots = useMemo<Dot[]>(
    () =>
      cities
        .filter(c => geo[c.slug] && c.genres.length > 0)
        .map(c => {
          const { x, y } = project(geo[c.slug].lon, geo[c.slug].lat);
          return { x, y, r: 2.5 + Math.log2(1 + c.genres.length), city: c };
        })
        // Big hubs draw last (on top) so London isn't buried under its suburbs.
        .sort((a, b) => a.r - b.r),
    [cities, geo],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    // Land silhouette.
    if (land) {
      ctx.fillStyle = 'rgba(51, 65, 85, 0.45)'; // slate-700-ish
      ctx.beginPath();
      const geoms = 'features' in land ? land.features.map(f => f.geometry) : [land.geometry];
      for (const g of geoms) {
        if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) continue;
        const polys = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates];
        for (const poly of polys)
          for (const ring of poly) {
            // Rings entirely outside the clipped latitude band (Antarctica)
            // would fill as horizontal streaks — skip them; clamp the rest.
            if (ring.every(([, lat]) => lat < LAT_BOT || lat > LAT_TOP)) continue;
            let prevLon = ring[0][0];
            ring.forEach(([lon, lat], i) => {
              const { x, y } = project(lon, Math.max(LAT_BOT, Math.min(LAT_TOP, lat)));
              // Rings crossing the antimeridian (Chukotka, Fiji) would otherwise
              // draw a horizontal chord across the whole map — break the path.
              if (i === 0 || Math.abs(lon - prevLon) > 180) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
              prevLon = lon;
            });
          }
      }
      ctx.fill();
    }

    // City dots.
    for (const d of dots) {
      const playing = d.city.genres.some(g => g.previewUrl && g.previewUrl === playingUrl);
      const color = d.city.genres[0].color;
      if (playing || hover?.city.slug === d.city.slug) {
        ctx.fillStyle = alpha(color, 0.3);
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r + 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fillStyle = alpha(lift(color), playing ? 1 : 0.85);
      ctx.fill();
    }
  }, [land, dots, playingUrl, hover]);

  const findHit = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * W;
    const my = ((e.clientY - rect.top) / rect.height) * H;
    let best: Dot | null = null;
    let bestD = Infinity;
    for (const d of dots) {
      const dist = Math.hypot(d.x - mx, d.y - my);
      if (dist < Math.max(8, d.r + 3) && dist < bestD) {
        best = d;
        bestD = dist;
      }
    }
    return best;
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">The world&apos;s listening map</h2>
          <p className="mt-0.5 text-sm text-slate-400">
            All {dots.length} cities, colored by their top genre and sized by sonic richness.
          </p>
        </div>
        <p className="font-mono text-[11px] tracking-wide text-slate-500">
          click · hear the city&ensp;⌘-click · add to trip
        </p>
      </header>
      <div className="relative">
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: 'auto', cursor: hover ? 'pointer' : 'default' }}
          onMouseMove={e => setHover(findHit(e))}
          onMouseLeave={() => setHover(null)}
          onClick={e => {
            const d = findHit(e);
            if (!d) return;
            if (e.metaKey || e.ctrlKey) onAddToTrip(d.city.slug);
            else onListen(d.city);
          }}
        />
        {hover && (
          <div
            className="pointer-events-none absolute z-10 rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 text-xs shadow-lg"
            style={{
              left: `${(hover.x / W) * 100}%`,
              top: `${(hover.y / H) * 100}%`,
              transform: 'translate(-50%, -130%)',
            }}
          >
            <div>
              <span className="font-semibold text-slate-100">{hover.city.name}</span>
              <span className="ml-2 text-slate-400">{hover.city.country}</span>
            </div>
            <div className="mt-0.5 text-slate-400">
              sounds like{' '}
              <span style={{ color: lift(hover.city.genres[0].color) }}>
                {hover.city.genres[0].name}
              </span>
              <span className="text-slate-500"> · {hover.city.genres.length} genres</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
