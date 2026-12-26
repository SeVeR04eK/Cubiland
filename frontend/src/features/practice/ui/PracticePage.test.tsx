import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { stubPhone } from '@/features/solving/test/fixtures';

import { addVisitorResult, useVisitorResults } from '../model/visitorResults';
import { renderPractice, storedResult, stubPracticeApi } from '../test/fixtures';

const row = (name: string) => within(screen.getByRole('link', { name }).closest('li')!);
const chosen = (name: string) => screen.findByRole('region', { name });

describe('PracticePage', () => {
  beforeEach(() => {
    useVisitorResults.setState({ results: {} });
    setAuthState('authenticated');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('opens the first drill, and another one when it is chosen', async () => {
    stubPracticeApi();
    const router = renderPractice();

    expect(await chosen('Name the case')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'White cross' }));
    const cross = within(await chosen('White cross'));
    expect(cross.getByRole('link', { name: 'Start three scrambles' })).toHaveAttribute(
      'href',
      '/practice/white-cross/run',
    );
    expect(screen.getByRole('link', { name: 'White cross' })).toHaveAttribute('aria-current');

    await userEvent.click(screen.getByRole('link', { name: 'Slow solve' }));
    const slow = within(await chosen('Slow solve'));
    expect(slow.getByRole('link', { name: 'Start a slow solve' })).toHaveAttribute(
      'href',
      '/practice/slow-solve/run',
    );
    expect(router.state.location.pathname).toBe('/practice/slow-solve');
    expect(screen.queryByRole('region', { name: 'White cross' })).not.toBeInTheDocument();
  });

  it('shows how each drill went the last time', async () => {
    stubPracticeApi([
      storedResult(),
      storedResult({
        drill: 'SLOW_SOLVE',
        attempt_count: 1,
        success_count: 1,
        average_ms: 83_450,
      }),
    ]);
    renderPractice();

    expect(await screen.findByText('Last time: 2 of 3 in one go')).toBeInTheDocument();
    expect(row('Slow solve').getByText('Last time: 1:23.45 without a stop')).toBeInTheDocument();
  });

  it('says where a drill comes from while it was not done', async () => {
    stubPracticeApi();
    renderPractice();

    expect(await screen.findByText('From lesson 2')).toBeInTheDocument();
    expect(row('Slow solve').getByText('Not tried yet')).toBeInTheDocument();
  });

  it('works without the last results, and loads them when asked again', async () => {
    const api = stubPracticeApi([storedResult()]);
    api.fails = true;
    renderPractice();

    const message = await screen.findByText('Your last results did not load');
    expect(screen.getByRole('link', { name: 'Start ten questions' })).toBeInTheDocument();
    expect(screen.queryByText('From lesson 2')).not.toBeInTheDocument();

    api.fails = false;
    const toast = within(message.parentElement!.parentElement!);
    await userEvent.click(toast.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Last time: 2 of 3 in one go')).toBeInTheDocument();
  });

  it('is open to visitors, whose results stay until they sign in', async () => {
    const api = stubPracticeApi();
    setAuthState('anonymous');
    addVisitorResult({
      id: 'visitor-1',
      drill: 'WHITE_CROSS',
      attempt_count: 3,
      success_count: 1,
      finished_at: '2026-12-25T10:00:00Z',
    });
    renderPractice();

    expect(await screen.findByText('Last time: 1 of 3 in one go')).toBeInTheDocument();
    expect(api.saved).toEqual([]);

    setAuthState('authenticated');
    expect(await screen.findByText('From lesson 2')).toBeInTheDocument();
  });

  it('leads to the list from an address without a drill', async () => {
    stubPracticeApi();
    const router = renderPractice('/practice/blindfolded');

    expect(await chosen('Name the case')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/practice');
  });

  it('shows the last result of the open drill on a phone, too', async () => {
    stubPhone();
    stubPracticeApi([storedResult()]);
    renderPractice('/practice/white-cross');

    const card = within(await chosen('White cross'));
    expect(await card.findByText('Last time: 2 of 3 in one go')).toBeInTheDocument();
  });

  it('opens the chosen drill in its place in the list on a phone', async () => {
    stubPhone();
    stubPracticeApi();
    renderPractice();

    // The first drill is open without being asked for, so it does not take the focus.
    expect(await chosen('Name the case')).not.toHaveFocus();
    expect(screen.queryByRole('link', { name: 'Name the case' })).not.toBeInTheDocument();
    expect(screen.getByText('Solve without a clock and without stopping.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Slow solve' }));
    expect(await chosen('Slow solve')).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Name the case' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
  });
});
