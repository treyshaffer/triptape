import type { GenreInfo } from './types';

/**
 * Taste Lens taxonomy: every one of the 6,291 everynoise genres gets exactly
 * one of 8 super-genres, with NO external taxonomy:
 *
 *  1. A keyword pass labels the obvious ones from their names ("german techno"
 *     -> electronic). Supers are checked in a fixed order so specific keywords
 *     beat greedy ones ("pop punk" hits rock's 'punk' before pop's 'pop').
 *  2. The rest are labeled by k-nearest-neighbor majority vote (k=7) over the
 *     everynoise 2D similarity embedding, using the keyword-labeled genres as
 *     the training set — "chanson" sits among French pop/folk on the map, so
 *     that's what it becomes.
 *
 * Demo talking point: keyword-seeded kNN label propagation over the similarity
 * embedding = an ontology bootstrapped entirely from the data itself.
 */

export interface SuperGenre {
  id: string;
  label: string;
  keywords: string[];
}

/** Order matters: earlier supers win keyword ties (specific beats greedy). */
export const SUPER_GENRES: SuperGenre[] = [
  { id: 'rnb', label: 'R&B & Soul', keywords: ['r&b', 'soul', 'funk', 'disco', 'motown', 'new jack', 'quiet storm'] },
  { id: 'hiphop', label: 'Hip-Hop', keywords: ['hip hop', 'rap', 'drill', 'trap', 'grime', 'phonk', 'boom bap', 'crunk'] },
  { id: 'jazz', label: 'Jazz & Classical', keywords: ['jazz', 'blues', 'classical', 'orchestra', 'opera', 'choir', 'baroque', 'piano', 'symphony', 'bebop', 'swing', 'chamber'] },
  { id: 'rock', label: 'Rock & Metal', keywords: ['rock', 'metal', 'punk', 'grunge', 'emo', 'hardcore', 'shoegaze', 'garage rock'] },
  { id: 'electronic', label: 'Electronic', keywords: ['techno', 'house', 'edm', 'electro', 'trance', 'dubstep', 'drum and bass', 'dnb', 'rave', 'hardstyle', 'synth', 'idm', 'bass music', 'breakbeat', 'jungle', 'ambient'] },
  { id: 'folk', label: 'Folk & Country', keywords: ['folk', 'country', 'americana', 'bluegrass', 'singer-songwriter', 'acoustic'] },
  { id: 'world', label: 'Global Roots', keywords: ['reggae', 'dancehall', 'afro', 'latin', 'cumbia', 'salsa', 'samba', 'bossa', 'tropical', 'celtic', 'flamenco', 'tango', 'highlife', 'soca'] },
  { id: 'pop', label: 'Pop', keywords: ['pop', 'idol', 'boy band', 'girl group', 'schlager'] },
];

/**
 * Label every genre slug with a super-genre id. Deterministic: keyword pass in
 * declared order, then kNN with (distance, slug) tie-breaks and nearest-first
 * vote resolution.
 */
export function classifySuperGenres(genres: Record<string, GenreInfo>, k = 7): Record<string, string> {
  const supers: Record<string, string> = {};

  // Pass 1: keywords on names.
  const labeled: Array<{ x: number; y: number; superId: string }> = [];
  const pending: string[] = [];
  for (const [slug, g] of Object.entries(genres)) {
    const name = g.name.toLowerCase();
    const hit = SUPER_GENRES.find(s => s.keywords.some(kw => name.includes(kw)));
    if (hit) {
      supers[slug] = hit.id;
      labeled.push({ x: g.x, y: g.y, superId: hit.id });
    } else pending.push(slug);
  }

  // Pass 2: kNN majority vote over the embedding, trained on pass 1.
  // Single-pass top-k selection (not a full sort) — this runs at app startup
  // over ~2k unlabeled x ~4k labeled genres, and a sort per genre costs ~2s.
  for (const slug of pending) {
    const g = genres[slug];
    const nearest: Array<{ d: number; superId: string }> = [];
    for (const l of labeled) {
      const d = (l.x - g.x) ** 2 + (l.y - g.y) ** 2;
      if (nearest.length === k && d >= nearest[k - 1].d) continue;
      let j = nearest.length;
      while (j > 0 && nearest[j - 1].d > d) j--;
      nearest.splice(j, 0, { d, superId: l.superId });
      if (nearest.length > k) nearest.pop();
    }
    const votes = new Map<string, number>();
    for (const n of nearest) votes.set(n.superId, (votes.get(n.superId) ?? 0) + 1);
    let winner = nearest[0]?.superId ?? SUPER_GENRES[0].id;
    let best = 0;
    // Nearest-first iteration makes ties resolve toward the closest neighbor.
    for (const n of nearest) {
      const v = votes.get(n.superId)!;
      if (v > best) { best = v; winner = n.superId; }
    }
    supers[slug] = winner;
  }
  return supers;
}

/** Embedding positions of every genre classified into a selected super. */
export function lensMembers(
  lens: string[],
  supers: Record<string, string>,
  genres: Record<string, GenreInfo>,
): Array<{ x: number; y: number }> {
  const chosen = new Set(lens);
  const out: Array<{ x: number; y: number }> = [];
  for (const [slug, g] of Object.entries(genres)) if (chosen.has(supers[slug])) out.push({ x: g.x, y: g.y });
  return out;
}

/**
 * How far a genre sits from the chosen taste: 0 if it IS in a selected super,
 * else Euclidean distance to the nearest genre that is. Pass `members`
 * (from lensMembers) at real call sites — precompute once, not per genre.
 */
export function lensDistance(
  slug: string,
  lens: string[],
  supers: Record<string, string>,
  genres: Record<string, GenreInfo>,
  members: Array<{ x: number; y: number }> = lensMembers(lens, supers, genres),
): number {
  if (lens.includes(supers[slug])) return 0;
  const g = genres[slug];
  if (!g || members.length === 0) return Infinity;
  let best = Infinity;
  for (const m of members) {
    const d = (m.x - g.x) ** 2 + (m.y - g.y) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
