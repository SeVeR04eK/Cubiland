import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { DEFAULT_TIMER_SETTINGS } from '@/features/settings';
import { stubSolvingApi } from '@/features/solving/test/fixtures';

import { useAsked } from '../model/asked';
import { renderWelcome } from '../test/fixtures';

const UPDATE = 'PATCH /users/me/settings';

describe('StartingPointPage', () => {
  let api: ReturnType<typeof stubSolvingApi>;

  beforeEach(() => {
    api = stubSolvingApi();
    api.settings = { ...DEFAULT_TIMER_SETTINGS, starting_point: null };
    setAuthState('authenticated');
    useAsked.setState({ userId: null });
    return () => vi.unstubAllGlobals();
  });

  const answer = (name: RegExp) => screen.getByRole('radio', { name });
  const goOn = () => userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  const saved = () => api.requests.filter(({ request }) => request === UPDATE);

  it('offers five answers and starts with the one for beginners', async () => {
    renderWelcome();

    expect(screen.getByRole('group', { name: 'How fast do you solve a cube?' })).toBeVisible();
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    expect(answer(/I can’t solve it yet/)).toBeChecked();
    expect(useAsked.getState().userId).not.toBeNull();
  });

  it.each([
    [/I can’t solve it yet/, 'CANNOT_SOLVE', '/welcome/first-solve'],
    [/In about a minute/, 'ONE_MINUTE', '/welcome/one-minute'],
    [/In 30 seconds/, 'THIRTY_SECONDS', '/welcome/30-seconds'],
    [/In 20 seconds/, 'TWENTY_SECONDS', '/welcome/20-seconds'],
    [/In 12 seconds or less/, 'TWELVE_SECONDS', '/timer'],
  ])('saves %s and opens what comes first', async (name, value, path) => {
    const router = renderWelcome();

    await userEvent.click(answer(name));
    await goOn();

    await waitFor(() => expect(router.state.location.pathname).toBe(path));
    expect(saved()).toEqual([{ request: UPDATE, body: { starting_point: value } }]);
  });

  it('starts with the answer that was given before', async () => {
    api.settings = { ...DEFAULT_TIMER_SETTINGS, starting_point: 'TWENTY_SECONDS' };
    renderWelcome();

    await waitFor(() => expect(answer(/In 20 seconds/)).toBeChecked());
  });

  it('stays on the page and says so if the answer cannot be saved', async () => {
    api.failures[UPDATE] = 'network-error';
    const router = renderWelcome();

    await userEvent.click(answer(/In 30 seconds/));
    await goOn();

    expect(await screen.findByText(/could not be saved/)).toBeVisible();
    expect(router.state.location.pathname).toBe('/welcome');
    expect(answer(/In 30 seconds/)).toBeChecked();

    api.failures = {};
    await goOn();
    await waitFor(() => expect(router.state.location.pathname).toBe('/welcome/30-seconds'));
  });

  it('can be skipped', async () => {
    const router = renderWelcome();

    await userEvent.click(screen.getByRole('button', { name: 'Skip' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await waitFor(() =>
      expect(saved()).toEqual([{ request: UPDATE, body: { starting_point: 'SKIPPED' } }]),
    );
  });
});
