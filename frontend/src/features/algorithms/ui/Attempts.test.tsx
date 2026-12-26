import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { attemptsAt, renderWithQueries, stubAlgorithmsApi } from '../test/fixtures';
import { Attempts } from './Attempts';

const heading = (name: string) => screen.findByRole('heading', { name });
const chart = () => screen.getByRole('img');
const topOf = (time: string) => parseFloat(screen.getByTitle(new RegExp(`^${time}`)).style.top);
const lines = () =>
  [...chart().children].map((line) => line.textContent).filter((text) => text !== '');

describe('Attempts', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => {
    setAuthState('anonymous');
    vi.unstubAllGlobals();
  });

  it('shows the last twelve, from the oldest to the newest', async () => {
    const newestFirst = [3340, 3820, 3700, 4050, 3980, 4390, 4180, 4610, 4460, 5020, 4870, 5210];
    stubAlgorithmsApi(attemptsAt('pll-t', [...newestFirst, 2100]));
    renderWithQueries(<Attempts caseId="pll-t" />);

    expect(await heading('Your last 12 attempts')).toBeVisible();
    // Of the attempts in the picture, not of all.
    expect(screen.getByText('Best 3.34 s, average 4.30 s')).toBeVisible();
    expect(chart()).toHaveAccessibleName(
      /^Your times from the oldest to the newest: 5\.21 s, 4\.87 s, .*, 3\.82 s, 3\.34 s$/,
    );
    expect(lines()).toEqual(['3 s', '4 s', '5 s', '6 s']);
    expect(topOf('3.34 s')).toBeGreaterThan(topOf('5.21 s'));
    expect(screen.getByTitle(/^3.34 s/)).toHaveStyle({ '--place': '1' });
  });

  it('fills the places from the start', async () => {
    stubAlgorithmsApi(attemptsAt('pll-t', [4000, 5000]));
    renderWithQueries(<Attempts caseId="pll-t" />);

    expect(await heading('Your first 2 attempts')).toBeVisible();
    expect(screen.getByTitle(/^5.00 s/)).toHaveStyle({ '--place': '0' });
    expect(screen.getByTitle(/^4.00 s/)).toHaveStyle({ '--place': String(1 / 11) });
  });

  it('shows a single attempt without a chart', async () => {
    stubAlgorithmsApi(attemptsAt('pll-t', [4000]));
    renderWithQueries(<Attempts caseId="pll-t" />);

    expect(await heading('Your first attempt')).toBeVisible();
    expect(screen.getByText('4.00 s')).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('keeps the scale when one attempt was much slower', async () => {
    stubAlgorithmsApi(attemptsAt('pll-t', [3300, 95_000, 3500, 3400, 3600]));
    renderWithQueries(<Attempts caseId="pll-t" />);

    await heading('Your first 5 attempts');
    expect(lines()).toEqual(['3.3 s', '3.4 s', '3.5 s', '3.6 s']);
    expect(topOf('3.30 s') - topOf('3.60 s')).toBeGreaterThan(50);
    expect(topOf('1:35.00')).toBeGreaterThan(0);
    expect(topOf('1:35.00')).toBeLessThan(topOf('3.60 s'));
  });

  it('shows nothing before the first attempt', async () => {
    const api = stubAlgorithmsApi(attemptsAt('oll-27', [1200]));
    const { container } = renderWithQueries(<Attempts caseId="pll-t" />);

    await waitFor(() => expect(api.asked).toEqual(['/algorithms/pll-t/attempts']));
    expect(container.querySelector('section h2')).toBeNull();
  });

  it('asks for nothing without an account', () => {
    setAuthState('anonymous');
    const api = stubAlgorithmsApi(attemptsAt('pll-t', [4000]));
    renderWithQueries(<Attempts caseId="pll-t" />);

    expect(api.asked).toEqual([]);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('says when they did not load, and tries again', async () => {
    const api = stubAlgorithmsApi(attemptsAt('pll-t', [4000]));
    api.fails = true;
    renderWithQueries(<Attempts caseId="pll-t" />);

    expect(await screen.findByText('Your attempts did not load')).toBeVisible();
    api.fails = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await heading('Your first attempt')).toBeVisible();
    expect(screen.queryByText('Your attempts did not load')).not.toBeInTheDocument();
  });
});
