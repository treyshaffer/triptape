// @vitest-environment jsdom
import { afterEach, beforeAll, describe, test, expect } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TripCarousel from '../TripCarousel';

afterEach(cleanup);

// jsdom implements no scrolling at all: Element.scrollTo is undefined and
// scrollLeft/clientWidth are always 0. Stubbing it keeps these tests about the
// component's index bookkeeping (dots, arrow bounds, clamping), which is the part
// that can actually regress — the real scroll behaviour stays a human check.
beforeAll(() => {
  Element.prototype.scrollTo = function scrollTo() {};
});

const LABELS = [
  { city: 'Paris', country: 'France' },
  { city: 'Amsterdam', country: 'Netherlands' },
  { city: 'Berlin', country: 'Germany' },
];

function legs(n: number) {
  return Array.from({ length: n }, (_, i) => <p key={i}>leg body {i + 1}</p>);
}

describe('TripCarousel', () => {
  test('renders one labelled section per leg', () => {
    render(<TripCarousel legLabels={LABELS}>{legs(3)}</TripCarousel>);
    for (const [i, l] of LABELS.entries()) {
      expect(screen.getByRole('region', { name: `Leg ${i + 1}: ${l.city}` })).toBeTruthy();
    }
    expect(screen.getByText('leg body 3')).toBeTruthy();
    expect(screen.getByText('01 / 03')).toBeTruthy();
  });

  test('nav dots move the active leg, and the arrows bound at the ends', async () => {
    const user = userEvent.setup();
    render(<TripCarousel legLabels={LABELS}>{legs(3)}</TripCarousel>);

    expect(screen.getByRole('button', { name: 'Previous city' }).hasAttribute('disabled')).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Go to leg 3: Berlin' }));
    expect(screen.getByText('03 / 03')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next city' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Previous city' }).hasAttribute('disabled')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Previous city' }));
    expect(screen.getByText('02 / 03')).toBeTruthy();
  });

  test('arrow keys move between legs', async () => {
    const user = userEvent.setup();
    render(<TripCarousel legLabels={LABELS}>{legs(3)}</TripCarousel>);
    const track = screen.getByRole('group', { name: 'Trip legs' });
    track.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('02 / 03')).toBeTruthy();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByText('01 / 03')).toBeTruthy();
  });

  test('renders nothing for an empty trip', () => {
    const { container } = render(<TripCarousel legLabels={[]}>{[]}</TripCarousel>);
    expect(container.firstChild).toBeNull();
  });

  test('a single leg renders with both arrows disabled', () => {
    render(<TripCarousel legLabels={[LABELS[0]]}>{legs(1)}</TripCarousel>);
    expect(screen.getByRole('button', { name: 'Previous city' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Next city' }).hasAttribute('disabled')).toBe(true);
  });

  test('more legs than labels still renders (labels are best-effort)', () => {
    render(<TripCarousel legLabels={[LABELS[0]]}>{legs(3)}</TripCarousel>);
    expect(screen.getByText('leg body 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Go to leg 3' })).toBeTruthy();
  });

  test('dropping to fewer legs clamps the active index instead of going blank', () => {
    const { rerender } = render(<TripCarousel legLabels={LABELS}>{legs(3)}</TripCarousel>);
    rerender(<TripCarousel legLabels={[LABELS[0]]}>{legs(1)}</TripCarousel>);
    expect(screen.getByText('01 / 01')).toBeTruthy();
  });
});
