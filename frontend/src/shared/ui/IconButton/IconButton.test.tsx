import { render, screen } from '@testing-library/react';
import { Settings } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { IconButton } from './IconButton';

describe('IconButton', () => {
  it('uses the label as its accessible name', () => {
    render(<IconButton label="Settings" icon={<Settings />} />);

    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
  });

  it('exposes the pressed state of a toggle', () => {
    render(<IconButton label="Settings" icon={<Settings />} pressed />);

    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('is not a toggle unless pressed is given', () => {
    render(<IconButton label="Settings" icon={<Settings />} />);

    expect(screen.getByRole('button', { name: 'Settings' })).not.toHaveAttribute('aria-pressed');
  });
});
