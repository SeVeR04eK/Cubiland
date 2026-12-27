import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import type { SharedResult } from '@/features/sharing';
import { resetSolvingStores, session, stubSolvingApi } from '@/features/solving/test/fixtures';

import { renderStatistics, solvesOf } from '../test/fixtures';

const { drawResult } = vi.hoisted(() => ({
  drawResult: vi.fn<(canvas: HTMLCanvasElement, result: SharedResult) => Promise<void>>(
    async () => {},
  ),
}));
vi.mock('@/features/sharing/lib/resultPicture', () => ({ drawResult, SIDE: 1080 }));

function stubTwoSessions() {
  const api = stubSolvingApi([session('evenings', 'Evenings'), session('main', 'Session 1')]);
  api.solves = [
    ...solvesOf([20_000, 12_000, 'DNF', 8_000, 11_000, 13_000], 'evenings'),
    ...solvesOf([30_000, 30_000, 30_000], 'main'),
  ];
  return api;
}

const title = (name: string) => screen.findByRole('heading', { level: 1, name });
const list = async (name: string) =>
  within(await screen.findByRole('region', { name }))
    .getAllByRole('listitem')
    .map((item) => [...item.children].slice(0, 2).map((cell) => cell.textContent));

describe('BestAveragePage', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('authenticated');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('shows the solves, the two that are left out and the personal best', async () => {
    stubTwoSessions();
    renderStatistics('/statistics/ao5');

    expect(await title('Best average of 5')).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'The five solves' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'The fastest and the slowest solve are left out. The other three make the average.',
      ),
    ).toBeInTheDocument();
    // They follow each other in their session.
    expect(await screen.findByText('6')).toBeInTheDocument();
    expect(await list('The five solves')).toEqual([
      ['2', '12.00'],
      ['3', '(DNF)'],
      ['4', '(8.00)PB'],
      ['5', '11.00'],
      ['6', '13.00'],
    ]);
    expect(screen.getAllByText('Evenings')).toHaveLength(5);
    expect(screen.getByText('Fastest, left out, personal best')).toBeInTheDocument();
    expect(screen.getByText('Slowest, left out')).toBeInTheDocument();
    expect(screen.getAllByText('Counts')).toHaveLength(3);
  });

  it('makes a picture of the average', async () => {
    stubTwoSessions();
    renderStatistics('/statistics/ao5');

    await userEvent.click(await screen.findByRole('button', { name: 'Share' }));

    const shared = drawResult.mock.lastCall![1];
    expect(shared).toMatchObject({ title: 'Best average of 5', isRecord: true, time: '12.00' });
    expect(shared.solves!.map(({ time }) => time)).toEqual([
      '12.00',
      '(DNF)',
      '(8.00)',
      '11.00',
      '13.00',
    ]);
    expect(shared.note).toBeUndefined();
  });

  it('leads from each solve to its details', async () => {
    const { solves } = stubTwoSessions();
    renderStatistics('/statistics/ao5');

    // Both the picture and the row of the fastest one.
    const links = await screen.findAllByRole('link', { name: '(8.00)' });
    const fastest = solves.find(({ duration_ms }) => duration_ms === 8_000);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      Array(2).fill(`/statistics/history/${fastest?.id}`),
    );
  });

  it('takes those of one session when that was chosen', async () => {
    stubTwoSessions();
    renderStatistics('/statistics/mo3?session=main');

    expect(await title('Best mean of 3')).toBeInTheDocument();
    expect(screen.getByText(/^Every solve counts\./)).toBeInTheDocument();
    expect((await list('The three solves')).map(([, time]) => time)).toEqual([
      '30.00',
      '30.00',
      '30.00',
    ]);
    expect(screen.getByRole('link', { name: 'Performance' })).toHaveAttribute(
      'href',
      '/statistics?session=main',
    );
  });

  it('says how many a long average leaves out, and only lists its solves', async () => {
    const api = stubSolvingApi([session('main', 'Session 1')]);
    api.solves = solvesOf(Array.from({ length: 25 }, (_, index) => 10_000 + index * 1_000));
    renderStatistics('/statistics/ao25');

    const times = (await list('The 25 solves')).map(([, time]) => time);
    expect(times.filter((time) => time?.startsWith('('))).toEqual([
      '(10.00)PB',
      '(11.00)',
      '(33.00)',
      '(34.00)',
    ]);
    expect(
      screen.getByText(/^The two fastest and the two slowest solves are left out\. The other 21/),
    ).toBeInTheDocument();
    expect(screen.queryByText('Counts')).not.toBeInTheDocument();
  });

  it('can be loaded again after a failure', async () => {
    const api = stubTwoSessions();
    api.failures['GET /statistics/times/AO5/best'] = 'network-error';
    renderStatistics('/statistics/ao5');
    expect(await title('These solves did not load')).toBeInTheDocument();

    delete api.failures['GET /statistics/times/AO5/best'];
    await userEvent.click(screen.getByRole('button', { name: 'Load again' }));

    expect(await list('The five solves')).toHaveLength(5);
  });

  it('says how many solves it takes while no session has them', async () => {
    stubTwoSessions();
    renderStatistics('/statistics/ao100');

    expect(await title('No average of 100 yet')).toBeInTheDocument();
    expect(screen.getByText('It takes 100 solves in a row in one session.')).toBeInTheDocument();
  });

  it.each(['single', 'ao7'])('does not know /statistics/%s', async (average) => {
    stubTwoSessions();
    renderStatistics(`/statistics/${average}`);

    expect(await title('There is no such average')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Performance' })).toHaveAttribute(
      'href',
      '/statistics',
    );
  });
});
