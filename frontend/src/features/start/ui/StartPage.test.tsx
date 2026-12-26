import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { dailyScramble } from '@/shared/lib/dailyScramble';

import { StartPage } from './StartPage';

function TimerPage() {
  return <p>Timer with {(useLocation().state as { scramble: string }).scramble}</p>;
}

function renderPage() {
  const router = createMemoryRouter([
    { path: '/', element: <StartPage /> },
    { path: '/timer', element: <TimerPage /> },
  ]);
  return render(<RouterProvider router={router} />);
}

const button = (name: string) => screen.getByRole('button', { name });
const section = (name: string) =>
  within(screen.getByRole('heading', { level: 2, name }).closest('section')!);

describe('StartPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('leads to the first lesson, the course and the timer without asking the server', () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    renderPage();

    const course = '/courses/27bae468-cb26-4ba9-ade5-fdb35b84b733';
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(href('Start lesson 1')).toBe(`${course}/lessons/87fd83df-e0e7-4f9a-a4b5-1a81cd8c3b34`);
    expect(href('See the whole course')).toBe(course);
    expect(href('Open the timer')).toBe('/timer');
    expect(href('Try the timer')).toBe('/timer');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('starts the timer with the scramble of today', async () => {
    renderPage();
    const { moves } = dailyScramble();
    expect(
      section('Today’s scramble').getByText((_, element) => element?.textContent === `${moves} `),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Time it now' }));

    expect(screen.getByText(`Timer with ${moves}`)).toBeInTheDocument();
  });

  it('shows the scramble of the new day after midnight', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 23, 59) });
    renderPage();
    const moves = (day: Date) => `${dailyScramble(day).moves} `;
    const shows = (text: string) =>
      section('Today’s scramble').queryByText((_, element) => element?.textContent === text);
    expect(shows(moves(new Date(2026, 11, 24)))).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(2 * 60_000));

    expect(shows(moves(new Date(2026, 11, 25)))).toBeInTheDocument();
    vi.useRealTimers();
  });

  describe('the cube of the six letters', () => {
    /** The colours of the stickers that can be seen. */
    const picture = () =>
      [...document.querySelectorAll('section:nth-of-type(3) svg g path')].map((path) => [
        path.getAttribute('d'),
        path.getAttribute('fill'),
      ]);
    const rests = () =>
      waitFor(() => expect(button('Turn it back')).toHaveAttribute('aria-disabled', 'true'));

    it('turns, and turns back to where it was', async () => {
      // With Reduced Motion every turn is done at once.
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query.includes('reduced-motion'),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
      renderPage();

      // It waits in the middle of the first move, which counts as one.
      await userEvent.click(button('Turn it back'));
      await rests();
      const solved = picture();

      await userEvent.click(button('U Up'));
      await userEvent.click(button('F Front'));
      const turned = picture();
      expect(turned).not.toEqual(solved);

      await userEvent.click(button('Mix it up'));
      expect(picture()).not.toEqual(turned);
      for (let move = 0; move < 12; move += 1) await userEvent.click(button('Turn it back'));

      await rests();
      expect(picture()).toEqual(solved);
    });

    it('completes the turn that it shows when its letter is pressed', async () => {
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query.includes('reduced-motion'),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
      renderPage();

      await userEvent.click(button('R Right'));
      expect(button('Turn it back')).toHaveAttribute('aria-disabled', 'false');
      await userEvent.click(button('Turn it back'));

      await rests();
    });
  });

  describe('the algorithms', () => {
    it('tell the moves of the case that is chosen, with the pointer or the arrow keys', async () => {
      renderPage();
      const cases = section('All 78 algorithms for the last layer');
      expect(cases.getAllByRole('radio')).toHaveLength(78);
      expect(cases.getByRole('radio', { name: 'T' })).toBeChecked();

      await userEvent.hover(cases.getByRole('radio', { name: 'Ua' }).closest('label')!);
      expect(cases.getByRole('radio', { name: 'Ua' })).toBeChecked();
      expect(cases.getByText(/^M2\sU\sM\sU2\sM'\sU\sM2$/)).toBeInTheDocument();

      await userEvent.click(cases.getByRole('radio', { name: 'OLL 27' }));
      expect(cases.getByText(/^R\s+U\s+R'\s+U\s+R\s+U2\s+R'$/)).toBeInTheDocument();
    });

    it('are pictures on a phone', () => {
      vi.stubGlobal('matchMedia', () => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
      renderPage();

      const algorithms = screen.getByRole('img', { name: 'Pictures of the 78 cases' });
      expect(within(algorithms.closest('section')!).queryByRole('radio')).not.toBeInTheDocument();
    });
  });

  it('has a button for every kind of move', async () => {
    renderPage();
    const letters = () =>
      within(screen.getByRole('group', { name: 'Turn the cube' }))
        .getAllByRole('button')
        .map((button) => button.firstElementChild?.textContent);
    expect(letters()).toEqual(['R', 'U', 'F', 'L', 'D', 'B']);

    await userEvent.click(screen.getByRole('radio', { name: 'Slices' }));
    expect(letters()).toEqual(['M', 'E', 'S', "M'", "E'", "S'"]);

    await userEvent.click(screen.getByRole('radio', { name: 'Cube' }));
    await userEvent.click(screen.getByRole('button', { name: 'x Like R' }));
    // The half turned R is completed first.
    expect(screen.getByText(/Small letters turn the whole cube/)).toHaveAttribute(
      'aria-hidden',
      'false',
    );
  });
});
