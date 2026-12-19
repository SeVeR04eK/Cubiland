import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';

import { TextField } from './TextField';

describe('TextField', () => {
  it('associates the label with the input', async () => {
    render(<TextField label="Email" />);

    const input = screen.getByLabelText('Email');
    await userEvent.type(input, 'cuber@example.com');

    expect(input).toHaveValue('cuber@example.com');
  });

  it('describes the input with its hint', () => {
    render(<TextField label="Username" hint="3–30 characters." />);

    expect(screen.getByLabelText('Username')).toHaveAccessibleDescription('3–30 characters.');
  });

  it('marks the input invalid and shows the error instead of the hint', () => {
    render(<TextField label="Email" hint="We never share it." error="Enter a valid email." />);

    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a valid email.');
    expect(screen.queryByText('We never share it.')).not.toBeInTheDocument();
  });

  it('shows a success message without marking the input invalid', () => {
    render(<TextField label="Username" success="Username is available." />);

    const input = screen.getByLabelText('Username');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).toHaveAccessibleDescription('Username is available.');
  });

  it('shows the validating label while validating', () => {
    render(<TextField label="Username" validating />);

    expect(screen.getByLabelText('Username')).toHaveAccessibleDescription('Validating value…');
  });

  it('has no description without a message', () => {
    render(<TextField label="Username" />);

    expect(screen.getByLabelText('Username')).not.toHaveAttribute('aria-describedby');
  });

  it('keeps caller accessibility attributes alongside its own message', () => {
    render(
      <>
        <p id="email-help">We never share it.</p>
        <TextField
          label="Email"
          hint="Used to sign in."
          aria-invalid="true"
          aria-describedby="email-help"
        />
      </>,
    );

    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('We never share it. Used to sign in.');
  });

  it('shows its message inside a polite live region', () => {
    render(<TextField label="Username" error="Taken." />);

    expect(screen.getByText('Taken.').parentElement).toHaveAttribute('aria-live', 'polite');
  });

  it('forwards the ref to the input', () => {
    const ref = createRef<HTMLInputElement>();
    render(<TextField label="Email" ref={ref} />);

    expect(ref.current).toBe(screen.getByLabelText('Email'));
  });

  it('passes input attributes through', () => {
    render(<TextField label="Password" type="password" autoComplete="current-password" disabled />);

    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');
    expect(input).toHaveAttribute('autocomplete', 'current-password');
    expect(input).toBeDisabled();
  });
});
