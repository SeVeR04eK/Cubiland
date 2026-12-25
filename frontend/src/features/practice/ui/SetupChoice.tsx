import { type ReactNode, useId, useState } from 'react';

import { Button, Dialog, LinkButton } from '@/shared/ui';

import styles from './SetupChoice.module.css';

interface SetupChoiceProps {
  /** What is chosen, such as "Cases". */
  title: string;
  /** What is chosen now, in a few words. */
  summary: string;
  /** Opens the choice on a phone, where it does not fit into the card. */
  choose: string;
  /** The button that starts the drill. */
  start: ReactNode;
  isPhone: boolean;
  /** The buttons to choose from. */
  children: ReactNode;
}

/** What a drill can be done with, above the button that starts it. */
export function SetupChoice({
  title,
  summary,
  choose,
  start,
  isPhone,
  children,
}: SetupChoiceProps) {
  const [isChoosing, setIsChoosing] = useState(false);
  const titleId = useId();
  const choices = (
    <div role="group" aria-labelledby={titleId} className={styles.choices}>
      {children}
    </div>
  );

  if (!isPhone) {
    return (
      <>
        <h3 id={titleId} className={styles.title}>
          {title}
        </h3>
        {choices}
        <div className={styles.start}>
          {start}
          <p role="status" className={styles.summary}>
            {summary}
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <div className={styles.line}>
        <p className={styles.summary}>{summary}</p>
        <LinkButton onClick={() => setIsChoosing(true)}>{choose}</LinkButton>
      </div>
      {start}
      <Dialog
        open={isChoosing}
        onClose={() => setIsChoosing(false)}
        sheet
        closeLabel="Close"
        title={<span id={titleId}>{title}</span>}
        description={summary}
        actions={<Button onClick={() => setIsChoosing(false)}>Done</Button>}
      >
        {choices}
      </Dialog>
    </>
  );
}
