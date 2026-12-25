import { useState } from 'react';

import { countOf } from '@/shared/lib/countOf';
import { Button, ButtonLink, Dialog, Filter, LinkButton } from '@/shared/ui';

import { CASE_GROUPS, CASES } from '../lib/questions';
import { toggleGroup, useChosenGroups } from '../model/chosenGroups';
import styles from './CaseChoice.module.css';

interface CaseChoiceProps {
  /** Where the drill is, and what the button there says. */
  to: string;
  start: string;
  /** Has the groups in a dialog, because they do not fit into the card. */
  isPhone: boolean;
}

/** The cases that "Name the case" asks for, and the way into the drill. */
export function CaseChoice({ to, start, isPhone }: CaseChoiceProps) {
  const { cases } = useChosenGroups();
  const [isChoosing, setIsChoosing] = useState(false);
  const isEmpty = cases.length === 0;
  const count = isEmpty
    ? 'Choose at least one group'
    : `${cases.length} of ${countOf(CASES.length, 'case')}`;

  // A link cannot be switched off.
  const startButton = isEmpty ? (
    <Button aria-disabled fullWidth={isPhone} aria-describedby="case-count">
      {start}
    </Button>
  ) : (
    <ButtonLink to={to} fullWidth={isPhone}>
      {start}
    </ButtonLink>
  );

  if (!isPhone) {
    return (
      <>
        <h3 id="cases" className={styles.title}>
          Cases
        </h3>
        <Groups />
        <div className={styles.start}>
          {startButton}
          <p id="case-count" role="status" className={styles.count}>
            {count}
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <div className={styles.summary}>
        <p id="case-count" className={styles.count}>
          {count}
        </p>
        <LinkButton onClick={() => setIsChoosing(true)}>Choose cases</LinkButton>
      </div>
      {startButton}
      <Dialog
        open={isChoosing}
        onClose={() => setIsChoosing(false)}
        sheet
        closeLabel="Close"
        title={<span id="cases">Cases</span>}
        description={count}
        actions={<Button onClick={() => setIsChoosing(false)}>Done</Button>}
      >
        <Groups />
      </Dialog>
    </>
  );
}

function Groups() {
  const { isChosen } = useChosenGroups();
  return (
    <div role="group" aria-labelledby="cases" className={styles.groups}>
      {CASE_GROUPS.map(({ name, label }) => (
        <Filter
          key={name}
          selected={isChosen(name)}
          onSelect={() => toggleGroup(name)}
          className={styles.group}
        >
          {label}
        </Filter>
      ))}
    </div>
  );
}
