import type { Page, Locator } from '@playwright/test';

/**
 * The UI is being rebuilt while these run, so nothing here selects on classes,
 * copy, or DOM shape. Everything goes through roles and a couple of tolerant
 * fallbacks, and every helper says what it is looking for so a failure reads as
 * "the app no longer offers X" rather than "selector broke".
 */

/** Cut the noise from the Spotify embed: never loaded, never asserted on. */
export async function blockThirdParty(page: Page) {
  await page.route('**://open.spotify.com/**', route => route.abort());
  await page.route('**://*.scdn.co/**', route => route.abort());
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
  const go = page.getByRole('button', { name: /^(go|start|build|see the trip)\b/i }).first();
  if (await go.isVisible().catch(() => false)) await go.click();
  await page.waitForTimeout(300);
}

/** Every genre tag / pill that offers a preview, by its accessible name. */
export function previewToggles(page: Page): Locator {
  return page.getByRole('button', { name: /(play|stop).*(preview|30 second)/i });
}
