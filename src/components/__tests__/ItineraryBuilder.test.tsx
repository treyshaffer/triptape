// @vitest-environment jsdom
import { afterEach, describe, test, expect, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ItineraryBuilder from '../ItineraryBuilder';
import { itineraryCities } from './fixtures';

afterEach(cleanup);

function renderBuilder(legs: string[] = []) {
  const onChange = vi.fn();
  const view = render(
    <ItineraryBuilder cities={itineraryCities} legs={legs} onChange={onChange} />,
  );
  return { onChange, view, input: screen.getByRole('combobox') };
}

describe('ItineraryBuilder', () => {
  test('typing filters the suggestions to matching cities', async () => {
    const user = userEvent.setup();
    const { input } = renderBuilder();
    expect(screen.queryByRole('listbox')).toBeNull();

    await user.type(input, 'amst');
    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(options.length).toBeGreaterThan(0);
    expect(options.length).toBeLessThanOrEqual(8);
    expect(options[0].textContent).toContain('Amsterdam');
    for (const o of options) {
      expect(o.textContent!.toLowerCase()).toContain('amst');
    }
  });

  test('name-prefix matches outrank substring matches', async () => {
    const user = userEvent.setup();
    const { input } = renderBuilder();
    await user.type(input, 'lond');
    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    // london-england has 165 genres, so it wins the richness tiebreak too.
    expect(options[0].textContent).toContain('London');
  });

  test('a query that matches nothing shows the empty message, not a crash', async () => {
    const user = userEvent.setup();
    const { input } = renderBuilder();
    await user.type(input, 'zzzznotacity');
    expect(screen.getByText(/No city matches/)).toBeTruthy();
    expect(within(screen.getByRole('listbox')).queryAllByRole('option')).toHaveLength(0);
  });

  test('selecting a suggestion appends its slug via onChange', async () => {
    const user = userEvent.setup();
    const { input, onChange } = renderBuilder(['paris']);
    await user.type(input, 'amsterdam');
    await user.click(within(screen.getByRole('listbox')).getAllByRole('option')[0]);
    expect(onChange).toHaveBeenCalledWith(['paris', 'amsterdam']);
  });

  test('Enter selects the highlighted suggestion', async () => {
    const user = userEvent.setup();
    const { input, onChange } = renderBuilder([]);
    await user.type(input, 'berlin{Enter}');
    expect(onChange).toHaveBeenCalledWith(['berlin']);
  });

  test('removing a leg fires onChange without it', async () => {
    const user = userEvent.setup();
    const { onChange } = renderBuilder(['paris', 'amsterdam', 'berlin']);
    await user.click(screen.getByRole('button', { name: 'Remove Amsterdam' }));
    expect(onChange).toHaveBeenCalledWith(['paris', 'berlin']);
  });

  test('reordering a leg fires onChange with the swap', async () => {
    const user = userEvent.setup();
    const { onChange } = renderBuilder(['paris', 'amsterdam', 'berlin']);
    await user.click(screen.getByRole('button', { name: 'Move Berlin earlier' }));
    expect(onChange).toHaveBeenCalledWith(['paris', 'berlin', 'amsterdam']);
  });

  test('move buttons are disabled at the ends of the trip', () => {
    renderBuilder(['paris', 'amsterdam']);
    expect(
      screen.getByRole('button', { name: 'Move Paris earlier' }).hasAttribute('disabled'),
    ).toBe(true);
    expect(
      screen.getByRole('button', { name: 'Move Amsterdam later' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  test('Clear all empties the itinerary', async () => {
    const user = userEvent.setup();
    const { onChange } = renderBuilder(['paris']);
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  test('empty itinerary offers the Paris → Amsterdam → Berlin suggestion', async () => {
    const user = userEvent.setup();
    const { onChange } = renderBuilder([]);
    const suggest = screen.getByRole('button', { name: /Paris → Amsterdam → Berlin/ });
    await user.click(suggest);
    expect(onChange).toHaveBeenCalledWith(['paris', 'amsterdam', 'berlin']);
  });

  test('a leg whose slug is not in the city list still renders (falls back to the slug)', () => {
    renderBuilder(['paris', 'atlantis']);
    expect(screen.getByText('atlantis')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove atlantis' })).toBeTruthy();
  });
});
