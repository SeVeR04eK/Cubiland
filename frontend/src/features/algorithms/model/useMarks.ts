import { t } from '@lingui/core/macro';

import { saveMark } from '../api/marksApi';
import { marksQuery } from '../api/queries';
import type { CaseMark, Mark } from '../api/types';
import type { Algorithm } from '../lib/algorithms';
import { useCaseEntries } from './useCaseEntries';

export interface CaseMarks {
  of: (caseId: string) => Mark | undefined;
  set: (algorithm: Algorithm, mark: Mark | undefined) => void;
}

/** What a user who is signed in says about the cases. Undefined until it has loaded. */
export function useMarks(): CaseMarks | undefined {
  const { entries, set } = useCaseEntries<CaseMark>({
    query: marksQuery(),
    save: (caseId, entry) => saveMark(caseId, entry?.mark),
    loadFailure: {
      title: t`What you have learned did not load`,
      description: t`The algorithms are all here.`,
    },
    saveFailure: (title) => t`${title} could not be marked`,
  });

  if (!entries) return undefined;
  return {
    of: (caseId) => entries.find(({ case_id }) => case_id === caseId)?.mark,
    set: (algorithm, mark) => set(algorithm, mark && { case_id: algorithm.id, mark }),
  };
}
