import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import type { ReactNode } from 'react';

import type { LoginLocationState } from '@/features/identity';
import { useTimeDecimals } from '@/features/settings';
import { Button, ButtonLink, StatusMessage, TextLink } from '@/shared/ui';

import { type Drill, drillPath } from '../lib/drills';
import type { FinishedDrill } from '../model/finishedDrill';
import { useSaveResult } from '../model/useSaveResult';
import styles from './ResultFrame.module.css';

interface ResultFrameProps {
  drill: Drill;
  finished: FinishedDrill;
  /** What to do with the result. */
  advice: string;
  /** The buttons; the first one is what the advice leads to. */
  actions: ReactNode;
  /** The attempts, one by one. */
  children: ReactNode;
}

/** The result of any drill: the outcome, what comes next, and whether it is saved. */
export function ResultFrame({ drill, finished, advice, actions, children }: ResultFrameProps) {
  const decimals = useTimeDecimals();
  const { isSaving, hasFailed, save } = useSaveResult(finished);

  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        <div>
          <h1 className={styles.title}>{drill.outcome(finished.result, decimals)}</h1>
          <p className={styles.advice}>{advice}</p>
        </div>
        <div className={styles.actions}>{actions}</div>
      </div>
      <div data-ground="sheet" className={styles.sheet}>
        {hasFailed && (
          <div className={styles.unsaved}>
            <StatusMessage tone="error">
              <Trans>This result is not saved yet.</Trans>
            </StatusMessage>
            <Button
              kind="secondary"
              size="small"
              loading={isSaving}
              loadingLabel={t`Saving`}
              onClick={save}
            >
              <Trans>Save it again</Trans>
            </Button>
          </div>
        )}
        {children}
        {finished.userId === null && <AccountNote slug={drill.slug} />}
      </div>
    </main>
  );
}

function AccountNote({ slug }: { slug: string }) {
  const state: LoginLocationState = { from: drillPath(slug) };
  return (
    <section className={styles.note}>
      <h2 className={styles.noteTitle}>
        <Trans>This result is not saved</Trans>
      </h2>
      <p className={styles.noteText}>
        <Trans>
          You lose it when you leave Cubiland. With a free account, each drill shows how it went the
          last time.
        </Trans>
      </p>
      <div className={styles.noteActions}>
        <ButtonLink to="/register" state={state} kind="secondary" size="small">
          <Trans>Create account</Trans>
        </ButtonLink>
        <TextLink to="/login" state={state}>
          <Trans>Sign in</Trans>
        </TextLink>
      </div>
    </section>
  );
}
