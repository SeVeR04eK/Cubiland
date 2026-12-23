import { afterEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '@/features/identity/test/fixtures';

import { course } from '../test/fixtures';
import { fetchCourses } from './learningApi';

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
