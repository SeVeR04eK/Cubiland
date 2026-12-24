import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Switch } from './Switch';

describe('Switch', () => {
  it('says whether it is on and asks for the opposite', async () => {
    const onChange = vi.fn();
    render(<Switch label="Alerts" checked onChange={onChange} />);

    const alerts = screen.getByRole('switch', { name: 'Alerts' });
    expect(alerts).toBeChecked();
    await userEvent.click(alerts);

    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('cannot be used while disabled', async () => {
    const onChange = vi.fn();
    render(<Switch label="Alerts" checked={false} disabled onChange={onChange} />);

    await userEvent.click(screen.getByRole('switch', { name: 'Alerts' }));

    expect(onChange).not.toHaveBeenCalled();
  });
});
