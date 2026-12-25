import { countOf } from '@/shared/lib/countOf';
import { Button, ButtonLink } from '@/shared/ui';

import { type Drill, drillPath } from '../lib/drills';
import { CASE_GROUPS, CASES } from '../lib/questions';
import { toggleGroup, useChosenGroups } from '../model/chosenGroups';
import { SetupChoice } from './SetupChoice';
import { SheetFilter } from './SheetFilter';

interface CaseChoiceProps {
  drill: Drill;
  isPhone: boolean;
}

/** The cases that "Name the case" asks for, and the way into the drill. */
export function CaseChoice({ drill, isPhone }: CaseChoiceProps) {
  const { cases, isChosen } = useChosenGroups();
  const isEmpty = cases.length === 0;

  return (
    <SetupChoice
      title="Cases"
      summary={
        isEmpty
          ? 'Choose at least one group'
          : `${cases.length} of ${countOf(CASES.length, 'case')}`
      }
      choose="Choose cases"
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
      {CASE_GROUPS.map(({ name, label }) => (
        <SheetFilter key={name} selected={isChosen(name)} onSelect={() => toggleGroup(name)}>
          {label}
        </SheetFilter>
      ))}
    </SetupChoice>
  );
}
