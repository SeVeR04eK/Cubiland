import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { StatusMessage } from './StatusMessage';

describe('StatusMessage', () => {
  it('announces errors as alerts', () => {
    render(<StatusMessage tone="error">This action could not be completed.</StatusMessage>);

    expect(screen.getByRole('alert')).toHaveTextContent('This action could not be completed.');
  });

  it('announces successes politely', () => {
    render(<StatusMessage tone="success">Your changes have been saved.</StatusMessage>);

    expect(screen.getByRole('status')).toHaveTextContent('Your changes have been saved.');
  });
});
