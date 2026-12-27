import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Toaster } from './Toaster';
import { DEFAULT_TOAST_DURATION, toast, useToastStore } from './toastStore';

describe('Toaster', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    act(() => {
      useToastStore.getState().toasts.forEach((item) => toast.dismiss(item.id));
    });
    vi.useRealTimers();
  });

  it('keeps a labelled region with empty live regions mounted', () => {
    render(<Toaster />);

    const region = screen.getByRole('region', { name: 'Notifications' });
    const liveRegions = region.querySelectorAll('[aria-live]');
    expect([...liveRegions].map((item) => item.getAttribute('aria-live'))).toEqual([
      'assertive',
      'polite',
    ]);
    liveRegions.forEach((item) => expect(item).toBeEmptyDOMElement());
  });

  it('announces a success toast politely and closes it after the default duration', async () => {
    render(<Toaster />);

    act(() => {
      toast.success('Profile saved', { description: 'Your changes are live.' });
    });

    const live = screen.getByText('Profile saved').closest('[aria-live]');
    expect(live).toHaveAttribute('aria-live', 'polite');
    expect(live).toHaveTextContent('Your changes are live.');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(DEFAULT_TOAST_DURATION);
    });

    expect(screen.queryByText('Profile saved')).not.toBeInTheDocument();
  });

  it('announces an error toast assertively and keeps it until dismissed', async () => {
    render(<Toaster />);

    act(() => {
      toast.error('Could not save your profile');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DEFAULT_TOAST_DURATION * 10);
    });

    expect(screen.getByText('Could not save your profile').closest('[aria-live]')).toHaveAttribute(
      'aria-live',
      'assertive',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));

    expect(screen.queryByText('Could not save your profile')).not.toBeInTheDocument();
  });

  it('keeps only the three most recent toasts', () => {
    render(<Toaster />);

    act(() => {
      ['One', 'Two', 'Three', 'Four'].forEach((title) => toast.info(title));
    });

    expect(useToastStore.getState().toasts.map((item) => item.title)).toEqual([
      'Two',
      'Three',
      'Four',
    ]);
    expect(screen.queryByText('One')).not.toBeInTheDocument();
  });

  it('drops older non-error toasts before an error', () => {
    render(<Toaster />);

    act(() => {
      toast.error('Upload failed');
      ['One', 'Two', 'Three'].forEach((title) => toast.info(title));
    });

    expect(useToastStore.getState().toasts.map((item) => item.title)).toEqual([
      'Upload failed',
      'Two',
      'Three',
    ]);
  });

  it('drops a message that closes by itself before one with an action', () => {
    render(<Toaster />);
    const action = { label: 'Undo', onSelect: vi.fn() };
    act(() => {
      toast.success('Solve deleted', { action });
      toast.success('First');
      toast.success('Second');
      toast.success('Third');
    });

    expect(screen.queryByText('First')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('honours a custom duration', async () => {
    render(<Toaster />);

    act(() => {
      toast.info('Copied', { duration: 1000 });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(screen.queryByText('Copied')).not.toBeInTheDocument();
  });

  it('leaves time to reach an action', async () => {
    render(<Toaster />);
    act(() => {
      toast.success('Solve deleted', { action: { label: 'Undo', onSelect: vi.fn() } });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DEFAULT_TOAST_DURATION * 10);
    });

    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('offers an action, which also closes the message', async () => {
    const onSelect = vi.fn();
    render(<Toaster />);
    act(() => {
      toast.error('The settings could not be saved', { action: { label: 'Try again', onSelect } });
    });

    await act(async () => screen.getByRole('button', { name: 'Try again' }).click());

    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByText('The settings could not be saved')).not.toBeInTheDocument();
  });
});
