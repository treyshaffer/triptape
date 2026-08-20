import type { Page, Locator } from '@playwright/test';

/**
 * The UI is being rebuilt while these run, so nothing here selects on classes,
 * copy, or DOM shape. Everything goes through roles and a couple of tolerant
 * fallbacks, and every helper says what it is looking for so a failure reads as
 * "the app no longer offers X" rather than "selector broke".
 */

/**
 * Block the Spotify *embed iframe* only.
 *
 * Deliberately NOT blocking the preview CDN (p.scdn.co): the player auto-skips
 * a preview whose audio fails to load, so aborting those requests silently
 * suppresses every "playing" state and makes playback look broken when it is
 * not. Learned the hard way — three playback tests failed against a healthy app.
 */
export async function blockThirdParty(page: Page) {
  await page.route('**://open.spotify.com/**', route => route.abort());
}

/**
 * Serve every 30s preview as a short silent WAV.
 *
 * Playback state is only entered once the audio element can actually play, so
 * tests that assert "this is now playing" are otherwise hostage to the real
 * Spotify CDN — they pass alone and fail under parallel load. This makes them
 * deterministic and offline-safe. Whether the real urls are alive is a separate,
 * explicit check ("the preview urls behind the demo trip are actually alive").
 */
export async function stubPreviewAudio(page: Page) {
  const body = silentWav();
  await page.route('**://*.scdn.co/**', route =>
    route.fulfill({ status: 200, contentType: 'audio/wav', body }),
  );
  await page.route('**://*.dzcdn.net/**', route =>
    route.fulfill({ status: 200, contentType: 'audio/wav', body }),
  );
}

/**
 * 30s of 8kHz mono silence — deliberately the length of a real preview.
 *
 * A short clip is worse than useless here: it fires `ended` almost immediately,
 * the player auto-advances to the next track, and any assertion about what is
 * currently playing races the auto-advance.
 */
function silentWav(): Buffer {
  const samples = 8000 * 30;
  const buf = Buffer.alloc(44 + samples);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(8000, 24);
  buf.writeUInt32LE(8000, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34); // 8-bit
  buf.write('data', 36);
  buf.writeUInt32LE(samples, 40);
  buf.fill(128, 44); // 8-bit PCM silence is 0x80
  return buf;
}

/** Console errors worth failing on — ignores the noise we deliberately cause. */
export function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/open\.spotify\.com|scdn\.co|ERR_(FAILED|BLOCKED|ABORTED)|net::/i.test(t)) return;
    errors.push(t);
  });
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  return errors;
}

/** The city search box, whatever it is called this hour. */
export function searchBox(page: Page): Locator {
  return page
    .getByRole('combobox')
    .or(page.getByPlaceholder(/city/i))
    .or(page.getByRole('textbox'))
    .first();
}

/** Type into the search box, waiting for the app's async data load first. */
export async function typeQuery(page: Page, query: string) {
  const box = searchBox(page);
  await box.waitFor({ state: 'visible' });
  await box.fill('');
  await box.fill(query);
  // React re-renders the listbox from the input event; give it a frame.
  await page.waitForTimeout(50);
  return box;
}

/** Type a city and take the first suggestion. Returns the option's text. */
export async function addCity(page: Page, query: string): Promise<string> {
  await typeQuery(page, query);
  const option = page.getByRole('option').first();
  await option.waitFor({ state: 'visible' });
  const text = (await option.textContent())?.trim() ?? '';
  await option.click();
  return text;
}

/**
 * Move from planning to the trip. Some builds gate this behind a Go button and
 * some render the trip as you type, so a missing button is not a failure.
 */
export async function startTrip(page: Page) {
  const go = page
    .getByRole('button', { name: /^(go|listen|hear|start|build|see the trip)\b/i })
    .first();
  if (await go.isVisible().catch(() => false)) await go.click();
  await page.waitForTimeout(300);
}

/**
 * The genre tags on a city card.
 *
 * Anchored on `aria-pressed` rather than on copy or an aria-label: the tag has
 * been a play toggle, then a select toggle, then both, and its accessible name
 * has been "Play a preview of X", then just "X". `aria-pressed` is the one thing
 * a selectable tag has to keep, whatever it is called next.
 */
export function genreTags(page: Page): Locator {
  // Scoped to a leg, not page-wide: the Taste Lens controls are also
  // aria-pressed buttons, so an unscoped query picks a lens instead of a tag.
  return page
    .getByRole('region', { name: /^Leg \d+/ })
    .first()
    .locator('button[aria-pressed]');
}

/** Any control that looks like a play/stop transport, however it is labelled. */
export function transportControls(page: Page): Locator {
  return page.getByRole('button', { name: /\b(play|stop|pause|preview)\b/i });
}
