import { screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { ALGORITHMS } from '../lib/algorithms';
import { attemptsAt, renderWithQueries, stubAlgorithmsApi } from '../test/fixtures';
import { PllCases } from './PllCases';

const CASES = ALGORITHMS.filter(({ set }) => set === 'PLL');

const renderCases = () =>
  renderWithQueries(
    <MemoryRouter>
      <PllCases algorithms={CASES} shown={new URLSearchParams()} marks={undefined} />
    </MemoryRouter>,
  );
const caseOf = (name: string) => within(screen.getByRole('link', { name }).closest('li')!);

describe('PllCases', () => {
  beforeEach(() => {
    setAuthState('authenticated');
    stubAlgorithmsApi([
      ...attemptsAt('pll-t', [3340, 3820]),
      ...attemptsAt('pll-na', [62_450]),
      ...attemptsAt('oll-27', [1200]),
    ]);
  });
  afterEach(() => {
    setAuthState('anonymous');
    vi.unstubAllGlobals();
  });

  it('shows the best time of the cases that the user has tried', async () => {
    renderCases();

    expect(await screen.findByText('Your best: 3.34 s')).toBeVisible();
    expect(caseOf('T').getByText('Your best: 3.34 s')).toBeVisible();
    expect(caseOf('Na').getByText('Your best: 1:02.45')).toBeVisible();
    expect(screen.getAllByText(/best/)).toHaveLength(2);
  });

  it('is shorter on a phone', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    renderCases();

    expect(await screen.findByText('best 3.34')).toBeVisible();
  });

  it('shows no times without an account', () => {
    setAuthState('anonymous');
    const api = stubAlgorithmsApi(attemptsAt('pll-t', [3340]));
    renderCases();

    expect(api.asked).toEqual([]);
    expect(screen.queryByText(/best/)).not.toBeInTheDocument();
  });

  it('says when the times did not load', async () => {
    stubAlgorithmsApi().fails = true;
    renderCases();

    await waitFor(() => expect(screen.getByText('Your best times did not load')).toBeVisible());
    expect(screen.getByRole('link', { name: 'T' })).toBeVisible();
  });
});
