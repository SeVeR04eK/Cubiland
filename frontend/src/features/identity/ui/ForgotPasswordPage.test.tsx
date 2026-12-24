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

  const submit = () => userEvent.click(screen.getByRole('button', { name: 'Send the link' }));

  it('requires a valid address before calling the API', async () => {
    renderRoutes(routes, '/forgot-password');

    await submit();

    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requests the link without claiming that the account exists', async () => {
    fetchMock.mockResolvedValue(jsonResponse(204));
    renderRoutes(routes, entry);

    await submit();

    expect(await screen.findByRole('heading', { name: 'Check your email' })).toHaveFocus();
    expect(screen.getByText(/belongs to an account/)).toHaveTextContent(
      'If cuber@example.com belongs to an account, a link to set a new password is on its way.',
    );
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/auth/password/forgot');
    expect(init?.body).toBe('{"email":"cuber@example.com"}');

    await userEvent.click(screen.getByRole('link', { name: 'Use another address' }));
    expect(screen.getByLabelText('Email')).toHaveValue('');
  });

  it('reports a failure and keeps the address', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500));
    renderRoutes(routes, entry);

    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Recovery could not be completed. Try again.',
    );
    expect(screen.getByLabelText('Email')).toHaveValue('cuber@example.com');
    expect(screen.getByRole('button', { name: 'Send the link' })).toBeEnabled();
  });
});
