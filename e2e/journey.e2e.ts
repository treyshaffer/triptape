import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  addCity,
  blockThirdParty,
  collectConsoleErrors,
  genreTags,
  searchBox,
  startTrip,
  stubPreviewAudio,
  typeQuery,
} from './helpers';

/**
 * The deep browser pass: the things jsdom structurally cannot check.
 *
 * jsdom has no layout, no scrolling and no media pipeline, so the unit suite
 * can only assert index bookkeeping for the carousel and callback wiring for
 * playback. Everything here is about real scroll positions, real focus order,
 * and real event sequencing under fast input.
 */

test.beforeEach(async ({ page }) => {
  await blockThirdParty(page);
  await stubPreviewAudio(page);
});

const legs = (page: Page) => page.getByRole('region', { name: /^Leg \d+/ });

/** The horizontal scroller the legs live in. */
const track = (page: Page) => page.getByRole('group', { name: 'Trip legs' });

async function buildTrip(page: Page, cities: string[]) {
  await page.goto('/');
  for (const c of cities) await addCity(page, c);
  await startTrip(page);
  await expect(legs(page).first()).toBeVisible();
}

// ---------------------------------------------------------------- carousel --
// The carousel regressed once already (main had a scrollIntoView version that
// leaves the dots dead on a snap-mandatory scroller). Only a real browser can
// tell whether the track actually moved.

test('the next/prev arrows really scroll the track, not just the indicator', async ({ page }) => {
  await buildTrip(page, ['paris', 'amsterdam', 'berlin']);
  const t = track(page);

  const at = () => t.evaluate((el: HTMLElement) => el.scrollLeft);
  expect(await at()).toBe(0);

  await page.getByRole('button', { name: 'Next city' }).click();
  await expect
    .poll(at, { message: 'Next city did not move the track', timeout: 8000 })
    .toBeGreaterThan(0);
  const afterFirst = await at();

  await page.getByRole('button', { name: 'Next city' }).click();
  await expect.poll(at, { timeout: 8000 }).toBeGreaterThan(afterFirst);

  await page.getByRole('button', { name: 'Previous city' }).click();
  await expect.poll(at, { timeout: 8000 }).toBeLessThan(afterFirst + 1);
});

test('the dots jump straight to a leg and stay in sync with the scroll', async ({ page }) => {
  await buildTrip(page, ['paris', 'amsterdam', 'berlin']);
  const t = track(page);

  await page.getByRole('button', { name: 'Go to leg 3: Berlin' }).click();
  await expect
    .poll(() => t.evaluate((el: HTMLElement) => el.scrollLeft), {
      message: 'dot nav did not scroll the track',
      timeout: 8000,
    })
    .toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: 'Go to leg 3: Berlin' })).toHaveAttribute(
    'aria-current',
    'true',
  );

  // Scrolling by hand must drive the indicator back the other way.
  await t.evaluate((el: HTMLElement) => el.scrollTo({ left: 0 }));
  await expect(page.getByRole('button', { name: 'Go to leg 1: Paris' })).toHaveAttribute(
    'aria-current',
    'true',
  );
});

test('arrow keys move the carousel once it has focus', async ({ page }) => {
  await buildTrip(page, ['paris', 'amsterdam']);
  const t = track(page);
  await t.focus();

  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => t.evaluate((el: HTMLElement) => el.scrollLeft), {
      message: 'ArrowRight did not scroll the track',
      timeout: 8000,
    })
    .toBeGreaterThan(0);

  await page.keyboard.press('ArrowLeft');
  // Smooth scrolling is animated, so poll rather than sample once.
  await expect
    .poll(() => t.evaluate((el: HTMLElement) => el.scrollLeft), { timeout: 8000 })
    .toBeLessThan(5);
});

