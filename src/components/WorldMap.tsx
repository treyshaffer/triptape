import { useEffect, useMemo, useRef, useState } from 'react';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import type { City } from '../lib/types';
import { cityColor, ink } from './tint';

export interface WorldMapProps {
  cities: City[];
  geo: Record<string, { lat: number; lon: number }>;
  /** Cities on the trip, in order — the only dots the map draws. */
  tripSlugs: string[];
  playingUrl: string | null;
  selectedSlug: string | null;
  /** Click a dot: open the city. */
  onSelect(city: City): void;
  /** Shrink to make room for a city card below, without moving the page. */
  compact?: boolean;
  /**
   * Reserved. The map used to plot all 314 cities so you could ⌘-click an
   * unvisited one onto the trip. That is a browse-the-world feature, not a
   * read-your-trip one, so it is parked until there is a mode for it — the
   * prop stays so the caller does not have to change when it comes back.
   */
  onAddToTrip(slug: string): void;
}

const W = 960;
/**
 * Logical canvas heights. The map gives up a band of its height when a city
 * card opens underneath it, so the card arrives in space the map vacated
 * rather than by shoving the page around. Framing recomputes from whichever
 * height is live, so the trip stays fitted at both sizes.
 */
const H_FULL = 540;
const H_OPEN = 400;
/** Fraction of the trip's own span left as breathing room on every side. */
const PAD = 0.28;
/** Degrees. A one-city trip still gets a region rather than infinite zoom. */
const MIN_SPAN = 12;
const DOT_R = 6.5;

/*
 * Stop colour comes from `cityColor(slug)` — the same identity colour the city
 * wears in the itinerary, the search results and its card. This used to be a
 * per-leg palette indexed by position, which kept stops distinct but meant a
 * city changed colour when you reordered the trip, and disagreed with every
 * other surface. The genre keeps its own colour in the tooltip, where it is
 * the thing being named.
 */

/**
 * The smallest longitude window containing every point.
 *
 * Naive min/max breaks across the antimeridian — Tokyo (139) and Los Angeles
 * (-118) are 103° apart the short way but read as 257° apart by subtraction.
 * The widest empty gap between sorted longitudes is the part of the globe the
 * trip does NOT touch; the window is its complement.
 */
function lonWindow(lons: number[]): { center: number; span: number } {
  if (lons.length === 0) return { center: 0, span: 360 };
  if (lons.length === 1) return { center: lons[0], span: 0 };
  const s = [...lons].sort((a, b) => a - b);
  let gapAt = s.length - 1;
  let gap = s[0] + 360 - s[s.length - 1]; // the wrap-around gap
  for (let i = 1; i < s.length; i++) {
    if (s[i] - s[i - 1] > gap) {
      gap = s[i] - s[i - 1];
      gapAt = i - 1;
    }
  }
  const span = 360 - gap;
  const start = s[(gapAt + 1) % s.length]; // window opens where the gap closes
  return { center: start + span / 2, span };
}

/** Signed shortest offset from `center` to `lon`, in -180..180. */
const offset = (lon: number, center: number) => ((lon - center + 540) % 360) - 180;

interface View {
  lon0: number;
  lat0: number;
  /** Degrees of longitude across the full canvas width. */
  spanLon: number;
}

interface Dot {
  x: number;
  y: number;
  city: City;
  color: string;
}

/**
 * The trip, drawn on the world.
 *
 * Framed on the itinerary rather than on the planet: the view fits the cities
 * you picked, so a Europe trip is a map of Europe and only a genuinely global
 * one zooms out. Deliberately abstract — a flat land silhouette, no borders,
 * no graticule. Dots are all one size; a city is a place, not a quantity.
 */
