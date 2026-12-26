import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { useVisitorChoices } from '../model/visitorChoices';
import { renderWithQueries, stubAlgorithmsApi, stubMedia } from '../test/fixtures';
import { AlgorithmPage } from './AlgorithmPage';
import { AlgorithmsPage } from './AlgorithmsPage';

const USUAL = "R U R' U' R' F R2 U' R' U' R U R' F'";
const OTHER = "R2 U R2 U' R2 U' D R2 U' R2 U R2 D'";

function renderAt(address: string) {
  const router = createMemoryRouter(
    [
      { path: '/algorithms', element: <AlgorithmsPage /> },
      { path: '/algorithms/:caseId', element: <AlgorithmPage /> },
    ],
    { initialEntries: [address] },
  );
  renderWithQueries(<RouterProvider router={router} />);
  return router;
}

const choice = async (name = 'T') =>
  within(await screen.findByRole('group', { name: `Your algorithm for ${name}` }));
/** The moves in their parts, without those of the other algorithms, which are not seen. */
const learningText = () => screen.getByText(/moves in all/, { ignore: '[aria-hidden="true"] *' });

/** The move that the cube has come to. */
const marked = () => document.querySelector('[class*=current]')?.textContent?.trim();

describe('algorithms that the user chooses', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => {
    setAuthState('anonymous');
    useVisitorChoices.setState({ choices: [] });
    vi.unstubAllGlobals();
  });

  it('shows and keeps the chosen one, and goes back to the usual one', async () => {
    const api = stubAlgorithmsApi();
    renderAt('/algorithms/pll-t');
    const ways = await choice();
    await waitFor(() => expect(ways.getByRole('radio', { name: USUAL })).toBeChecked());
    expect(learningText()).toHaveTextContent('Fourteen moves in all.');

    await userEvent.click(ways.getByRole('radio', { name: OTHER }));
    expect(ways.getByRole('radio', { name: OTHER })).toBeChecked();
    expect(learningText()).toHaveTextContent('Thirteen moves in all.');
    await waitFor(() => expect([...api.choices]).toEqual([['pll-t', OTHER]]));

    await userEvent.click(ways.getByRole('radio', { name: USUAL }));
    await waitFor(() => expect(api.choices.size).toBe(0));
    expect(learningText()).toHaveTextContent('Fourteen moves in all.');
  });

  it('begins anew when the cube stood at a move that the other one does not have', async () => {
    stubMedia('prefers-reduced-motion');
    stubAlgorithmsApi();
    renderAt('/algorithms/pll-t');
    const ways = await choice();
    await waitFor(() => expect(ways.getByRole('radio', { name: OTHER })).toBeEnabled());
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    act(() => screen.getByRole('button', { name: 'Watch the moves' }).click());
    act(() => vi.advanceTimersByTime(60_000));
    vi.useRealTimers();
    expect(marked()).toBe("F'");

    await userEvent.click(ways.getByRole('radio', { name: OTHER }));

    expect(learningText()).toHaveTextContent('Thirteen moves in all.');
    expect(marked()).toBeUndefined();
  });

  it('uses the chosen one in the list', async () => {
    stubAlgorithmsApi([], {}, { 'pll-t': OTHER });
    renderAt('/algorithms');

    expect(await screen.findByText(OTHER)).toBeInTheDocument();
    expect(screen.queryByText(USUAL)).not.toBeInTheDocument();
  });

  it('shows the usual one for moves that the case does not have any more', async () => {
    stubAlgorithmsApi([], {}, { 'pll-t': "R U R'" });
    renderAt('/algorithms/pll-t');
    const ways = await choice();

    await waitFor(() => expect(ways.getByRole('radio', { name: USUAL })).toBeChecked());
  });

  it('goes back when a choice was not saved', async () => {
    const api = stubAlgorithmsApi();
    renderAt('/algorithms/pll-t');
    const ways = await choice();
    await waitFor(() => expect(ways.getByRole('radio', { name: USUAL })).toBeChecked());

    api.fails = true;
    await userEvent.click(ways.getByRole('radio', { name: OTHER }));

    expect(await screen.findByText('T (PLL) could not be changed')).toBeVisible();
    expect(ways.getByRole('radio', { name: USUAL })).toBeChecked();
  });

  it('keeps the choice of a visitor in memory until they sign in', async () => {
    const api = stubAlgorithmsApi();
    setAuthState('anonymous');
    const router = renderAt('/algorithms/pll-t');
    const ways = await choice();
    expect(ways.getByText(/until you load the page again/)).toBeVisible();

    await userEvent.click(ways.getByRole('radio', { name: OTHER }));
    expect(api.asked).toEqual([]);
    await router.navigate('/algorithms');
    expect(await screen.findByText(OTHER)).toBeInTheDocument();

    setAuthState('authenticated');
    expect(await screen.findByText(USUAL)).toBeInTheDocument();
  });

  it('offers nothing where there is only one algorithm', () => {
    stubAlgorithmsApi();
    renderAt('/algorithms/f2l-4');

    expect(screen.getByRole('heading', { name: 'F2L 4' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /^Your algorithm/ })).not.toBeInTheDocument();
  });
});
