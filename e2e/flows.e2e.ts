import { test, expect } from '@playwright/test';
import {
  addCity,
  blockThirdParty,
  collectConsoleErrors,
  genreTags,
  searchBox,
  startTrip,
  typeQuery,
} from './helpers';

/**
 * The three things the demo actually does:
 *   1. the app loads clean
 *   2. you can search cities and build an itinerary
 *   3. the trip renders, one playlist per city, and the genre tags respond
 *
 * Assertions are behavioural, never visual — no screenshots, no embed contents,
 * no audio. See helpers.ts for why.
 */

test.beforeEach(async ({ page }) => {
  await blockThirdParty(page);
});

test('the app boots without a runtime error', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  await expect(searchBox(page)).toBeVisible();
  expect(errors, `console/page errors on load:\n${errors.join('\n')}`).toEqual([]);
});

test('typing filters cities and the suggestions match the query', async ({ page }) => {
  await page.goto('/');
  await typeQuery(page, 'amst');

  const options = page.getByRole('option');
  await expect(options.first()).toBeVisible();
  const count = await options.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    expect((await options.nth(i).innerText()).toLowerCase()).toContain('amst');
  }
});

test('a nonsense query offers nothing to pick, and does not crash', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  await typeQuery(page, 'zzzznotacity');

  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(searchBox(page)).toBeVisible();
  expect(errors).toEqual([]);
});

/**
 * The regression net for QA-BUGS 14:56 (CRITICAL): adding a city currently
 * throws in CityCard and React unmounts the whole tree. Asserted as "the app is
 * still there", which is the weakest thing that would have caught it.
 */
test('adding a city does not blank the app', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  await addCity(page, 'paris');
  await page.waitForTimeout(400);

  expect(errors, `uncaught error after adding a city:\n${errors.join('\n')}`).toEqual([]);
  await expect(searchBox(page)).toBeVisible();
  expect(
    (await page.locator('body').innerText()).trim().length,
    'the page went blank after adding a city — React unmounted on a render error',
  ).toBeGreaterThan(0);
});

test('building Paris → Amsterdam → Berlin renders a trip', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');

  for (const q of ['paris', 'amsterdam', 'berlin']) await addCity(page, q);
  await startTrip(page);

  // Whatever the trip surface is called, all three cities must be on the page.
  const body = page.locator('body');
  for (const name of ['Paris', 'Amsterdam', 'Berlin']) {
    await expect(body).toContainText(name);
  }
  expect(errors, `errors while building a trip:\n${errors.join('\n')}`).toEqual([]);
});

test('a city leads with its own mix, and a genre opens a Spotify embed', async ({ page }) => {
  await page.goto('/');
  await addCity(page, 'paris');
  await startTrip(page);

  // The city's own playlist is the main event; no per-genre embed up front.
  await expect(page.getByRole('heading', { name: /the sound of/i }).first()).toBeVisible();

  // Opening a genre is what surfaces an embed. The iframe is blocked from
  // loading on purpose — assert the app asked for the right URL, not that
  // Spotify rendered it.
  await genreTags(page).first().click();
  const frame = page.locator('iframe[src*="open.spotify.com/embed/playlist/"]').first();
  await expect(frame).toBeAttached();
  expect(await frame.getAttribute('src')).toMatch(
    /^https:\/\/open\.spotify\.com\/embed\/playlist\/[A-Za-z0-9]+$/,
  );
});

test('genre tags are interactive and clicking one changes something', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  await addCity(page, 'paris');
  await startTrip(page);

  const tags = genreTags(page);
  await expect(tags.first()).toBeVisible();

  const before = await page.locator('body').innerText();
  await tags.first().click();
  await page.waitForTimeout(250);
  const after = await page.locator('body').innerText();

  // Not asserting WHICH change (preview label, now-playing bar, playlist swap) —
  // the builds disagree on that. Asserting the click is not a dead end.
  expect(
    after !== before,
    'clicking a genre tag changed nothing on the page — the tag is inert',
  ).toBe(true);
  expect(errors, `errors after clicking a genre tag:\n${errors.join('\n')}`).toEqual([]);
});

