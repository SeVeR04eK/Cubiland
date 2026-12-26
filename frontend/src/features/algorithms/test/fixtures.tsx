import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';

import { jsonResponse } from '@/features/identity/test/fixtures';
import { DEFAULT_TIMER_SETTINGS } from '@/features/settings';
import { createTestClient } from '@/features/solving/test/fixtures';
import { Toaster } from '@/shared/ui';

import type { Attempt, Mark } from '../api/types';

/** Attempts a minute apart, newest first as the API lists them. */
export function attemptsAt(caseId: string, newestFirst: number[]): Attempt[] {
  return newestFirst.map((duration_ms, index) => {
    const performed_at = new Date(Date.UTC(2026, 11, 25, 12, -index)).toISOString();
    return {
      id: `${caseId}-${index}`,
      case_id: caseId,
      duration_ms,
      performed_at,
      created_at: performed_at,
    };
  });
}

/** The API with what a user has stored in memory. It fails for as long as "fails" is set. */
export function stubAlgorithmsApi(
  attempts: Attempt[] = [],
  marks: Record<string, Mark> = {},
  choices: Record<string, string> = {},
) {
  const api = {
    asked: [] as string[],
    fails: false,
    marks: new Map(Object.entries(marks)),
    choices: new Map(Object.entries(choices)),
  };
  const bestOf = (items: Attempt[]) => Math.min(...items.map(({ duration_ms }) => duration_ms));
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      const path = url.pathname.replace('/api/v1', '');
      if (path === '/users/me/settings') return jsonResponse(200, DEFAULT_TIMER_SETTINGS);
      api.asked.push(path);
      if (api.fails) return jsonResponse(500);
      if (path === '/algorithms/best-times') {
        const items = [...new Set(attempts.map(({ case_id }) => case_id))].map((case_id) => {
          const own = attempts.filter((attempt) => attempt.case_id === case_id);
          return { case_id, best_ms: bestOf(own), attempt_count: own.length };
        });
        return jsonResponse(200, { items });
      }
      if (path === '/algorithms/marks') {
        const items = [...api.marks].map(([case_id, mark]) => ({ case_id, mark }));
        return jsonResponse(200, { items });
      }
      const [, marked] = /^\/algorithms\/(.+)\/mark$/.exec(path) ?? [];
      if (marked) {
        if (init?.method === 'DELETE') api.marks.delete(marked);
        else api.marks.set(marked, (JSON.parse(String(init?.body)) as { mark: Mark }).mark);
        return new Response(null, { status: 204 });
      }
      if (path === '/algorithms/choices') {
        const items = [...api.choices].map(([case_id, moves]) => ({ case_id, moves }));
        return jsonResponse(200, { items });
      }
      const [, chosen] = /^\/algorithms\/(.+)\/choice$/.exec(path) ?? [];
      if (chosen) {
        if (init?.method === 'DELETE') api.choices.delete(chosen);
        else api.choices.set(chosen, (JSON.parse(String(init?.body)) as { moves: string }).moves);
        return new Response(null, { status: 204 });
      }
      const [, caseId] = /^\/algorithms\/(.+)\/attempts$/.exec(path) ?? [];
      if (!caseId) return jsonResponse(404);
      const own = attempts.filter(({ case_id }) => case_id === caseId);
      return jsonResponse(200, {
        items: own.slice(0, Number(url.searchParams.get('limit'))),
        attempt_count: own.length,
        best_ms: own.length > 0 ? bestOf(own) : null,
      });
    }),
  );
  return api;
}

export const renderWithQueries = (children: ReactNode) =>
  render(
    <QueryClientProvider client={createTestClient()}>
      {children}
      <Toaster />
    </QueryClientProvider>,
  );

/** Matches the media queries that have this in them. */
export const stubMedia = (matching: string) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes(matching),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
