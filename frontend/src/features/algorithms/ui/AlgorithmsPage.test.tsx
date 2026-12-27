import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries } from '../test/fixtures';
import { AlgorithmsPage } from './AlgorithmsPage';

function renderAt(address: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/algorithms',
        element: <AlgorithmsPage />,
        children: [
          { index: true, element: null },
          { path: 'oll', element: null },
          { path: 'f2l', element: null },
        ],
      },
    ],
    { initialEntries: [address] },
  );
  renderWithQueries(<RouterProvider router={router} />);
  return router;
}

const search = () => screen.getByRole('searchbox', { name: 'Name or moves' });
const tab = (name: RegExp) => screen.getByRole('link', { name });
const headings = (level: number) =>
  screen.queryAllByRole('heading', { level }).map((heading) => heading.textContent);

describe('AlgorithmsPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists the cases of PLL with their moves', () => {
    renderAt('/algorithms');

    expect(screen.getByRole('heading', { level: 1, name: 'Algorithms' })).toBeVisible();
    expect(headings(2)).toEqual([
      'Edges only',
      'Corners only',
      'Two neighbouring corners, two edges',
      'Three corners, three edges',
      'Two opposite corners, two edges',
    ]);
    const cases = screen.getAllByRole('listitem');
    expect(cases).toHaveLength(21);
    expect(within(cases[7]!).getByRole('heading', { name: 'T' })).toBeVisible();
    expect(cases[7]).toHaveTextContent("R U R' U' R' F R2 U' R' U' R U R' F'");
    expect(screen.getByText('6 cases')).toBeVisible();
    expect(screen.getByRole('link', { name: 'T' })).toHaveAttribute('href', '/algorithms/pll-t');
    expect(tab(/PLL 21/)).toHaveAttribute('aria-current', 'page');
    expect(document.title).toBe('PLL algorithms · Cubiland');
  });

  it('shows the chosen case of OLL beside the pictures', async () => {
    const router = renderAt('/algorithms/oll');
    const panel = within(screen.getByRole('complementary', { name: 'Chosen case' }));

    expect(screen.getAllByRole('radio')).toHaveLength(57);
    expect(
      within(screen.getByRole('region', { name: 'Small lightning' })).getAllByRole('radio'),
    ).toHaveLength(4);
    expect(screen.getByRole('radio', { name: 'OLL 27' })).toBeChecked();
    expect(panel.getByRole('heading', { name: 'OLL 27' })).toBeVisible();
    expect(panel.getByText('Also called Sune')).toBeVisible();
    expect(panel.getByText(/Hold it at the front left/)).toBeVisible();

    await userEvent.click(screen.getByRole('radio', { name: 'OLL 45' }));

    expect(panel.getByRole('heading', { name: 'OLL 45' })).toBeVisible();
    expect(panel.queryByText(/Also called/)).not.toBeInTheDocument();
    expect(panel.getByText(/^F$/)).toBeVisible();
    expect(router.state.location.search).toBe('?case=oll-45');
    expect(panel.getByRole('link', { name: 'Open the case' })).toHaveAttribute(
      'href',
      '/algorithms/oll-45',
    );
  });

  it('opens the case that the address names, or else the usual one', () => {
    renderAt('/algorithms/oll?case=oll-3');
    expect(screen.getByRole('radio', { name: 'OLL 3' })).toBeChecked();
  });

  it('ignores a case that does not exist', () => {
    renderAt('/algorithms/oll?case=oll-99');
    expect(screen.getAllByRole('radio').filter((radio) => radio.matches(':checked'))).toHaveLength(
      1,
    );
  });

  it('finds cases by their name in both lists', async () => {
    renderAt('/algorithms');

    await userEvent.type(search(), 'T');

    expect(headings(3)).toEqual(['T']);
    expect(tab(/PLL 1/)).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Found: 1 PLL, 2 OLL');

    await userEvent.click(tab(/OLL 2/));

    expect(search()).toHaveValue('T');
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    // The usual case is not among them, so the first one is open.
    expect(screen.getByRole('radio', { name: 'OLL 33' })).toBeChecked();
  });

  it('finds cases by some of their moves', async () => {
    renderAt("/algorithms?q=x R'");
    expect(headings(3)).toEqual(['Aa']);

    await userEvent.click(screen.getByRole('button', { name: 'Clear the search' }));

    expect(headings(3)).toHaveLength(21);
    expect(search()).toHaveFocus();
  });

  it('says when no case is called so', async () => {
    const router = renderAt('/algorithms?q=Q perm');

    expect(screen.getByRole('heading', { name: 'No case is called “Q perm”' })).toBeVisible();
    expect(tab(/PLL 0/)).toBeVisible();
    expect(tab(/OLL 0/)).toBeVisible();

    await userEvent.click(screen.getByRole('link', { name: 'Show all cases' }));

    expect(headings(3)).toHaveLength(21);
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('shows the cases of F2L with the pieces where they are', async () => {
    const router = renderAt('/algorithms/f2l');
    const panel = within(screen.getByRole('complementary', { name: 'Chosen case' }));

    expect(screen.getAllByRole('radio')).toHaveLength(41);
    expect(tab(/F2L 41/)).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('radio', { name: 'F2L 4' })).toBeChecked();
    expect(panel.getByText(/^The corner is above its slot, with white to the right/)).toBeVisible();

    await userEvent.click(screen.getByRole('radio', { name: 'F2L 25' }));

    expect(panel.getByRole('heading', { name: 'F2L 25' })).toBeVisible();
    expect(router.state.location.search).toBe('?case=f2l-25');
    expect(panel.getByRole('link', { name: 'Open the case' })).toHaveAttribute(
      'href',
      '/algorithms/f2l-25',
    );
  });

  it('leads to every other list that has a case', () => {
    renderAt('/algorithms?q=27');

    expect(screen.getByText('One OLL case matches. One F2L case matches.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Show it in F2L' })).toHaveAttribute(
      'href',
      '/algorithms/f2l?q=27',
    );
  });

  it('leads to the other list when only that one has a case', async () => {
    renderAt('/algorithms?q=Bowtie');

    expect(screen.getByRole('heading', { name: 'No PLL case is called “Bowtie”' })).toBeVisible();
    expect(screen.getByText('One OLL case matches.')).toBeVisible();

    await userEvent.click(screen.getByRole('link', { name: 'Show it in OLL' }));

    expect(screen.getByRole('radio', { name: 'OLL 25' })).toBeChecked();
  });

  describe('on a phone', () => {
    const asPhone = () =>
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query.includes('max-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));

    it('opens the search from a button, and closes it without its text', async () => {
      asPhone();
      renderAt('/algorithms');
      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();

      const button = screen.getByRole('button', { name: 'Search' });
      await userEvent.click(button);
      expect(search()).toHaveFocus();
      await userEvent.keyboard('Ga');
      expect(headings(3)).toEqual(['Ga']);

      await userEvent.click(button);
      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
      expect(headings(3)).toHaveLength(21);
    });

    it('keeps the search in sight when the window gets narrow', async () => {
      let onChange = () => {};
      let isNarrow = false;
      vi.stubGlobal('matchMedia', () => ({
        get matches() {
          return isNarrow;
        },
        addEventListener: (_: string, listener: () => void) => (onChange = listener),
        removeEventListener: () => {},
      }));
      renderAt('/algorithms');
      await userEvent.type(search(), 'Ga');

      isNarrow = true;
      act(() => onChange());

      expect(search()).toHaveValue('Ga');
      expect(screen.getByRole('button', { name: 'Search' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
    });

    it('shows an open search again on the way back', () => {
      asPhone();
      renderAt('/algorithms?q=Ga');
      expect(search()).toHaveValue('Ga');
    });

    it('leads from the pictures of OLL to the cases', () => {
      asPhone();
      renderAt('/algorithms/oll?q=corners');

      expect(screen.queryByRole('radio')).not.toBeInTheDocument();
      expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'OLL 57' })).toHaveAttribute(
        'href',
        '/algorithms/oll-57?q=corners',
      );
    });
  });
});
