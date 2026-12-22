import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '../test/fixtures';
import { renderRoutes } from '../test/renderRoutes';
import { ForgotPasswordPage } from './ForgotPasswordPage';

const routes = [{ path: '/forgot-password', element: <ForgotPasswordPage /> }];
const entry = { pathname: '/forgot-password', state: { email: 'cuber@example.com' } };

describe('ForgotPasswordPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  const submit = () => userEvent.click(screen.getByRole('button', { name: 'Request recovery' }));

  it('requires a valid address before calling the API', async () => {
    renderRoutes(routes, '/forgot-password');

    await submit();

    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requests the link without claiming that the account exists', async () => {
    fetchMock.mockResolvedValue(jsonResponse(204));
    renderRoutes(routes, entry);

    await submit();

    expect(await screen.findByRole('status')).toHaveTextContent(
      'If cuber@example.com belongs to an account, a link to set a new password is on its way.',
    );
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/auth/password/forgot');
    expect(init?.body).toBe('{"email":"cuber@example.com"}');
  });

  it('reports a failure and returns to the form with the address kept', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500));
    renderRoutes(routes, entry);

    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Recovery could not be completed. Try again.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByLabelText('Email address')).toHaveValue('cuber@example.com');
    expect(screen.getByLabelText('Email address')).toHaveFocus();
  });
});