export default function WorldMap({
  cities,
  geo,
  tripSlugs,
  playingUrl,
  selectedSlug,
  compact = false,
  onSelect,
}: WorldMapProps) {
  const H = compact ? H_OPEN : H_FULL;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [land, setLand] = useState<GeoJSON.FeatureCollection | GeoJSON.Feature | null>(null);
  /**
   * The hovered stop by slug, not the Dot itself. A Dot carries x/y from the
   * `dots` memo, and those move whenever the view does — clicking a stop flips
   * `compact`, H goes 540 -> 400 and every y changes, so a stored Dot would
   * position the tooltip from coordinates that no longer exist. A slug survives
   * the reframe; the Dot is looked up fresh below.
   */
  const [hoverSlug, setHoverSlug] = useState<string | null>(null);

  useEffect(() => {
    fetch('/data/land-110m.json')
      .then(r => r.json())
      .then((topo: Topology) => setLand(feature(topo, topo.objects.land)))
      .catch(err => console.error('land outline failed to load', err));
  }, []);

  const bySlug = useMemo(() => new Map(cities.map(c => [c.slug, c])), [cities]);

  /** The trip's cities, in order, that we can actually place. */
  const stops = useMemo(
    () =>
      tripSlugs
        .map(slug => ({ city: bySlug.get(slug), at: geo[slug] }))
        .filter((s): s is { city: City; at: { lat: number; lon: number } } =>
          Boolean(s.city && s.at),
        ),
    [tripSlugs, bySlug, geo],
  );

  // Fit the view to the stops. Equal degrees-per-pixel on both axes, so the
  // silhouette keeps its shape at every zoom level.
  const view = useMemo<View>(() => {
    if (stops.length === 0) return { lon0: 10, lat0: 25, spanLon: 340 };

    const { center: lon0, span: rawLon } = lonWindow(stops.map(s => s.at.lon));
    const lats = stops.map(s => s.at.lat);
    const latMin = Math.min(...lats);
    const latMax = Math.max(...lats);
    const lat0 = (latMin + latMax) / 2;

    const needLon = Math.max(rawLon, MIN_SPAN) * (1 + 2 * PAD);
    const needLat = Math.max(latMax - latMin, MIN_SPAN) * (1 + 2 * PAD);
    // Whichever axis is tighter decides the zoom; the other gets the slack.
    const spanLon = Math.min(360, Math.max(needLon, (needLat * W) / H));
    return { lon0, lat0, spanLon };
  }, [stops, H]);

  const project = useMemo(() => {
    const spanLat = (view.spanLon * H) / W;
    return (lon: number, lat: number) => ({
      x: W / 2 + (offset(lon, view.lon0) / view.spanLon) * W,
      y: H / 2 - ((lat - view.lat0) / spanLat) * H,
    });
  }, [view, H]);

  const dots = useMemo<Dot[]>(
    () =>
      stops.map(({ city, at }) => ({
        ...project(at.lon, at.lat),
        city,
        color: cityColor(city.slug),
      })),
    [stops, project],
  );

  const hover = useMemo(
    () => (hoverSlug ? (dots.find(d => d.city.slug === hoverSlug) ?? null) : null),
    [dots, hoverSlug],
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
            let prevX = 0;
            ring.forEach(([lon, lat], i) => {
              const { x, y } = project(lon, lat);
              // A ring crossing the edge of the window wraps to the far side;
              // drawn straight through it would chord across the whole map.
              if (i === 0 || Math.abs(x - prevX) > W / 2) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
              prevX = x;
            });
          }
      }
      ctx.fill();
    }

    // The route: one solid line through the stops, in order. Each segment
    // fades from the colour of the city it leaves to the one it arrives at.
    for (let i = 1; i < dots.length; i++) {
      const a = dots[i - 1];
      const b = dots[i];
      const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      grad.addColorStop(0, a.color);
      grad.addColorStop(1, b.color);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Stops: same size every time — a city is a place, not a quantity.
    for (const d of dots) {
      const isPlaying = d.city.genres.some(g => g.previewUrl && g.previewUrl === playingUrl);
      const isActive = d.city.slug === selectedSlug || d.city.slug === hoverSlug;

      if (isPlaying || isActive) {
        ctx.beginPath();
        ctx.arc(d.x, d.y, DOT_R + 7, 0, Math.PI * 2);
        ctx.fillStyle = d.color;
        ctx.globalAlpha = 0.18;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // White ring keeps the dot legible where the route passes under it.
      ctx.beginPath();
      ctx.arc(d.x, d.y, DOT_R + 2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(d.x, d.y, DOT_R, 0, Math.PI * 2);
      ctx.fillStyle = d.color;
      ctx.fill();

      if (isActive) {
        ctx.beginPath();
        ctx.arc(d.x, d.y, DOT_R + 3.5, 0, Math.PI * 2);
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Labels last, so no dot lands on top of a name.
    ctx.font = '600 13px ui-sans-serif, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (const d of dots) {
      // Keep the name on canvas when a stop sits near the edge.
      const half = ctx.measureText(d.city.name).width / 2 + 4;
      const x = Math.min(W - half, Math.max(half, d.x));
      const y = d.y - DOT_R - 9;
      // Halo, so the name survives crossing a coastline or the route line.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.strokeText(d.city.name, x, y);
      ctx.fillStyle = d.color;
      ctx.fillText(d.city.name, x, y);
    }
  }, [land, dots, project, playingUrl, hoverSlug, selectedSlug, H]);

  const findHit = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * W;
    const my = ((e.clientY - rect.top) / rect.height) * H;
    let best: Dot | null = null;
    let bestD = Infinity;
    for (const d of dots) {
      const dist = Math.hypot(d.x - mx, d.y - my);
      if (dist < DOT_R + 8 && dist < bestD) {
        best = d;
        bestD = dist;
      }
    }
    return best;
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white">
      <div
        className="relative transition-[aspect-ratio] duration-500 ease-out"
        style={{ aspectRatio: `${W} / ${H}` }}
      >
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', cursor: hover ? 'pointer' : 'default' }}
          onMouseMove={e => setHoverSlug(findHit(e)?.city.slug ?? null)}
          onMouseLeave={() => setHoverSlug(null)}
          onClick={e => {
            const d = findHit(e);
            if (d) onSelect(d.city);
          }}
        />
        {dots.length === 0 && (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-slate-400">
            Add a city and it appears here.
          </p>
        )}
        {hover && (
          <div
            className="pointer-events-none absolute z-10 rounded-xl border border-slate-100 bg-white/95 px-3 py-2 text-xs shadow-lg shadow-slate-900/5"
            style={{
              left: `${(hover.x / W) * 100}%`,
              top: `${(hover.y / H) * 100}%`,
              transform: 'translate(-50%, -175%)',
            }}
          >
            <div>
              <span className="font-medium text-slate-900">{hover.city.name}</span>
              <span className="ml-2 text-slate-400">{hover.city.country}</span>
            </div>
            <div className="mt-0.5 text-slate-400">
              sounds like{' '}
              <span style={{ color: ink(hover.city.genres[0]?.color ?? '#94a3b8') }}>
                {hover.city.genres[0]?.name}
              </span>
            </div>
          </div>
        )}
      </div>
      {/* Instructions for something you have already done are just noise, so
          the hint retires once a stop is open. Removed from flow rather than
          faded: opening a stop reveals a whole card below, so the layout is
          visibly changing at that moment anyway, and an empty bordered strip
          would read as a glitch. */}
      {!selectedSlug && (
        <p className="border-t border-slate-50 px-5 py-2.5 text-xs text-slate-400">
          Click a stop to open it
        </p>
      )}
    </div>
  );
}
