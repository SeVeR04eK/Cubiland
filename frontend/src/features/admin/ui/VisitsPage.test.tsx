import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { renderAdmin, stubAdminApi } from '../test/fixtures';

const REPORT = {
  days: [
    { day: '2026-12-26', visitors: 1, views: 4 },
    { day: '2026-12-25', visitors: 20, views: 1050 },
  ],
  pages: [
    { name: '/timer', count: 1000 },
    { name: '/courses/c1', count: 54 },
  ],
  referrers: [],
};
const NOTHING = {
  days: [{ day: '2026-12-26', visitors: 0, views: 0 }],
  pages: [],
  referrers: [],
};

describe('VisitsPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('shows the days, the pages and where people come from', async () => {
    stubAdminApi({
      '/admin/visits?days=30': { status: 200, body: REPORT },
      '/courses?limit=100&offset=0': {
        status: 200,
        body: { items: [{ id: 'c1', title: 'CFOP', sections: [] }], pagination: { total: 1 } },
      },
    });
    renderAdmin('/admin/visits');

    expect(await screen.findByText('1 visitor, 4 pages')).toBeInTheDocument();
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows.map((row) => row.textContent)).toEqual([
      'DayVisitorsPages',
      '26 December14',
      '25 December201050',
    ]);
    const pages = within(screen.getByRole('region', { name: 'Pages' }));
    expect(await pages.findByText('CFOP')).toBeInTheDocument();
    expect(pages.getByText('1,000')).toBeInTheDocument();
    expect(screen.getByText('Nobody has come from another site in this time.')).toBeVisible();
  });

  it('says what the day under the pointer was like', async () => {
    stubAdminApi({ '/admin/visits?days=30': { status: 200, body: REPORT } });
    renderAdmin('/admin/visits');
    const today = await screen.findByText('1 visitor, 4 pages');
    const columns = today.closest('section')!.querySelectorAll('[aria-hidden] > div');

    fireEvent.pointerEnter(columns[0]!);
    expect(screen.getByText('20 visitors, 1,050 pages')).toBeInTheDocument();
    fireEvent.pointerLeave(columns[0]!.parentElement!);
    expect(screen.getByText('1 visitor, 4 pages')).toBeInTheDocument();
  });

  it('loads another period, also one without visits', async () => {
    stubAdminApi({
      '/admin/visits?days=30': { status: 200, body: REPORT },
      '/admin/visits?days=7': { status: 200, body: NOTHING },
    });
    renderAdmin('/admin/visits');
    await userEvent.click(await screen.findByRole('radio', { name: '7 days' }));

    expect(await screen.findByText('Nobody has opened a page in this time.')).toBeInTheDocument();
    expect(screen.getByText('0 visitors, 0 pages')).toBeInTheDocument();
  });
});
