import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { EmptyState, ErrorState, LoadingState } from './StateDisplay';

describe('LoadingState', () => {
  it('is a status, not marked busy, with a default title and busy text', () => {
    render(<LoadingState description="Signing in…" />);

    const status = screen.getByRole('status');
    expect(status).not.toHaveAttribute('aria-busy');
    expect(status).toHaveTextContent('Please wait');
    expect(status).toHaveTextContent('Signing in…');
    expect(status).toHaveTextContent('Loading…');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('EmptyState', () => {
  it('shows the default title, description and action', () => {
    render(
      <EmptyState description="Enter your account details." action={<button>Sign in</button>} />,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Nothing here yet' })).toBeInTheDocument();
    expect(screen.getByText('Enter your account details.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows a close button only when it can be dismissed', async () => {
    const onDismiss = vi.fn();
    const { rerender } = render(<EmptyState />);
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();

    rerender(<EmptyState onDismiss={onDismiss} />);
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onDismiss).toHaveBeenCalledOnce();
  });
});

describe('ErrorState', () => {
  it('announces the error and retries', async () => {
    const onRetry = vi.fn();
    render(
      <ErrorState
        headingLevel={1}
        description="Unable to sign in. Check your details and try again."
        onRetry={onRetry}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Something went wrong' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('This action could not be completed.');

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('can omit the error line and actions', () => {
    render(<ErrorState message={null} />);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
