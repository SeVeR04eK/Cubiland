import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { course } from '@/features/learning/test/fixtures';
import { stubPhone } from '@/features/solving/test/fixtures';

import { premiumAnswers, renderPremium, subscription } from '../test/fixtures';
import { PremiumPage } from './PremiumPage';

const open = (answers: Parameters<typeof renderPremium>[2]) =>
  renderPremium(<PremiumPage />, '/premium', answers);

/** The cells of a row, with what a screen reader says for the symbols. */
const cells = (name: string) =>
  within(screen.getByRole('row', { name: new RegExp(`^${name}`) }))
    .getAllByRole('cell')
    .map((cell) => within(cell).queryByRole('img')?.getAttribute('aria-label') ?? cell.textContent);

describe('PremiumPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('shows visitors what each plan has and what it costs', async () => {
    setAuthState('anonymous');
    const { requests } = open(premiumAnswers(null));

    expect(await screen.findByText('4.99 € a month')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get Premium' })).toHaveAttribute(
      'href',
      '/premium/checkout',
    );
    expect(cells('Timer, sessions')).toEqual(['Included', 'Included']);
    expect(cells('Weekly challenges')).toEqual(['One every week', 'All of them']);
    expect(cells('Video for every lesson')).toEqual(['–Not included', 'Included']);
    expect(requests).not.toContain('GET /premium/me');
  });

  it('lets everyone try a video', async () => {
    setAuthState('anonymous');
    open(premiumAnswers(null));
    const player = within(screen.getByRole('region', { name: 'A sample of a video lesson' }));

    // It waits for the visitor.
    await userEvent.click(player.getByRole('button', { name: 'Play' }));
    expect(player.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  });

  it('names the courses of each plan', async () => {
    const items = [
      { ...course, title: 'Beginner 3×3×3' },
      { ...course, title: 'CFOP' },
      { ...course, title: 'Full CFOP', needs_premium: true },
    ];
    open({
      ...premiumAnswers(null),
      '/courses': { status: 200, body: { items, pagination: { total: 3 } } },
    });

    await screen.findByRole('row', { name: /^Courses: Beginner 3×3×3 and CFOP/ });
    expect(cells('Courses')).toEqual(['Included', 'Included']);
    expect(cells('Advanced courses: Full CFOP')).toEqual(['–Not included', 'Included']);
  });

  it('shows only whether something is included on a phone', () => {
    stubPhone();
    open(premiumAnswers(null));

    expect(cells('Best times')).toEqual(['Included', 'Included']);
    expect(cells('Long-term trends')).toEqual(['–Not included', 'Included']);
  });

  it('leads those who have it to their plan', async () => {
    open(premiumAnswers({ ...subscription, is_cancelled: true }));

    expect(await screen.findByText('You have Premium until 26 December 2027.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Your plan' })).toHaveAttribute('href', '/account');
    expect(screen.queryByRole('link', { name: 'Get Premium' })).not.toBeInTheDocument();
  });

  it('works without the prices', async () => {
    const { requests } = open({ ...premiumAnswers(null), '/premium/plans': { status: 503 } });
    await vi.waitFor(() => expect(requests).toContain('GET /premium/plans'));

    expect(screen.getByRole('link', { name: 'Get Premium' })).toBeInTheDocument();
    expect(screen.queryByText(/a month/)).not.toBeInTheDocument();
  });
});
