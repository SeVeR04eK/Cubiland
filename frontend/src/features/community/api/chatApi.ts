import { infiniteQueryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

import type { Person } from './leaderboardApi';

export type Room = 'GENERAL' | 'QUESTIONS';

export interface ChatMessage {
  id: string;
  person: Person;
  text: string;
  created_at: string;
}

interface MessageList {
  /** The newest first. */
  items: ChatMessage[];
  pagination: { limit: number; offset: number; total: number };
}

const MESSAGES_ON_A_PAGE = 50;
const REFRESH_MS = 5_000;

const roomPath = (room: Room) => `/chat/rooms/${room}/messages`;
const messagePath = (id: string) => `/chat/messages/${id}`;

/** The newest messages, and older ones page by page. */
export const messagesQuery = (room: Room) =>
  infiniteQueryOptions({
    queryKey: ['chat', room],
    queryFn: ({ pageParam, signal }) =>
      apiRequest<MessageList>(`${roomPath(room)}?limit=${MESSAGES_ON_A_PAGE}&offset=${pageParam}`, {
        signal,
      }),
    initialPageParam: 0,
    getNextPageParam: ({ pagination: { limit, offset, total } }) =>
      offset + limit < total ? offset + limit : undefined,
    staleTime: 0,
    // As often as someone waits for an answer. Every page is one more request.
    refetchInterval: ({ state }) => REFRESH_MS * Math.max(1, state.data?.pages.length ?? 0),
  });

export const postMessage = (room: Room, text: string) =>
  apiRequest<ChatMessage>(roomPath(room), { method: 'POST', body: { text } });

export const deleteOwnMessage = (id: string) =>
  apiRequest<void>(messagePath(id), { method: 'DELETE' });

export const reportMessage = (id: string, text: string) =>
  apiRequest<void>(`${messagePath(id)}/report`, { method: 'POST', body: { text } });

/** Only for administrators. */
export const deleteMessage = (id: string) =>
  apiRequest<void>(`/admin/messages/${id}`, { method: 'DELETE' });
