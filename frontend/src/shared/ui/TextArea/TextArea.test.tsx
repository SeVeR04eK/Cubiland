import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TextArea } from './TextArea';

describe('TextArea', () => {
  it('links the label and hint to the text', () => {
    render(<TextArea label="Bio" hint="Optional." />);

    expect(screen.getByLabelText('Bio')).toHaveAccessibleDescription('Optional.');
    expect(screen.getByLabelText('Bio')).not.toHaveAttribute('aria-invalid');
  });

  it('replaces the hint with the error and marks the text invalid', () => {
    render(<TextArea label="Bio" hint="Optional." error="Too long." />);

    expect(screen.getByLabelText('Bio')).toHaveAccessibleDescription('Too long.');
    expect(screen.getByLabelText('Bio')).toBeInvalid();
  });
});
