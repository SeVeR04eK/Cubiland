import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState } from '@/features/identity/test/fixtures';

import { achievements, renderProfile, stubProgression, withStars } from '../test/fixtures';

const NOW = new Date(2026, 11, 14, 12);
const day = (number: number) => new Date(2026, 11, number, 10).toISOString();
const EARNED = { FIRST_SOLVE: day(1), OFF_THE_GROUND: day(3), SUB_60: day(14) };

describe('the profile', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    setAuthState('authenticated');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const heading = (name: string) => screen.findByRole('heading', { name });
  const section = async (name: string) => (await heading(name)).closest('section')!;
  const entries = async (name: string) =>
    within(await section(name))
      .getAllByRole('listitem')
      .map((item) => item.textContent);

  it('shows the earned patterns and what brings the next ones', async () => {
    const progress = { SOLVES: 87, MILLISECONDS: 58_410, LESSONS: 2 };
    stubProgression(() => jsonResponse(200, achievements(EARNED, progress)));
    renderProfile();

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Speedy Cuber');
    expect(await entries('Three patterns earned')).toEqual([
      'First solve1010 starsTime and save one solve, 1 December.CheckerboardM2 E2 S2',
      "Off the ground1010 starsFinish lesson 1, Notation, 3 December.Six spotsU D' R L' F B' U D'",
      expect.stringContaining('Solve the cube in under a minute, today.'),
    ]);
    const next = await entries('Next ones');
    expect(next).toHaveLength(5);
    expect(next[0]).toBe('CenturySave 100 solves.87 of 100 solves3030 stars');
    expect(next[2]).toBe('Sub 30Solve the cube in under 30 seconds.Best so far 58.415050 stars');
  });

  it('begins without a pattern', async () => {
    stubProgression(() => jsonResponse(200, achievements()));
    renderProfile();

    await heading('No patterns yet');
    expect(await entries('Your first ones')).toHaveLength(5);
  });

  it('shows the level and where the stars are from, the latest first', async () => {
    stubProgression(() => jsonResponse(200, achievements(EARNED)));
    renderProfile();

    await userEvent.click(await screen.findByRole('link', { name: 'Stars and level' }));

    await heading('Level 1, the white face');
    expect(screen.getByText(/^You have 40 stars\. Five more place the last/)).toBeVisible();
    expect(await entries('Your 40 stars')).toEqual([
      'Sub 60Today2020 stars',
      'Off the ground3 December1010 stars',
      'First solve1 December1010 stars',
    ]);
    const levels = await entries('The six levels');
    expect(levels.slice(0, 2)).toEqual([
      'Level 1, whiteyou are here',
      'Level 2, greenfrom 45 stars',
    ]);
  });

  it('marks the levels that are complete', async () => {
    stubProgression(() => jsonResponse(200, withStars(140)));
    renderProfile('/profile/stars');

    expect((await entries('The six levels')).slice(0, 4)).toEqual([
      'Level 1, whitecomplete',
      'Level 2, greencomplete',
      'Level 3, redyou are here',
      'Level 4, bluefrom 270 stars',
    ]);
  });

  it.each(['/profile', '/profile/stars'])('can load %s again after a failure', async (path) => {
    let fails = true;
    stubProgression(() =>
      fails ? Promise.reject(new TypeError()) : jsonResponse(200, achievements(EARNED)),
    );
    renderProfile(path);

    await heading('Your achievements did not load');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Speedy Cuber');

    fails = false;
    await userEvent.click(screen.getByRole('button', { name: 'load them again' }));

    await waitFor(() =>
      expect(screen.queryByText('Your achievements did not load')).not.toBeInTheDocument(),
    );
  });
});
