import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries } from '../test/fixtures';
import { AlgorithmPage } from './AlgorithmPage';

function renderAt(address: string) {
  const router = createMemoryRouter(
    [
      { path: '/algorithms/:caseId', element: <AlgorithmPage /> },
      { path: '*', element: null },
    ],
    { initialEntries: [address] },
  );
  renderWithQueries(<RouterProvider router={router} />);
  return router;
}

const stubMedia = (matching: string) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes(matching),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

const link = (name: string) => screen.getByRole('link', { name });
const cube = () => screen.getByRole('img');
/** The arrows lie on the cube beside its pieces. */
const hasArrows = () => cube().querySelector(':scope > path[fill="#0b0c0e"]') !== null;

describe('AlgorithmPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shows a case of PLL with its moves and how to spot it', () => {
    renderAt('/algorithms/pll-t');

    expect(screen.getByRole('heading', { level: 1, name: 'T' })).toBeVisible();
    expect(screen.getByText('Two corners and two edges swap')).toBeVisible();
    expect(cube()).toHaveAccessibleName('T before its moves');
    expect(hasArrows()).toBe(true);
    expect(screen.getByText('Learn it in these four groups. Fourteen moves in all.')).toBeVisible();
    expect(screen.getByText('From the back')).toBeVisible();
    expect(screen.getByText(/sit on the left side/)).toBeVisible();
    expect(screen.getByText(/T undoes itself/)).toBeVisible();
    expect(document.title).toBe('T (PLL) · Cubiland');
  });

  it('leads to the list, to the neighbours and to the others of the group', () => {
    renderAt('/algorithms/pll-t');

    expect(link('PLL')).toHaveAttribute('href', '/algorithms');
    expect(link('Previous: E')).toHaveAttribute('href', '/algorithms/pll-e');
    expect(link('Next: F')).toHaveAttribute('href', '/algorithms/pll-f');
    const others = screen.getByRole('heading', { name: 'Others with two neighbouring corners' });
    expect(
      within(others.parentElement!)
        .getAllByRole('link')
        .map((other) => other.textContent),
    ).toEqual(['F', 'Ja', 'Jb', 'Ra', 'Rb']);
  });

  it('leads to the drill with the case', () => {
    renderAt('/algorithms/oll-27');
    expect(link('Practise OLL 27')).toHaveAttribute('href', '/practice/one-algorithm?case=oll-27');
  });

  it('keeps the search of the list on the way through the cases', async () => {
    renderAt('/algorithms/oll-33?q=T');
    expect(link('OLL')).toHaveAttribute('href', '/algorithms/oll?q=T&case=oll-33');

    await userEvent.click(link('Next: OLL 45'));

    expect(screen.getByRole('heading', { level: 1, name: 'OLL 45' })).toBeVisible();
    expect(link('OLL')).toHaveAttribute('href', '/algorithms/oll?q=T&case=oll-45');
  });

  it('gives the moves that set up a case which does not undo itself', () => {
    renderAt('/algorithms/oll-27');

    expect(screen.getByText('Also called Sune')).toBeVisible();
    expect(screen.getByText(/do the moves backwards/).nextElementSibling).toHaveTextContent(
      "R U2 R' U' R U' R'",
    );
    expect(hasArrows()).toBe(false);
  });

  it.each([
    ['pll-ua', 'Previous', 'Next: Ub'],
    ['pll-nb', 'Next', 'Previous: Na'],
  ])('ends the list at %s', (id, missing, other) => {
    renderAt(`/algorithms/${id}`);

    expect(screen.queryByRole('link', { name: new RegExp(missing) })).not.toBeInTheDocument();
    expect(link(other)).toBeVisible();
  });

  it('watches the moves to the end, and once more', () => {
    // Without turning, each move stands still for a moment.
    stubMedia('prefers-reduced-motion');
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    renderAt('/algorithms/pll-ua');
    const button = (name: string) => screen.getByRole('button', { name });
    const marked = () =>
      [...document.querySelectorAll('[class*=current]')].map((move) => move.textContent?.trim());

    act(() => button('Watch the moves').click());
    act(() => vi.advanceTimersByTime(100));
    expect(marked()).toEqual(['M2']);
    expect(hasArrows()).toBe(false);
    expect(cube()).toHaveAccessibleName('Ua while its moves are done');

    act(() => vi.advanceTimersByTime(1500));
    expect(marked()).toEqual(['U']);

    act(() => button('Pause').click());
    act(() => vi.advanceTimersByTime(5000));
    expect(marked()).toEqual(['U']);

    act(() => button('Watch the moves').click());
    act(() => vi.advanceTimersByTime(20_000));
    expect(marked()).toEqual(['M2']);
    expect(button('Watch the moves')).toBeVisible();

    act(() => button('Watch the moves').click());
    act(() => vi.advanceTimersByTime(100));
    expect(button('Pause')).toBeVisible();
    expect(marked()).toEqual(['M2']);
  });

  it('shows less on a phone', () => {
    stubMedia('max-width');
    renderAt('/algorithms/pll-t');

    expect(screen.getByRole('button', { name: 'Watch' })).toBeVisible();
    expect(screen.queryByText('From the back')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Others/ })).not.toBeInTheDocument();
    // The way back stands in the top bar.
    expect(screen.queryByRole('link', { name: 'PLL' })).not.toBeInTheDocument();
  });

  it('says when a case does not exist', () => {
    renderAt('/algorithms/pll-q');

    expect(screen.getByRole('heading', { name: 'There is no such case' })).toBeVisible();
    expect(link('See all algorithms')).toHaveAttribute('href', '/algorithms');
  });
});
