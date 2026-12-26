import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { renderWithQueries, stubAlgorithmsApi } from '../test/fixtures';
import { AlgorithmPage } from './AlgorithmPage';
import { AlgorithmsPage } from './AlgorithmsPage';

function renderAt(address: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/algorithms',
        element: <AlgorithmsPage />,
        children: [
          { index: true, element: null },
          { path: 'oll', element: null },
        ],
      },
      { path: '/algorithms/:caseId', element: <AlgorithmPage /> },
    ],
    { initialEntries: [address] },
  );
  renderWithQueries(<RouterProvider router={router} />);
  return router;
}

const choice = (name: string) => screen.findByRole('radiogroup', { name });
const names = () => screen.queryAllByRole('heading', { level: 3 }).map((name) => name.textContent);
const filter = (name: RegExp) => screen.findByRole('button', { name });

describe('marks', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => {
    setAuthState('anonymous');
    vi.unstubAllGlobals();
  });

  it('marks a case on its page, and takes the mark away', async () => {
    const api = stubAlgorithmsApi();
    renderAt('/algorithms/pll-t');
    const known = within(await choice('How well you know T (PLL)'));
    expect(known.getByRole('radio', { name: 'Not yet' })).toBeChecked();

    await userEvent.click(known.getByRole('radio', { name: 'Learned' }));
    expect(known.getByRole('radio', { name: 'Learned' })).toBeChecked();
    await waitFor(() => expect([...api.marks]).toEqual([['pll-t', 'LEARNED']]));

    await userEvent.click(known.getByRole('radio', { name: 'Not yet' }));
    await waitFor(() => expect(api.marks.size).toBe(0));
    expect(known.getByRole('radio', { name: 'Not yet' })).toBeChecked();
  });

  it('keeps the last of several quick choices', async () => {
    const api = stubAlgorithmsApi();
    renderAt('/algorithms/pll-t');
    const known = within(await choice('How well you know T (PLL)'));

    await userEvent.click(known.getByRole('radio', { name: 'Learning' }));
    await userEvent.click(known.getByRole('radio', { name: 'Learned' }));
    await userEvent.click(known.getByRole('radio', { name: 'Learning' }));

    await waitFor(() => expect(api.asked.filter((path) => path.endsWith('/mark'))).toHaveLength(3));
    expect([...api.marks]).toEqual([['pll-t', 'LEARNING']]);
    expect(known.getByRole('radio', { name: 'Learning' })).toBeChecked();
  });

  it('goes back when a mark was not saved', async () => {
    const api = stubAlgorithmsApi([], { 'pll-t': 'LEARNING' });
    renderAt('/algorithms/pll-t');
    const known = within(await choice('How well you know T (PLL)'));

    api.fails = true;
    await userEvent.click(known.getByRole('radio', { name: 'Learned' }));

    expect(await screen.findByText('T (PLL) could not be marked')).toBeVisible();
    expect(known.getByRole('radio', { name: 'Learning' })).toBeChecked();
  });

  it('shows the marks in the lists and leaves the others out', async () => {
    stubAlgorithmsApi([], { 'pll-t': 'LEARNED', 'pll-ua': 'LEARNED', 'pll-y': 'LEARNING' });
    const router = renderAt('/algorithms');

    await userEvent.click(await filter(/Learned 2/));

    expect(names()).toEqual(['Ua', 'T']);
    expect(screen.getByRole('link', { name: /PLL 2/ })).toBeVisible();
    expect(router.state.location.search).toBe('?show=learned');
    expect(screen.getByRole('link', { name: 'T' })).toHaveAttribute(
      'href',
      '/algorithms/pll-t?show=learned',
    );

    await userEvent.click(await filter(/Not yet 18/));
    expect(names()).toHaveLength(18);
    await userEvent.click(await filter(/All 21/));
    expect(names()).toHaveLength(21);
    expect(router.state.location.search).toBe('');
  });

  it('marks a case of OLL beside the pictures', async () => {
    const api = stubAlgorithmsApi();
    renderAt('/algorithms/oll');
    const known = within(await choice('How well you know OLL 27'));
    expect(screen.queryByRole('group', { name: 'Show' })).not.toBeInTheDocument();

    await userEvent.click(known.getByRole('radio', { name: 'Learning' }));

    expect(await screen.findByRole('radio', { name: 'OLL 27, Learning' })).toBeChecked();
    expect(await filter(/Learning 1/)).toBeVisible();
    await waitFor(() => expect(api.marks.get('oll-27')).toBe('LEARNING'));
  });

  it('says when no case has the mark, and leads to the other list or to all', async () => {
    stubAlgorithmsApi([], { 'oll-27': 'LEARNED' });
    const router = renderAt('/algorithms?show=learned');

    expect(
      await screen.findByRole('heading', { name: 'No PLL case is marked “Learned”' }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Show it in OLL' })).toHaveAttribute(
      'href',
      '/algorithms/oll?show=learned',
    );

    await userEvent.click(screen.getByRole('link', { name: 'Show all cases' }));
    expect(names()).toHaveLength(21);
    expect(router.state.location.search).toBe('');
  });

  it('says when the marks did not load', async () => {
    stubAlgorithmsApi().fails = true;
    renderAt('/algorithms/pll-t');

    expect(await screen.findByText('What you have learned did not load')).toBeVisible();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });

  it('shows no marks to a visitor', () => {
    setAuthState('anonymous');
    const api = stubAlgorithmsApi();
    renderAt('/algorithms?show=learned');

    expect(names()).toHaveLength(21);
    expect(screen.queryByRole('group', { name: 'Show' })).not.toBeInTheDocument();
    expect(api.asked).toEqual([]);
  });
});
