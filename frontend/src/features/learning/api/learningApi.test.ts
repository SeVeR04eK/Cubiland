import { afterEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '@/features/identity/test/fixtures';
import { clearAccessToken, setAccessToken } from '@/services/api';

import { course, lesson } from '../test/fixtures';
import { fetchCourses, fetchLesson } from './learningApi';

describe('fetchCourses', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('loads every page of the catalog', async () => {
    const all = Array.from({ length: 101 }, (_, index) => ({ ...course, id: `course-${index}` }));
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const query = new URL(String(input), 'http://localhost').searchParams;
      const offset = Number(query.get('offset'));
      const items = all.slice(offset, offset + Number(query.get('limit')));
      return jsonResponse(200, { items, pagination: { total: all.length } });
    });
    vi.stubGlobal('fetch', fetchMock);

    expect(await fetchCourses()).toEqual(all);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('fetchLesson', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearAccessToken();
  });

  it('says who is asking, because some lessons need Premium', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse(200, lesson));
    vi.stubGlobal('fetch', fetchMock);
    setAccessToken('token');

    await fetchLesson('cross');

    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get('Authorization')).toBe('Bearer token');
  });
});
