import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { EmptyState, ErrorState, LoadingState } from './StateDisplay';

describe('LoadingState', () => {
  it('is a status, not marked busy, with a title and busy text', () => {
    render(<LoadingState title="Sign in" description="Signing in…" />);

    const status = screen.getByRole('status');
    expect(status).not.toHaveAttribute('aria-busy');
    expect(status).toHaveTextContent('Sign inSigning in…');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('EmptyState', () => {
  it('shows the title, description and action', () => {
    render(
      <EmptyState
        title="Sign in"
        description="Enter your account details."
        action={<button>Sign in</button>}
      />,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByText('Enter your account details.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});

describe('ErrorState', () => {
  it('announces the error and retries', async () => {
    const onRetry = vi.fn();
    render(
      <ErrorState
        headingLevel={1}
        title="Overview"
        message="Your activity could not be loaded."
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Your activity could not be loaded.');

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('labels the retry of a failed form "Try again"', () => {
    render(
      <ErrorState variant="form" title="Sign in" message="Unable to sign in." onRetry={() => {}} />,
    );

    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('has no button without an action', () => {
    render(<ErrorState title="Overview" message="Your activity could not be loaded." />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
