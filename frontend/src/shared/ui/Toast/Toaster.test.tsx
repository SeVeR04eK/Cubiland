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

  it('keeps an empty, labelled region mounted', () => {
    render(<Toaster />);

    expect(screen.getByRole('region', { name: 'Notifications' })).toBeEmptyDOMElement();
  });

  it('shows a success toast as a status and closes it after the default duration', () => {
    render(<Toaster />);

    act(() => {
      toast.success('Profile saved', { description: 'Your changes are live.' });
    });

    expect(screen.getByRole('status')).toHaveTextContent('Profile saved');
    expect(screen.getByRole('status')).toHaveTextContent('Your changes are live.');

    act(() => {
      vi.advanceTimersByTime(DEFAULT_TOAST_DURATION);
    });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows an error toast as an alert that stays until dismissed', async () => {
    render(<Toaster />);

    act(() => {
      toast.error('Could not save your profile');
    });
    act(() => {
      vi.advanceTimersByTime(DEFAULT_TOAST_DURATION * 10);
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Could not save your profile');

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps only the three most recent toasts', () => {
    render(<Toaster />);

    act(() => {
      ['One', 'Two', 'Three', 'Four'].forEach((title) => toast.info(title));
    });

    const titles = screen.getAllByRole('status').map((item) => item.textContent);
    expect(titles).toEqual(['Two', 'Three', 'Four']);
  });

  it('honours a custom duration', () => {
    render(<Toaster />);

    act(() => {
      toast.info('Copied', { duration: 1000 });
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
