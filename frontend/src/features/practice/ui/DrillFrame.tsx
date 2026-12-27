import { Trans } from '@lingui/react/macro';
import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { ScrollRestoration } from 'react-router';

import { cx } from '@/shared/lib/cx';
import { ButtonLink } from '@/shared/ui';

import { type Drill, drillPath } from '../lib/drills';
import styles from './DrillFrame.module.css';

export interface DrillProgress {
  /** What is counted, such as "Scramble". */
  /** Such as "Question 3 of 10". */
  placeOf: (number: number, total: number) => string;
  total: number;
  /** Whether each one so far succeeded. The next one is the current one. */
  done: readonly boolean[];
  /** The last one that is done is still looked at. */
  isLastShown?: boolean;
}

interface DrillFrameProps {
  drill: Drill;
  /** Left out for a drill with a single step. */
  progress?: DrillProgress;
  /** Leaves only the drill itself on the screen. */
  bare?: boolean;
  children: ReactNode;
}

/** A drill has the whole screen: how far it is, a way out, and nothing else around it. */
export function DrillFrame({ drill, progress, bare = false, children }: DrillFrameProps) {
  // The keys of a drill need the focus in it. A click beside its buttons leaves it here.
  const page = useRef<HTMLElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) page.current?.focus({ preventScroll: true });
  }, []);

  return (
    <main ref={page} tabIndex={-1} data-ground="mat" className={styles.page}>
      <header className={cx(styles.head, bare && styles.hidden)}>
        {progress ? <Progress {...progress} /> : <p className={styles.count}>{drill.title}</p>}
        <ButtonLink
          to={drillPath(drill.slug)}
          replace
          kind="secondary"
          size="small"
          icon={<X size={18} />}
        >
          <Trans>Stop</Trans>
        </ButtonLink>
      </header>
      {children}
      <ScrollRestoration />
    </main>
  );
}

function Progress({ placeOf, total, done, isLastShown = false }: DrillProgress) {
  const current = isLastShown ? done.length - 1 : done.length;
  return (
    <div className={styles.progress}>
      <span aria-hidden="true" className={styles.stickers}>
        {Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            className={cx(
              styles.sticker,
              done[index] === true && (index === current ? styles.justRight : styles.right),
              done[index] === false && styles.wrong,
              index === done.length && !isLastShown && styles.current,
            )}
          />
        ))}
      </span>
      <p role="status" className={cx(styles.count, styles.besideStickers)}>
        {placeOf(Math.min(current + 1, total), total)}
      </p>
    </div>
  );
}
