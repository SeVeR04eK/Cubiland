import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Card } from './Card';

describe('Card', () => {
  it('renders the title as a level 3 heading by default', () => {
    render(<Card title="Your progress" description="Keep going." />);

    expect(screen.getByRole('heading', { level: 3, name: 'Your progress' })).toBeInTheDocument();
    expect(screen.getByText('Keep going.')).toBeInTheDocument();
  });

  it('uses the requested heading level', () => {
    render(<Card title="Account" headingLevel={2} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Account' })).toBeInTheDocument();
  });

  it('renders as a section with an accessible name from aria-labelledby', () => {
    render(
      <Card as="section" aria-labelledby="t">
        <h2 id="t">Settings</h2>
      </Card>,
    );

    expect(screen.getByRole('region', { name: 'Settings' })).toBeInTheDocument();
  });

  it('keeps the busy state the caller set', () => {
    render(<Card aria-busy data-testid="card" />);

    expect(screen.getByTestId('card')).toHaveAttribute('aria-busy', 'true');
  });

  it('replaces its content with busy text while loading', () => {
    render(
      <Card title="Stats" loading data-testid="card">
        <p>42 solves</p>
      </Card>,
    );

    expect(screen.getByTestId('card')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Loading content…')).toBeInTheDocument();
    expect(screen.queryByText('42 solves')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Stats' })).toBeInTheDocument();
  });
});
