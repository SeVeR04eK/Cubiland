import { t } from '@lingui/core/macro';

import { saveChoice } from '../api/choicesApi';
import { choicesQuery } from '../api/queries';
import type { ChosenMoves } from '../api/types';
import { type Algorithm, withMoves } from '../lib/algorithms';
import { useCaseEntries } from './useCaseEntries';
import { setVisitorChoice, useVisitorChoices } from './visitorChoices';

export interface OwnAlgorithms {
  /** The case with the moves that the user has chosen for it, otherwise with the usual ones. */
  of: (algorithm: Algorithm) => Algorithm;
  choose: (algorithm: Algorithm, moves: string) => void;
  /** Until then, the usual moves stand in for those of the user. */
  isLoading: boolean;
}

/** The algorithms that a user or a visitor solves the cases with. */
export function useOwnAlgorithms(): OwnAlgorithms {
  const ofVisitor = useVisitorChoices(({ choices }) => choices);
  const { signedIn, entries, isLoading, set } = useCaseEntries<ChosenMoves>({
    query: choicesQuery(),
    save: (caseId, entry) => saveChoice(caseId, entry?.moves),
    loadFailure: {
      title: t`Your choice of algorithms did not load`,
      description: t`Every case shows its usual moves.`,
    },
    saveFailure: (title) => t`${title} could not be changed`,
  });
  const choices = signedIn ? entries : ofVisitor;

  return {
    of: (algorithm) =>
      withMoves(algorithm, choices?.find(({ case_id }) => case_id === algorithm.id)?.moves),
    choose(algorithm, moves) {
      const { id, ways } = algorithm;
      // The usual algorithm needs no entry, so that it can still change for the better.
      const entry = moves === ways[0]!.moves ? undefined : { case_id: id, moves };
      if (signedIn) set(algorithm, entry);
      else setVisitorChoice(id, entry);
    },
    isLoading,
  };
}
