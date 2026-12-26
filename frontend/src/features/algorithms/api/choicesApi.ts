import { apiRequest } from '@/services/api';

/** Chooses the moves for a case, or goes back to the usual ones. */
export function saveChoice(caseId: string, moves: string | undefined): Promise<void> {
  const path = `/algorithms/${caseId}/choice`;
  return moves
    ? apiRequest(path, { method: 'PUT', body: { moves } })
    : apiRequest(path, { method: 'DELETE' });
}
