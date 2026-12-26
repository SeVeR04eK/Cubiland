import { apiRequest } from '@/services/api';

import type { Mark } from './types';

/** Marks a case, or takes its mark away. */
export function saveMark(caseId: string, mark: Mark | undefined): Promise<void> {
  const path = `/algorithms/${caseId}/mark`;
  return mark
    ? apiRequest(path, { method: 'PUT', body: { mark } })
    : apiRequest(path, { method: 'DELETE' });
}
