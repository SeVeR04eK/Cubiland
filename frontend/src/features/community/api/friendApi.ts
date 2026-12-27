import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

import type { Board, Person } from './leaderboardApi';

/** Two users are friends once both agree. Until then, one of them asks. */
export type Friendship = 'NONE' | 'ASKED' | 'ASKS_YOU' | 'FRIENDS';

export interface Friend {
  person: Person;
  /** Without the boards that there is nothing for. */
  bests: Partial<Record<Board, number>>;
}

export interface FriendOverview {
  /** The user, to be compared with them. */
  user: Friend;
  friends: Friend[];
  /** Who asks the user, and whom the user has asked. */
  requests: Person[];
  asked: Person[];
  link_code: string;
}

/** Everything that changes with a friendship. */
export const FRIENDS_KEY = ['friends'];

const path = (username: string) => `/friends/${encodeURIComponent(username)}`;

export const friendsQuery = () =>
  queryOptions({
    queryKey: [...FRIENDS_KEY, 'all'],
    queryFn: ({ signal }) => apiRequest<FriendOverview>('/friends', { signal }),
    // Every solve can change it, also those of the friends.
    staleTime: 0,
  });

/** How many users wait for an answer. */
export const friendRequestsQuery = () =>
  queryOptions({
    queryKey: [...FRIENDS_KEY, 'requests'],
    queryFn: async ({ signal }) =>
      (await apiRequest<{ count: number }>('/friend-requests', { signal })).count,
  });

export const friendshipQuery = (username: string) =>
  queryOptions({
    queryKey: [...FRIENDS_KEY, 'with', username.toLowerCase()],
    queryFn: async ({ signal }) =>
      (await apiRequest<{ friendship: Friendship }>(path(username), { signal })).friendship,
    staleTime: 0,
  });

/** Asks someone, or agrees to their request. */
export const addFriend = (username: string) =>
  apiRequest<{ friendship: Friendship }>(path(username), { method: 'PUT' });

/** Ends a friendship, refuses a request or takes back one's own. */
export const removeFriend = (username: string) =>
  apiRequest<void>(path(username), { method: 'DELETE' });

/** The link from before no longer works. */
export const renewFriendLink = () =>
  apiRequest<{ link_code: string }>('/friend-links', { method: 'POST' });

/** Who sent a link. Visitors see it too. */
export const inviterQuery = (code: string) =>
  queryOptions({
    queryKey: ['friend-links', code],
    queryFn: ({ signal }) =>
      apiRequest<Person>('/friend-links/open', { method: 'POST', body: { code }, signal }),
  });

export const acceptFriendLink = (code: string) =>
  apiRequest<Person>('/friend-links/accept', { method: 'POST', body: { code } });
