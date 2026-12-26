import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { renderWithQueries, stubAlgorithmsApi } from '../test/fixtures';
import { AlgorithmsPage } from './AlgorithmsPage';

function renderAt(address: string) {
  const router = createMemoryRouter([{ path: '/algorithms/oll?', element: <AlgorithmsPage /> }], {
    initialEntries: [address],
  });
  renderWithQueries(<RouterProvider router={router} />);
}

/** What the browser draws for paper, which stands beside the app. */
const sheet = () => screen.queryByRole('banner')?.parentElement ?? null;
const casesOn = (paper: HTMLElement) =>
  within(paper)
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent);

describe('the printed list', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => {
    setAuthState('anonymous');
    vi.unstubAllGlobals();
  });

  it('is there only while the browser prints', async () => {
    stubAlgorithmsApi();
    const print = vi.fn(() => fireEvent(window, new Event('beforeprint')));
    vi.stubGlobal('print', print);
    renderAt('/algorithms');
    expect(sheet()).toBeNull();

    await userEvent.click(await screen.findByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledOnce();
    expect(casesOn(sheet()!)).toHaveLength(21);
    expect(within(sheet()!).getByRole('heading', { level: 1 })).toHaveTextContent('PLL algorithms');

    act(() => void window.dispatchEvent(new Event('afterprint')));
    expect(sheet()).toBeNull();
  });

  it('has the cases that the list shows, with the moves of the user', async () => {
    stubAlgorithmsApi([], { 'oll-27': 'LEARNING' }, { 'oll-27': "U' R' U2 R U R' U R" });
    renderAt('/algorithms/oll?show=learning&q=sune');
    await screen.findByRole('button', { name: /Learning/, pressed: true });

    fireEvent(window, new Event('beforeprint'));
    const paper = within(sheet()!);
    expect(casesOn(sheet()!)).toEqual(['OLL 27 Sune']);
    expect(paper.getByRole('heading', { level: 1 })).toHaveTextContent(
      'OLL algorithms, learning, “sune”',
    );
    expect(paper.getByText("U' R' U2 R")).toBeInTheDocument();
  });

  it('is not offered for an empty list', () => {
    stubAlgorithmsApi();
    renderAt('/algorithms?q=sune');

    expect(screen.queryByRole('button', { name: 'Print' })).not.toBeInTheDocument();
  });
});
