import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { storedResult } from '../test/fixtures';
import { latestResultsQuery, showSavedResult } from './practiceApi';

const { queryKey } = latestResultsQuery();

describe('showSavedResult', () => {
  const slowSolve = storedResult({ id: 'slow', drill: 'SLOW_SOLVE' });
  const before = storedResult({ id: 'before', finished_at: '2026-12-24T10:00:00Z' });
  const after = storedResult({ id: 'after', finished_at: '2026-12-25T10:00:00Z' });

  it('replaces the result of the same drill only', () => {
    const client = new QueryClient();
    client.setQueryData(queryKey, [before, slowSolve]);
    showSavedResult(client, after);
    expect(client.getQueryData(queryKey)).toEqual([slowSolve, after]);
  });

  it('keeps a newer result', () => {
    const client = new QueryClient();
    client.setQueryData(queryKey, [after]);
    showSavedResult(client, before);
    expect(client.getQueryData(queryKey)).toEqual([after]);
  });

  it('loads the results again when they are not there yet', () => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    showSavedResult(client, after);
    expect(invalidate).toHaveBeenCalledWith({ queryKey });
  });
});
