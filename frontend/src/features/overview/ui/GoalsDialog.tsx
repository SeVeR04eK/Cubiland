import { formatNumber } from '@/shared/i18n';
import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type FormEvent, useId, useRef, useState } from 'react';

import {
  formatTarget,
  type Goal,
  type GoalChange,
  type GoalKind,
  GOALS,
  parseTime,
  useSaveGoals,
} from '@/features/solving';
import { Button, Dialog, TextField } from '@/shared/ui';

import type { Overview } from '../model/useOverview';
import styles from './GoalsDialog.module.css';

const MAX_SOLVES = 1_000;

type Texts = Partial<Record<GoalKind, string>>;

interface GoalsDialogProps extends Pick<Overview, 'times'> {
  goals: Goal[];
  open: boolean;
  onClose: () => void;
}

/** Where the user sets the goals, one of each kind. An empty field is no goal. */
export function GoalsDialog({ goals, times, open, onClose }: GoalsDialogProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const save = useSaveGoals();
  /** Only what the user has changed. */
  const [typed, setTyped] = useState<Texts>({});
  const [errors, setErrors] = useState<Texts>({});

  const targetOf = (kind: GoalKind) => goals.find((goal) => goal.kind === kind)?.target;
  const bestOf = (kind: GoalKind) =>
    times?.metrics.find(({ metric }) => metric === kind)?.best?.time_ms ?? undefined;

  function close() {
    // A request cannot be taken back once it is sent.
    if (save.isPending) return;
    save.reset();
    setTyped({});
    setErrors({});
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    const changes: GoalChange[] = [];
    const wrong: Texts = {};
    for (const { kind } of GOALS) {
      const text = typed[kind]?.trim();
      if (text === undefined) continue;
      const target = text === '' ? undefined : read(kind, text);
      const best = bestOf(kind);
      if (target === null) {
        wrong[kind] =
          kind === 'SOLVES_A_DAY'
            ? t`Type a number up to ${formatNumber(MAX_SOLVES)}.`
            : t`Type a time, such as 19.99.`;
      } else if (target !== targetOf(kind)) {
        if (target !== undefined && best !== undefined && best < target) {
          wrong[kind] = t`You have been faster already: ${formatTarget(best)}.`;
        } else {
          changes.push({ kind, target });
        }
      }
    }
    setErrors(wrong);
    const first = GOALS.find(({ kind }) => wrong[kind]);
    if (first) {
      formRef.current?.querySelector<HTMLInputElement>(`[name="${first.kind}"]`)?.focus();
    } else if (changes.length === 0) {
      close();
    } else {
      save.mutate(changes, {
        onSuccess: () => {
          setTyped({});
          onClose();
        },
      });
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t`Your goals`}
      description={t`Leave a field empty for no goal.`}
      status={
        save.isError
          ? { tone: 'error', message: t`Your goals could not be saved. Try again.` }
          : undefined
      }
      actions={
        <>
          <Button type="submit" form={formId} loading={save.isPending} loadingLabel={t`Saving`}>
            <Trans>Save goals</Trans>
          </Button>
          <Button kind="secondary" disabled={save.isPending} onClick={close}>
            <Trans>Cancel</Trans>
          </Button>
        </>
      }
      className={styles.dialog}
    >
      <form ref={formRef} id={formId} noValidate className={styles.form} onSubmit={submit}>
        {GOALS.map(({ kind, label }, index) => {
          const isDaily = kind === 'SOLVES_A_DAY';
          const target = targetOf(kind);
          const text = typed[kind] ?? (target === undefined ? '' : write(kind, target));
          return (
            <TextField
              key={kind}
              data-autofocus={index === 0 || undefined}
              label={isDaily ? label : t`${label} under`}
              name={kind}
              inputMode={isDaily ? 'numeric' : 'decimal'}
              autoComplete="off"
              value={text}
              hint={isDaily ? undefined : hintFor(typed[kind], bestOf(kind))}
              error={errors[kind]}
              readOnly={save.isPending}
              className={isDaily ? styles.daily : undefined}
              onChange={(event) => {
                setTyped({ ...typed, [kind]: event.target.value });
                setErrors({ ...errors, [kind]: undefined });
              }}
            />
          );
        })}
      </form>
    </Dialog>
  );
}

const write = (kind: GoalKind, target: number) =>
  kind === 'SOLVES_A_DAY' ? String(target) : formatTarget(target);

/** The target that was typed; null if it is none. */
function read(kind: GoalKind, text: string): number | null {
  if (kind !== 'SOLVES_A_DAY') return parseTime(text);
  const count = /^\d{1,4}$/.test(text) ? Number(text) : 0;
  return count >= 1 && count <= MAX_SOLVES ? count : null;
}

/** How a time without a point is read, otherwise what there is to beat. */
function hintFor(typed: string | undefined, best: number | undefined): string | undefined {
  const target = /^\s*\d{3,}\s*$/.test(typed ?? '') ? parseTime(typed!) : null;
  if (target !== null) return t`That is ${formatTarget(target)}.`;
  return best === undefined ? undefined : t`Your best is ${formatTarget(best)}.`;
}