test('the arrows are correctly bounded at both ends', async ({ page }) => {
  await buildTrip(page, ['paris', 'berlin']);
  await expect(page.getByRole('button', { name: 'Previous city' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Next city' })).toBeEnabled();

  await page.getByRole('button', { name: 'Next city' }).click();
  await expect(page.getByRole('button', { name: 'Next city' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Previous city' })).toBeEnabled();
});

// ---------------------------------------------------------------- playback --
// Not testing that sound comes out (Chrome defers media in background tabs).
// Testing the invariant that matters: ONE thing plays at a time.

test('single global playback — starting a second preview replaces the first', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await buildTrip(page, ['paris']);

  // Resolve both names FIRST: clicking one flips its label from "Play X" to
  // "Stop X", which re-indexes any positional locator underneath you.
  const names = await page.getByRole('button', { name: /^Play / }).evaluateAll(els =>
    els.slice(0, 2).map(e => e.getAttribute('aria-label')!),
  );
  expect(names).toHaveLength(2);
  const [a, b] = names;

  await page.getByRole('button', { name: a }).click();
  await expect(page.getByRole('button', { name: a.replace('Play', 'Stop') })).toBeVisible();

  await page.getByRole('button', { name: b }).click();
  await expect(page.getByRole('button', { name: b.replace('Play', 'Stop') })).toBeVisible();
  // Two "Stop" transports would mean two things playing at once.
  await expect(page.getByRole('button', { name: /^Stop / })).toHaveCount(1);

  expect(errors).toEqual([]);
});

test('a preview can be stopped from the transport bar and from its own row', async ({ page }) => {
  await buildTrip(page, ['paris']);
  const row = page.getByRole('button', { name: /^Play / }).first();
  const name = (await row.getAttribute('aria-label'))!;

  await row.click();
  await expect(page.getByRole('button', { name: name.replace('Play', 'Stop') })).toBeVisible();
  await page.getByRole('button', { name: name.replace('Play', 'Stop') }).click();
  await expect(page.getByRole('button', { name: /^Stop / })).toHaveCount(0);

  await row.click();
  await expect(page.getByRole('button', { name: /^Stop / })).toHaveCount(1);
  await page.getByRole('button', { name: /^Stop$/ }).first().click();
  await expect(page.getByRole('button', { name: /^Stop / })).toHaveCount(0);
});

test('play-all starts the city mix and leaves exactly one row sounding', async ({ page }) => {
  await buildTrip(page, ['paris']);
  await page.getByRole('button', { name: /^▶?\s*Play$/ }).first().click();
  await expect(page.getByRole('button', { name: /^Stop / })).toHaveCount(1);
});

// ----------------------------------------------------------------- keyboard --

test('the whole plan step is reachable by keyboard alone', async ({ page }) => {
  await page.goto('/');
  const box = searchBox(page);
  await box.focus();
  await page.keyboard.type('berl');

  await expect(page.getByRole('option').first()).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');

  // Something got added, and focus stayed in the box for the next city.
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(1);
  await expect(box).toBeFocused();
  await expect(box).toHaveValue('');
});

test('Escape closes the suggestion list without losing the typed query', async ({ page }) => {
  await page.goto('/');
  const box = await typeQuery(page, 'berlin');
  await expect(page.getByRole('option').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(box).toHaveValue('berlin');
});

test('Backspace on an empty box removes the last leg', async ({ page }) => {
  await page.goto('/');
  await addCity(page, 'paris');
  await addCity(page, 'berlin');
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(2);

  await searchBox(page).focus();
  await page.keyboard.press('Backspace');
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(1);
});

// -------------------------------------------------------------- robustness --

test('fast repeated input does not desync the suggestions', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  const box = searchBox(page);
  await box.focus();

  for (const q of ['par', 'amst', 'berl', 'tok', 'par']) {
    await box.fill(q);
  }
  await expect(page.getByRole('option').first()).toBeVisible();

  // Whatever is showing must match what is actually in the box.
  const value = await box.inputValue();
  for (const text of await page.getByRole('option').allInnerTexts()) {
    expect(text.toLowerCase()).toContain(value.toLowerCase());
  }
  expect(errors).toEqual([]);
});

test('hammering a preview toggle leaves a consistent state', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await buildTrip(page, ['paris']);

  // Pin to ONE physical button. Its aria-label flips between "Play X" and
  // "Stop X", so match on the suffix — a `^Play` locator silently re-resolves
  // to a different row after the first click and hammers six different rows.
  const name = (await page
    .getByRole('button', { name: /^Play / })
    .first()
    .getAttribute('aria-label'))!.replace(/^Play /, '');
  const toggle = page.locator(`button[aria-label$="${name}"]`).first();

  for (let i = 0; i < 6; i++) {
    await toggle.click();
    await page.waitForTimeout(60);
  }

  // An even number of clicks on one toggle => back to stopped...
  await expect(toggle).toHaveAttribute('aria-label', `Play ${name}`);
  // ...and nothing else may have started in the meantime.
  await expect(page.getByRole('button', { name: /^Stop / })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('opening and closing the drawer repeatedly stays clean', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await buildTrip(page, ['paris']);

  for (let i = 0; i < 3; i++) {
    await genreTags(page).nth(i).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await expect(page.getByRole('heading', { name: /the sound of/i }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('a reload returns to a usable app', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await buildTrip(page, ['paris', 'berlin']);
  await page.reload();
  await expect(searchBox(page)).toBeVisible();
  expect(errors, `errors after reload:\n${errors.join('\n')}`).toEqual([]);
});

// ------------------------------------------------------------------- edges --

test('a one-genre city renders a real card, not a broken one', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  await typeQuery(page, 'london');

  // london-ontario charts exactly one genre.
  const options = page.getByRole('option');
  const count = await options.count();
  let picked = false;
  for (let i = 0; i < count; i++) {
    if ((await options.nth(i).innerText()).includes('Canada')) {
      await options.nth(i).click();
      picked = true;
      break;
    }
  }
  test.skip(!picked, 'london-ontario not in this dataset');

  await startTrip(page);
  await expect(page.getByRole('heading', { name: /the sound of/i }).first()).toBeVisible();
  await expect(page.getByText(/no playlist for/i)).toHaveCount(0);
  expect(await genreTags(page).count()).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('a long trip renders every leg and stays navigable', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  for (const c of ['paris', 'amsterdam', 'berlin', 'london', 'tokyo', 'lisbon']) {
    await addCity(page, c);
  }
  await startTrip(page);

  const n = await legs(page).count();
  expect(n).toBe(6);
  await page.getByRole('button', { name: /^Go to leg 6/ }).click();
  await expect(page.getByRole('button', { name: 'Next city' })).toBeDisabled();
  expect(errors).toEqual([]);
});

test('removing every city returns to the empty plan state', async ({ page }) => {
  await page.goto('/');
  await addCity(page, 'paris');
  await addCity(page, 'berlin');

  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: /^Remove / }).first().click({ force: true });
  }
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(0);
  await expect(searchBox(page)).toBeVisible();
});

/**
 * Demo insurance of a different kind: preview urls are real Spotify CDN links
 * and they do expire. A dead url is not a crash — the player just skips it —
 * so a trip can go completely silent with nothing in the console to show for it.
 */
test('the preview urls behind the demo trip are actually alive', async ({ page, request }) => {
  await buildTrip(page, ['paris', 'amsterdam', 'berlin']);

  const urls: string[] = [];
  for (const leg of await legs(page).all()) {
    const found = await leg.evaluate(() => {
      // The urls are not in the DOM; read them off the player's own state by
      // clicking is too slow, so sample the data the page was built from.
      return null;
    });
    if (found) urls.push(found);
  }

  // Fall back to sampling the shipped data directly — same urls the UI uses.
  const sampled: string[] = await page.evaluate(async () => {
    const res = await fetch('/data/cities.json');
    const cities = await res.json();
    const pick = ['paris', 'amsterdam', 'berlin'];
    return cities
      .filter((c: { slug: string }) => pick.includes(c.slug))
      .flatMap((c: { genres: { previewUrl: string | null }[] }) =>
        c.genres.slice(0, 3).map(g => g.previewUrl),
      )
      .filter(Boolean);
  });

  expect(sampled.length, 'no preview urls found for the demo cities').toBeGreaterThan(0);

  const dead: string[] = [];
  for (const url of sampled.slice(0, 9)) {
    const res = await request.get(url, { failOnStatusCode: false, timeout: 8000 }).catch(() => null);
    if (!res || res.status() >= 400) dead.push(`${res?.status() ?? 'ERR'} ${url}`);
  }
  expect(dead, `dead preview urls on the demo trip:\n${dead.join('\n')}`).toEqual([]);
});