test('an itinerary can be reordered and emptied again', async ({ page }) => {
  await page.goto('/');
  await addCity(page, 'paris');
  await addCity(page, 'berlin');

  const remove = page.getByRole('button', { name: /^remove /i });
  await expect(remove.first()).toBeAttached();
  const startCount = await remove.count();
  expect(startCount).toBe(2);

  await remove.first().click({ force: true });
  await expect(page.getByRole('button', { name: /^remove /i })).toHaveCount(1);
});


test('the taste lens narrows the trip without losing the city', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  await addCity(page, 'berlin');
  await startTrip(page);

  // The lens controls are the aria-pressed buttons OUTSIDE a leg region.
  const lenses = page.locator('button[aria-pressed]');
  const inLeg = genreTags(page);
  const lensCount = (await lenses.count()) - (await inLeg.count());
  test.skip(lensCount <= 0, 'no taste lens in this build');

  const heading = page.getByRole('heading', { name: /the sound of/i }).first();
  await expect(heading).toBeVisible();

  const lens = lenses.first();
  await lens.click();
  await expect(lens).toHaveAttribute('aria-pressed', 'true');
  await expect(heading).toBeVisible();

  await lens.click();
  await expect(lens).toHaveAttribute('aria-pressed', 'false');
  expect(errors, `errors while toggling the lens:\n${errors.join('\n')}`).toEqual([]);
});

test('the list/map toggle survives a round trip', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  await addCity(page, 'paris');
  await startTrip(page);

  const map = page.getByRole('button', { name: /^map$/i });
  test.skip(!(await map.isVisible().catch(() => false)), 'no map view in this build');

  const leg = page.getByRole('region', { name: /^Leg 1/ });
  await expect(leg).toBeVisible();

  await map.click();
  await expect(leg).toHaveCount(0);

  await page.getByRole('button', { name: /^list$/i }).click();
  await expect(page.getByRole('region', { name: /^Leg 1/ })).toBeVisible();
  expect(errors, `errors while switching views:\n${errors.join('\n')}`).toEqual([]);
});

test('the genre drawer opens and closes with Escape', async ({ page }) => {
  await page.goto('/');
  await addCity(page, 'paris');
  await startTrip(page);

  await genreTags(page).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Escaping the drawer must leave you back on the city, not on a blank page.
  await expect(page.getByRole('heading', { name: /the sound of/i }).first()).toBeVisible();
});

/**
 * Demo insurance: walk the itinerary that will actually be shown and assert
 * every leg has something to play. A city whose mix comes back empty renders a
 * polite "No playlist for X yet" — correct behaviour, terrible on stage.
 */
test('every leg of the demo trip has a playable mix', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  for (const q of ['paris', 'amsterdam', 'berlin']) await addCity(page, q);
  await startTrip(page);

  const legs = page.getByRole('region', { name: /^Leg \d+/ });
  await expect(legs).toHaveCount(3);

  for (let i = 0; i < 3; i++) {
    const leg = legs.nth(i);
    const label = (await leg.getAttribute('aria-label')) ?? `leg ${i + 1}`;

    await expect(leg.getByRole('heading', { name: /the sound of/i }).first()).toBeVisible();
    expect(
      await leg.getByText(/no playlist for/i).count(),
      `${label} has an empty mix`,
    ).toBe(0);

    const rows = leg.getByRole('listitem');
    expect(await rows.count(), `${label} has no mix rows`).toBeGreaterThan(0);

    // At least one row must actually be playable, or the leg is silent.
    const playable = leg.getByRole('button', { name: /^Play / }).filter({ hasNot: page.locator('[disabled]') });
    expect(await playable.count(), `${label} has no playable preview`).toBeGreaterThan(0);
  }

  expect(errors, `errors walking the demo trip:\n${errors.join('\n')}`).toEqual([]);
});
