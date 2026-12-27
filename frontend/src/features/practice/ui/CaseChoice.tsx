import { plural, t } from '@lingui/core/macro';

import { Button, ButtonLink, Choice, Filter } from '@/shared/ui';

import { type Drill, drillPath } from '../lib/drills';
import { CASE_GROUPS, CASES } from '../lib/questions';
import { chooseSet, toggleGroup, useChosenGroups } from '../model/chosenGroups';
import { SetupChoice } from './SetupChoice';

const SETS = [
  { value: 'PLL', label: 'PLL' },
  { value: 'OLL', label: 'OLL' },
] as const;

interface CaseChoiceProps {
  drill: Drill;
  isPhone: boolean;
}

/** The cases that "Name the case" asks for, and the way into the drill. */
export function CaseChoice({ drill, isPhone }: CaseChoiceProps) {
  const { set, cases, isChosen } = useChosenGroups();
  const isEmpty = cases.length === 0;

  return (
    <SetupChoice
      title={t`Cases`}
      kind={<Choice label={t`Kind of case`} options={SETS} value={set} onChange={chooseSet} />}
      summary={
        isEmpty
          ? t`Choose at least one group`
          : plural(CASES[set].length, {
              one: `${cases.length} of # case`,
              other: `${cases.length} of # cases`,
            })
      }
      choose={t`Choose cases`}
      start={
        // A link cannot be switched off.
        isEmpty ? (
          <Button aria-disabled fullWidth={isPhone}>
            {drill.start}
          </Button>
        ) : (
          <ButtonLink to={drillPath(drill.slug, 'run')} fullWidth={isPhone}>
            {drill.start}
          </ButtonLink>
        )
      }
      isPhone={isPhone}
    >
      {CASE_GROUPS[set].map(({ name, label }) => (
        <Filter key={name} selected={isChosen(name)} onSelect={() => toggleGroup(name)}>
          {label}
        </Filter>
      ))}
    </SetupChoice>
  );
}
