import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PageAnnouncer } from './PageAnnouncer';

/** What a link does: the address changes first, and then the name of the page. */
async function goTo(path: string, ...titles: string[]) {
  window.history.pushState(null, '', path);
  for (const title of titles) document.title = title;
  // The observer reports before the timer that it starts.
  await act(async () => {});
  await act(() => vi.advanceTimersByTimeAsync(100));
}

describe('PageAnnouncer', () => {
  const said = () => document.querySelector('[aria-live]')?.textContent;

  beforeEach(async () => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/courses');
    document.title = 'Cubiland';
    render(
      <>
        <a href="/courses">Learn</a>
        <main id="page" tabIndex={-1} />
        <PageAnnouncer />
      </>,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState(null, '', '/');
    document.title = '';
  });

  it('leaves the first page to the browser', async () => {
    await goTo('/courses', 'Courses · Cubiland');
    expect(said()).toBe('');
    expect(document.body).toHaveFocus();
  });

  it('says the name of every page after it, once it has one', async () => {
    await goTo('/courses', 'Courses · Cubiland');

    await goTo('/timer', 'Cubiland');
    expect(said()).toBe('');
    await goTo('/timer', 'Timer · Cubiland');
    expect(said()).toBe('Timer · Cubiland');
    await goTo('/', 'Cubiland');
    expect(said()).toBe('Cubiland');
  });

  it('gives the page the focus if it was lost', async () => {
    await goTo('/courses', 'Courses · Cubiland');
    await goTo('/timer', 'Timer · Cubiland');
    expect(screen.getByRole('main')).toHaveFocus();

    screen.getByRole('link').focus();
    await goTo('/algorithms', 'Algorithms · Cubiland');
    expect(screen.getByRole('link')).toHaveFocus();
  });
});
