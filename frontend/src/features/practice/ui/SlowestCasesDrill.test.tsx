import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { renderPractice, stubPracticeApi } from '../test/fixtures';

const PAGE = '/practice/slowest-cases';
const slowest = [
  { case_id: 'pll-ga', average_ms: 5_000 },
  { case_id: 'pll-na', average_ms: 4_000 },
  { case_id: 'oll-27', average_ms: 2_000 },
];

const heading = () => screen.findByRole('heading', { level: 1 });
const start = () => screen.findByRole('link', { name: 'Start ten times' });

function clickAt(name: RegExp, time: number) {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'timeStamp', { value: time });
  fireEvent(screen.getByRole('button', { name }), event);
}

describe('Your slowest cases', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => {
    setAuthState('anonymous');
    vi.unstubAllGlobals();
  });

  it('shows the cases with their usual times before it starts', async () => {
    stubPracticeApi().slowest = slowest;
    renderPractice(PAGE);

    expect(await start()).toHaveAttribute('href', `${PAGE}/run`);
    const cases = within(await screen.findByRole('list', { name: 'Your slowest cases' }));
    expect(cases.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
      'Ga5.00 s',
      'Na4.00 s',
      'OLL 272.00 s',
    ]);
  });

  it('repeats them in turn, and compares the times with those before', async () => {
    const api = stubPracticeApi();
    api.slowest = slowest;
    renderPractice(`${PAGE}/run`);
    const times: Record<string, number> = { Ga: 4_200, Na: 4_500, 'OLL 27': 1_950 };
    const paths: Record<string, string> = {
      Ga: 'pll-ga',
      Na: 'pll-na',
      'OLL 27': 'oll-27',
    };

    const done: string[] = [];
    for (let index = 0; index < 10; index += 1) {
      const name = (await heading()).textContent;
      clickAt(/^(Start|Next case)$/, 1_000);
      clickAt(/^Done$/, 1_000 + times[name]!);
      done.push(name);
      expect(screen.getByText(new RegExp(`^${name}, usually `))).toBeInTheDocument();
    }
    // Three different ones before one comes again, and never the same twice in a row.
    expect(new Set(done.slice(0, 3)).size).toBe(3);
    expect(done.every((name, index) => name !== done[index - 1])).toBe(true);

    // The server knows them as well as the page by now.
    api.slowest = [{ case_id: 'pll-na', average_ms: 4_500 }, ...slowest.slice(1)];
    await userEvent.click(screen.getByRole('button', { name: 'See the result' }));

    expect(
      await screen.findByText('Ga improved the most: 0.80 s faster than before.'),
    ).toBeInTheDocument();
    const cases = within(screen.getByRole('list', { name: 'The cases' }));
    expect(cases.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
      'Na4.50before 4.00 s',
      'Ga4.20before 5.00 s',
      'OLL 271.95before 2.00 s',
    ]);
    expect(screen.getByRole('link', { name: 'Repeat only Na' })).toHaveAttribute(
      'href',
      '/practice/one-algorithm/run?case=pll-na',
    );

    await waitFor(() => expect(api.saved).toHaveLength(1));
    expect(api.saved[0]).toMatchObject({ drill: 'SLOWEST_CASES', attempt_count: 10 });
    expect(api.saved[0]).not.toHaveProperty('case_id');
    expect(api.saved[0]).not.toHaveProperty('success_count');
    expect(api.attempts.map(({ path, duration_ms }) => [path, duration_ms])).toEqual(
      done.map((name) => [`/algorithms/${paths[name]}/attempts`, times[name]]),
    );
  });

  it('needs times for three cases', async () => {
    const api = stubPracticeApi();
    api.slowest = slowest.slice(0, 1);
    const router = renderPractice(`${PAGE}/run`);

    expect(await screen.findByText(/^You have times for 1 case so far\./)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(PAGE);
    expect(screen.getByRole('link', { name: 'Repeat a case' })).toHaveAttribute(
      'href',
      '/practice/one-algorithm',
    );
  });

  it('says when the times did not load, and tries again', async () => {
    const api = stubPracticeApi();
    api.slowest = slowest;
    api.fails = true;
    renderPractice(PAGE);
    expect(await screen.findByText('Your times did not load.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Start ten times' })).not.toBeInTheDocument();

    api.fails = false;
    // The last results have not loaded either, which a message says.
    const page = within(screen.getByRole('region', { name: 'Your slowest cases' }));
    await userEvent.click(page.getByRole('button', { name: 'Try again' }));
    expect(await start()).toBeInTheDocument();
  });

  it('needs an account, because it compares the times of many days', async () => {
    setAuthState('anonymous');
    stubPracticeApi();
    const router = renderPractice(`${PAGE}/run`);

    expect(await screen.findByText(/only kept with a free account/)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(PAGE);
    await act(() => userEvent.click(screen.getByRole('link', { name: 'Create account' })));
    expect(router.state.location.state).toEqual({ from: PAGE });
  });
});
