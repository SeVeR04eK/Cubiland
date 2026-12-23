import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SelectField } from './SelectField';

const OPTIONS = [
  { value: 0, label: 'None' },
  { value: 300, label: 'Short' },
];

describe('SelectField', () => {
  it('shows the chosen option under its label', () => {
    render(<SelectField label="Hold" options={OPTIONS} value={300} onChange={vi.fn()} />);

    expect(screen.getByRole('combobox', { name: 'Hold' })).toHaveDisplayValue('Short');
  });

  it('answers with the value of the option, a number included', async () => {
    const onChange = vi.fn();
    render(<SelectField label="Hold" options={OPTIONS} value={300} onChange={onChange} />);

    await userEvent.selectOptions(screen.getByLabelText('Hold'), 'None');

    expect(onChange).toHaveBeenCalledExactlyOnceWith(0);
  });
});
