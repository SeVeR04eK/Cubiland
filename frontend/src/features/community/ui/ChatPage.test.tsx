import { QueryClientProvider } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import type { ChatMessage } from '../api/chatApi';
import { ChatPage } from './ChatPage';
import { CommunityLayout } from './CommunityLayout';

const GENERAL = '/chat/rooms/GENERAL/messages';
const QUESTIONS = '/chat/rooms/QUESTIONS/messages';
const FEATURES = { '/features': { status: 200, body: { chat: true } } };

const written = (id: string, username: string, text: string): ChatMessage => ({
  id,
  text,
  person: {
    username,
    display_name: username === 'speedy' ? 'You' : 'Marta',
    avatar_media_id: null,
  },
  created_at: '2026-12-20T10:00:00Z',
});
const HELLO = written('hello', 'marta', 'Which cube do you use?');
const OWN = written('own', 'speedy', 'An old one.');
/** The newest first, as the server sends them. */
const list = (total: number, ...items: ChatMessage[]) => ({
  status: 200,
  body: { items, pagination: { limit: 50, offset: 0, total } },
});
const account = (is_admin: boolean) => ({ '/auth/account': { status: 200, body: { is_admin } } });

function renderChat(answers: Parameters<typeof stubApi>[0], path = '/community/chat') {
  const api = stubApi({ ...FEATURES, [GENERAL]: list(0), ...answers });
  const router = renderRoutes(
    [
      {
        element: (
          <QueryClientProvider client={createTestClient()}>
            <CommunityLayout />
          </QueryClientProvider>
        ),
        children: [
          { path: '/community', element: <p>Leaderboards page</p> },
          { path: '/community/chat', element: <ChatPage /> },
        ],
      },
    ],
    path,
  );
  return { ...api, router };
}

const field = () => screen.findByRole('textbox', { name: 'Your message' });
const log = () => within(screen.getByRole('log'));
const texts = () => log().getAllByText(/\w/, { selector: 'p[class*=text]' });

