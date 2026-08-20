import { useEffect, useMemo, useRef, useState } from 'react';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import type { City } from '../lib/types';
import { alpha, ink } from './tint';

export interface WorldMapProps {
  cities: City[];
  geo: Record<string, { lat: number; lon: number }>;
  /** Cities on the trip, in order — drawn as a numbered, connected route. */
  tripSlugs: string[];
  playingUrl: string | null;
  selectedSlug: string | null;
  /** Click a dot: open the city. */
  onSelect(city: City): void;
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

interface Dot {
  x: number;
  y: number;
  r: number;
  city: City;
}

/**
 * Every city in the dataset as a dot, with the current trip drawn through it.
 *
 * Deliberately abstract: a flat land silhouette, no borders or labels. The
 * geography is only there so the dots have somewhere to sit — the thing you
 * are actually reading is where the sound is.
 */
export default function WorldMap({
  cities,
  geo,
  tripSlugs,
  playingUrl,
  selectedSlug,
  onSelect,
  onAddToTrip,
}: WorldMapProps) {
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
          return { x, y, r: 2 + Math.log2(1 + c.genres.length), city: c };
        })
        // Big hubs draw last (on top) so London isn't buried under its suburbs.
        .sort((a, b) => a.r - b.r),
    [cities, geo],
  );

  const route = useMemo(
    () =>
      tripSlugs
        .filter(s => geo[s])
        .map(s => ({ slug: s, ...project(geo[s].lon, geo[s].lat) })),
    [tripSlugs, geo],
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

    // Land silhouette — pale, so the dots carry all the contrast.
    if (land) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.06)'; // slate-900 at 6%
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

    // Cities not on the trip: quiet, so the route reads first.
    const onTrip = new Set(tripSlugs);
    for (const d of dots) {
      if (onTrip.has(d.city.slug)) continue;
      const playing = d.city.genres.some(g => g.previewUrl && g.previewUrl === playingUrl);
      const color = d.city.genres[0].color;
      if (playing || hover?.city.slug === d.city.slug) {
        ctx.fillStyle = alpha(color, 0.25);
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r + 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fillStyle = alpha(ink(color), playing || hover?.city.slug === d.city.slug ? 0.95 : 0.4);
      ctx.fill();
    }

    // The trip: a dashed line through the stops, in order.
    if (route.length > 1) {
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      route.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.restore();
    }

    // Trip stops on top, numbered.
    route.forEach((p, i) => {
      const isSelected = p.slug === selectedSlug;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isSelected ? 13 : 10, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? '#0f172a' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      ctx.fillStyle = isSelected ? '#ffffff' : '#0f172a';
      ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), p.x, p.y + 0.5);
    });
  }, [land, dots, route, playingUrl, hover, selectedSlug, tripSlugs]);

  const findHit = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * W;
    const my = ((e.clientY - rect.top) / rect.height) * H;
    let best: Dot | null = null;
    let bestD = Infinity;
    const onTrip = new Set(tripSlugs);
    for (const d of dots) {
      // Trip stops are drawn bigger, so give them a bigger hit target too.
      const radius = onTrip.has(d.city.slug) ? 13 : Math.max(8, d.r + 3);
      const dist = Math.hypot(d.x - mx, d.y - my);
      if (dist < radius && dist < bestD) {
        best = d;
        bestD = dist;
      }
    }
    return best;
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white">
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
            else onSelect(d.city);
          }}
        />
        {hover && (
          <div
            className="pointer-events-none absolute z-10 rounded-xl border border-slate-100 bg-white/95 px-3 py-2 text-xs shadow-lg shadow-slate-900/5"
            style={{
              left: `${(hover.x / W) * 100}%`,
              top: `${(hover.y / H) * 100}%`,
              transform: 'translate(-50%, -130%)',
            }}
          >
            <div>
              <span className="font-medium text-slate-900">{hover.city.name}</span>
              <span className="ml-2 text-slate-400">{hover.city.country}</span>
            </div>
            <div className="mt-0.5 text-slate-400">
              sounds like{' '}
              <span style={{ color: ink(hover.city.genres[0].color) }}>
                {hover.city.genres[0].name}
              </span>
            </div>
          </div>
        )}
      </div>
      <p className="border-t border-slate-50 px-5 py-2.5 text-xs text-slate-400">
        Click a dot to open it · ⌘-click to add it to the trip
      </p>
    </div>
  );
}
