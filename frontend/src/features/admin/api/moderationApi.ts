import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

/** A profile with everything in it that can be wrong. */
export interface ModeratedPerson {
  username: string;
  display_name: string;
  avatar_media_id: string | null;
  bio: string | null;
  hidden_at: string | null;
}

export interface ProfileReport {
  id: string;
  person: ModeratedPerson;
  text: string;
  /** A copy of the message that it is about, or null for the profile. */
  message: { id: string; text: string } | null;
  /** A username. */
  reported_by: string;
  created_at: string;
}

/** The start of the keys below, so that both can be loaded again at once. */
export const MODERATION = ['admin', 'moderation'];

export const reportsQuery = () =>
  queryOptions({
    queryKey: [...MODERATION, 'reports'],
    queryFn: async ({ signal }) =>
      (await apiRequest<{ items: ProfileReport[] }>('/admin/reports', { signal })).items,
  });

export const hiddenPeopleQuery = () =>
  queryOptions({
    queryKey: [...MODERATION, 'hidden'],
    queryFn: async ({ signal }) =>
      (await apiRequest<{ items: ModeratedPerson[] }>('/admin/people/hidden', { signal })).items,
  });

export const dismissReport = (id: string) =>
  apiRequest<void>(`/admin/reports/${id}`, { method: 'DELETE' });

/** Also settles every report about it. */
export const deleteMessage = (id: string) =>
  apiRequest<void>(`/admin/messages/${id}`, { method: 'DELETE' });

export const hidePerson = (username: string) =>
  apiRequest<void>(`/admin/people/${username}/hide`, { method: 'POST' });

export const unhidePerson = (username: string) =>
  apiRequest<void>(`/admin/people/${username}/unhide`, { method: 'POST' });
