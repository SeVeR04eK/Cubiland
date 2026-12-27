import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { changeLanguage } from '@/shared/i18n';

import { Languages } from './Languages';

vi.mock('@/shared/i18n', async (original) => ({
  ...(await original<typeof import('@/shared/i18n')>()),
  LANGUAGE_CODES: ['en', 'pl'],
  languageOf: (code: string) => ({ name: { en: 'English', pl: 'Polski' }[code] }),
  changeLanguage: vi.fn(),
}));

it('names the language of the page and offers the others in their own words', async () => {
  render(<Languages />);
  expect(screen.getByText('English').tagName).toBe('SPAN');
  const other = screen.getByRole('button', { name: 'Polski' });
  expect(other).toHaveAttribute('lang', 'pl');

  await userEvent.click(other);

  expect(changeLanguage).toHaveBeenCalledExactlyOnceWith('pl');
});