describe('ChatPage', () => {
  beforeEach(() => {
    setAuthState('authenticated', { ...testUser, is_public: true, is_hidden: false });
    Element.prototype.scrollTo = vi.fn();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each([
    ['is offered', true, 1],
    ['is not offered as long as the server has it switched off', false, 0],
  ])('%s', async (_, chat, links) => {
    const { requests } = renderChat({ '/features': { status: 200, body: { chat } } }, '/community');
    await waitFor(() => expect(requests.join()).toContain('/features'));
    if (chat) await screen.findByRole('link', { name: 'Chat' });
    expect(screen.queryAllByRole('link', { name: 'Chat' })).toHaveLength(links);
  });

  it('says that it is closed when someone opens it nevertheless', async () => {
    renderChat({ [GENERAL]: { status: 404 } });

    expect(await screen.findByText('The chat is closed')).toBeInTheDocument();
  });

  it('shows the messages in the order in which they were written', async () => {
    renderChat({ [GENERAL]: list(2, OWN, HELLO) });

    expect(await screen.findByRole('link', { name: 'Marta' })).toHaveAttribute(
      'href',
      '/people/marta',
    );
    expect(texts().map((text) => text.textContent)).toEqual([
      'Which cube do you use?',
      'An old one.',
    ]);
    expect(screen.queryByRole('button', { name: 'Older messages' })).not.toBeInTheDocument();
  });

  it('looks for new messages by itself', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { answers } = renderChat({ [GENERAL]: list(1, HELLO) });
    await screen.findByText('Which cube do you use?');

    answers[GENERAL] = list(2, written('new', 'marta', 'Nobody?'), HELLO);
    await act(() => vi.advanceTimersByTimeAsync(5_000));

    expect(await screen.findByText('Nobody?')).toBeInTheDocument();
  });

  it('loads older messages, and repeats none', async () => {
    renderChat({ [GENERAL]: list(51, HELLO) });

    await userEvent.click(await screen.findByRole('button', { name: 'Older messages' }));

    const asked = () =>
      vi
        .mocked(fetch)
        .mock.calls.map(([url]) => String(url))
        .join();
    await waitFor(() => expect(asked()).toContain('limit=50&offset=50'));
    await waitFor(() => expect(log().getAllByText('Which cube do you use?')).toHaveLength(1));
  });

  it('sends a message with Enter, and shows it at once', async () => {
    const { answers, requests } = renderChat({ [GENERAL]: list(1, HELLO) });
    await screen.findByText('Which cube do you use?');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();

    await userEvent.type(await field(), 'An old one.{Shift>}{Enter}{/Shift}');
    expect(requests).not.toContain(`POST ${GENERAL}`);

    answers[`POST ${GENERAL}`] = { status: 201, body: OWN };
    answers[GENERAL] = list(2, OWN, HELLO);
    await userEvent.keyboard('{Enter}');

    expect(await log().findByText('An old one.')).toBeInTheDocument();
    expect(await field()).toHaveValue('');
    expect(requests).toContain(`POST ${GENERAL}`);
  });

  it.each([
    [429, /written a lot in a short time/],
    [403, /others do not see your profile/],
    [500, /Check your connection/],
  ])('keeps the text when the server answers with %i', async (status, reason) => {
    const { answers } = renderChat({});
    answers[`POST ${GENERAL}`] = { status };
    await userEvent.type(await field(), 'Hello{Enter}');

    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(await field()).toHaveValue('Hello');
  });

  it.each([
    [{ is_public: false, is_hidden: false }, /your profile is private/],
    [{ is_public: true, is_hidden: true }, /has hidden your profile/],
  ])('lets nobody write whom others do not see', async (visibility, reason) => {
    setAuthState('authenticated', { ...testUser, ...visibility });
    renderChat({ [GENERAL]: list(1, HELLO) });

    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(await screen.findByText('Which cube do you use?')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('has another room, which it keeps in the address', async () => {
    const { router } = renderChat({
      [GENERAL]: list(1, HELLO),
      [QUESTIONS]: list(1, written('question', 'marta', 'What is a slice move?')),
    });
    await userEvent.type(await field(), 'Unfinished');

    await userEvent.click(screen.getByRole('button', { name: 'Questions' }));

    expect(await screen.findByText('What is a slice move?')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?room=QUESTIONS');
    expect(await field()).toHaveValue('');
  });

  it('reports a message of someone else', async () => {
    const { answers, requests } = renderChat({ [GENERAL]: list(2, OWN, HELLO) });
    answers['POST /chat/messages/hello/report'] = { status: 204 };
    expect(await screen.findAllByRole('button', { name: /^Report this message/ })).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: 'Report this message of Marta' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Report a message of Marta' }));
    await userEvent.type(dialog.getByRole('textbox'), 'Too curious');
    await userEvent.click(dialog.getByRole('button', { name: 'Send report' }));

    expect((await screen.findAllByText('Report sent'))[0]).toBeInTheDocument();
    expect(requests).toContain('POST /chat/messages/hello/report');
  });

  it.each([
    ['a message of their own', false, 'Delete this message', 'DELETE /chat/messages/own'],
    [
      'any message as an administrator',
      true,
      'Delete this message of Marta',
      'DELETE /admin/messages/hello',
    ],
  ])('lets users delete %s', async (_, isAdmin, name, request) => {
    const { answers, requests } = renderChat({
      ...account(isAdmin),
      [GENERAL]: list(2, OWN, HELLO),
    });
    await userEvent.click(await screen.findByRole('button', { name }));
    const dialog = within(screen.getByRole('dialog'));

    await userEvent.click(dialog.getByRole('button', { name: 'Delete message' }));
    expect(await dialog.findByText(/The message was not deleted/)).toBeInTheDocument();

    answers[request] = { status: 204 };
    await userEvent.click(dialog.getByRole('button', { name: 'Delete message' }));

    await waitFor(() => expect(texts()).toHaveLength(1));
    expect(requests).toContain(request);
  });
});
