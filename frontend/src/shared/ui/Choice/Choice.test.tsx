import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Choice } from './Choice';

const OPTIONS = [
  { value: 0, label: 'Off' },
  { value: 15, label: '15 s' },
  { value: 17, label: '17 s' },
];

describe('Choice', () => {
  it('names every option once and marks the selected one', () => {
    render(<Choice label="Inspection" options={OPTIONS} value={15} onChange={vi.fn()} />);

    expect(screen.getByRole('radiogroup', { name: 'Inspection' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getAllByText('15 s')).toHaveLength(1);
    expect(screen.getByRole('radio', { name: '15 s' })).toBeChecked();
  });

  it('gives the value of the option that was chosen', async () => {
    const onChange = vi.fn();
    render(<Choice label="Inspection" options={OPTIONS} value={15} onChange={onChange} />);

    await userEvent.click(screen.getByRole('radio', { name: 'Off' }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith(0);
  });
});
