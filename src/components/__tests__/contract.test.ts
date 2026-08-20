/**
 * The architectural contract for src/components: props-driven, no data access.
 * These are the rules that do not fail locally but blow up at integration, so
 * they are asserted against the source text rather than behaviour.
 *
 * Not style policing — each rule below is something that changes who owns state.
 */
import { describe, test, expect } from 'vitest';

const sources = import.meta.glob('../*.{ts,tsx}', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;

const files = Object.entries(sources).map(([path, text]) => ({
  name: path.replace('../', ''),
  text,
}));

/**
 * Props-driven leaves: they render what they are handed and call back. Nothing
 * here may own data, I/O, or a media element.
 */
const LEAVES = [
  'CityCard.tsx',
  'ComboPlaylistView.tsx',
  'GenreChip.tsx',
  'ItineraryBuilder.tsx',
  'NowPlayingBar.tsx',
  'SpotifyEmbed.tsx',
  'TripCarousel.tsx',
  'cityPlaylist.ts',
  'tint.ts',
];

/**
 * The app shell. It owns trip state and (today) the preview <audio> element —
 * see the qa-ui 14:41 QA-BUGS entry: main already ships `src/lib/audio.ts`, so
 * this is a deliberate, documented duplicate the integrator has to collapse.
 * Exempted from the no-globals rule rather than silently passing it.
 */
const SHELL = 'TripTape.tsx';

const COMPONENTS = [...LEAVES, SHELL];

describe('component contract', () => {
  test('the expected component set is present', () => {
    for (const c of COMPONENTS) {
      expect(files.map(f => f.name)).toContain(c);
    }
  });

  test('nothing new appeared in src/components without a contract decision', () => {
    // If this fails, a component was added — classify it as a leaf or the shell
    // above, do not just extend the list.
    expect(files.map(f => f.name).sort()).toEqual([...COMPONENTS].sort());
  });

  test('components import only React, sibling components, and ../lib/types', () => {
    for (const { name, text } of files) {
      const specifiers = [...text.matchAll(/from\s+'([^']+)'/g)].map(m => m[1]);
      for (const s of specifiers) {
        const ok =
          s === 'react' ||
          s === '../lib/types' ||
          (s.startsWith('./') && !s.includes('..'));
        expect(ok, `${name} imports "${s}" — components may only use react, ./siblings, ../lib/types`).toBe(true);
      }
    }
  });

  test('no props-driven leaf reaches for data or globals it was not handed', () => {
    const banned = [
      [/\bfetch\s*\(/, 'fetch()'],
      [/\bXMLHttpRequest\b/, 'XMLHttpRequest'],
      [/\blocalStorage\b/, 'localStorage'],
      [/\bsessionStorage\b/, 'sessionStorage'],
      [/\bnew Audio\s*\(/, 'new Audio() — audio playback is the store\'s job'],
      [/\bimport\s*\(/, 'dynamic import()'],
      [/\.json['"]/, 'a .json import'],
    ] as const;
    for (const { name, text } of files.filter(f => LEAVES.includes(f.name))) {
      for (const [re, label] of banned) {
        expect(re.test(text), `${name} uses ${label}`).toBe(false);
      }
    }
  });

  test('the shell is the only place that owns an audio element', () => {
    const owners = files.filter(f => /new Audio\s*\(/.test(f.text)).map(f => f.name);
    expect(owners).toEqual([SHELL]);
  });

  test('every component default-exports a function', () => {
    for (const c of COMPONENTS.filter(c => c.endsWith('.tsx'))) {
      const text = files.find(f => f.name === c)!.text;
      expect(text, `${c} has no default export`).toMatch(/export default function \w+/);
    }
  });

  test('SpotifyEmbed keeps loading="lazy" off the iframe (verified to break the carousel)', () => {
    const text = files.find(f => f.name === 'SpotifyEmbed.tsx')!.text;
    expect(text).toContain('open.spotify.com/embed/playlist/');
    // Strip comments first — the file documents the ban in prose, which is not
    // the same as shipping the attribute.
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/loading=["{]/);
  });
});
