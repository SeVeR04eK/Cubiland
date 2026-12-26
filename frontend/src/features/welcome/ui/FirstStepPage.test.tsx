import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { CASES } from '@/features/practice';
import { stubSolvingApi } from '@/features/solving/test/fixtures';

import { renderWelcome } from '../test/fixtures';

describe('FirstStepPage', () => {
  beforeEach(() => {
    stubSolvingApi();
    setAuthState('authenticated');
    return () => vi.unstubAllGlobals();
  });

  it.each([
    ['first-solve', 'Grab your cube', 'Start lesson 1', /^\/courses\/.+\/lessons\/.+/],
    ['one-minute', 'Your first PLL cases', 'See the PLL cases', /^\/algorithms$/],
    ['20-seconds', 'Complete your OLL', 'See the OLL cases', /^\/algorithms\/oll$/],
  ])('shows the first step of %s beside the timer', (slug, title, link, path) => {
    renderWelcome(`/welcome/${slug}`);

    expect(screen.getByRole('heading', { level: 1, name: title })).toBeVisible();
    expect(screen.getByRole('link', { name: link })).toHaveAttribute(
      'href',
      expect.stringMatching(path),
    );
    expect(screen.getByRole('link', { name: 'Open the timer' })).toHaveAttribute('href', '/timer');
    expect(screen.getByRole('link', { name: 'Go to the overview' })).toHaveAttribute('href', '/');
  });

  it('starts the drill with all 21 PLL cases', async () => {
    const router = renderWelcome('/welcome/30-seconds');

    await userEvent.click(screen.getByRole('link', { name: 'Start ten questions' }));

    expect(router.state.location.pathname).toBe('/practice/name-the-case/run');
    expect(CASES.PLL).toHaveLength(21);
    expect(router.state.location.state).toEqual({ cases: CASES.PLL.map(({ id }) => id) });
  });

  it.each(['12-seconds', 'nothing'])('asks the question at the address %s', (slug) => {
    const router = renderWelcome(`/welcome/${slug}`);

    expect(router.state.location.pathname).toBe('/welcome');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('How fast');
  });
});
