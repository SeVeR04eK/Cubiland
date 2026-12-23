import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';

import { useAuthStore } from '@/features/identity';
import { useMounted } from '@/shared/lib/useMounted';
import {
  Button,
  Card,
  ErrorState,
  LoadingState,
  SelectField,
  StatusMessage,
  Switch,
  toast,
} from '@/shared/ui';

import { type TimerSettings, timerSettingsQuery, updateTimerSettings } from '../api/settingsApi';
import styles from './TimerPreferences.module.css';

type Options<Key extends keyof TimerSettings> = { value: TimerSettings[Key]; label: string }[];

const INSPECTIONS: Options<'inspection'> = [
  { value: 'OFF', label: 'Off' },
  { value: '15S', label: '15s' },
  { value: '17S', label: '17s' },
];
const STOP_TRIGGERS: Options<'stop_trigger'> = [
  { value: 'ANY_KEY', label: 'Space release / any key' },
  { value: 'SPACE', label: 'Space release / Space' },
];
const HOLD_DURATIONS: Options<'hold_duration_ms'> = [
  { value: 0, label: '0.00 seconds' },
  { value: 300, label: '0.30 seconds' },
  { value: 550, label: '0.55 seconds' },
];
const PRECISIONS: Options<'time_precision'> = [
  { value: 'CENTISECONDS', label: '0.01 seconds' },
  { value: 'MILLISECONDS', label: '0.001 seconds' },
  { value: 'SECONDS', label: '1 second' },
];
const TIME_PENALTIES: Options<'time_penalties'> = [
  { value: 'INSPECTION_AND_MANUAL', label: 'Inspection + manual (+2 / DNF)' },
  { value: 'MANUAL', label: 'Manual only (+2 / DNF)' },
];

const TITLE = 'Timer preferences';
const NOT_SAVED = 'Your preferences were not saved. Try again.';

/** The form for the timer's settings. */
export function TimerPreferences() {
  const query = useQuery(timerSettingsQuery());

  if (query.data) return <PreferencesForm saved={query.data} />;
  if (query.isError) {
    return (
      <ErrorState
        title={TITLE}
        message="Your preferences could not be loaded."
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <LoadingState title={TITLE} description="Loading your preferences…" />;
}

/** The changes that differ from these settings. */
function without(changes: Partial<TimerSettings>, settings: TimerSettings): Partial<TimerSettings> {
  return Object.fromEntries(
    Object.entries(changes).filter(
      ([name, value]) => value !== settings[name as keyof TimerSettings],
    ),
  );
}

function PreferencesForm({ saved }: { saved: TimerSettings }) {
  const queryClient = useQueryClient();
  const isMounted = useMounted();
  // Only what the user changed, so that saving leaves the rest alone.
  const [changes, setChanges] = useState<Partial<TimerSettings>>({});
  const [status, setStatus] = useState<'editing' | 'saving' | 'saved' | 'failed'>('editing');
  const values = { ...saved, ...changes };

  function change(changed: Partial<TimerSettings>) {
    setChanges((current) => ({ ...current, ...changed }));
    if (status !== 'saving') setStatus('editing');
  }

  // One after the other, also from a form that was left and opened again, so
  // that the answers come in the order in which the server saved them.
  const update = useMutation({
    mutationFn: updateTimerSettings,
    scope: { id: 'timer-settings' },
    networkMode: 'always',
    onMutate: () => useAuthStore.getState().user?.id,
    onSuccess: async (updated, _sent, userId) => {
      // Someone else may have signed in by the time the server answers.
      if (useAuthStore.getState().user?.id !== userId) return;
      const { queryKey } = timerSettingsQuery();
      // An answer from before the change must not replace this one.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, updated);
    },
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const sent = without(changes, saved);
    if (Object.keys(sent).length === 0) {
      setChanges({});
      setStatus('saved');
      return;
    }

    const userId = useAuthStore.getState().user?.id;
    setStatus('saving');
    try {
      const updated = await update.mutateAsync(sent);
      // Keeps what the user changed again in the meantime.
      setChanges((current) => without(current, updated));
      setStatus('saved');
    } catch {
      if (isMounted()) setStatus('failed');
      // The form is gone, so say it where the user is now.
      else if (useAuthStore.getState().user?.id === userId) toast.error(NOT_SAVED);
    }
  }

  return (
    <Card as="section" title={TITLE} headingLevel={2}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.column}>
          <SelectField
            label="WCA Inspection"
            options={INSPECTIONS}
            value={values.inspection}
            onChange={(inspection) => change({ inspection })}
          />
          <SelectField
            label="Timer start / stop"
            options={STOP_TRIGGERS}
            value={values.stop_trigger}
            onChange={(stop_trigger) => change({ stop_trigger })}
          />
          <SelectField
            label="Hold duration"
            options={HOLD_DURATIONS}
            value={values.hold_duration_ms}
            onChange={(hold_duration_ms) => change({ hold_duration_ms })}
          />
          <SelectField
            label="Precision"
            options={PRECISIONS}
            value={values.time_precision}
            onChange={(time_precision) => change({ time_precision })}
          />
        </div>

        <div className={styles.column}>
          {/* What has no effect without inspection keeps its value, but cannot be changed. */}
          <SelectField
            label="Time penalties"
            options={TIME_PENALTIES}
            value={values.time_penalties}
            disabled={values.inspection !== '15S'}
            onChange={(time_penalties) => change({ time_penalties })}
          />
          <div className={styles.switches}>
            <Switch
              label="Inspection alerts · 8s and 12s"
              checked={values.inspection_alerts}
              disabled={values.inspection === 'OFF'}
              onChange={(inspection_alerts) => change({ inspection_alerts })}
            />
            <Switch
              label="Inspection countdown"
              checked={values.inspection_countdown}
              disabled={values.inspection === 'OFF'}
              onChange={(inspection_countdown) => change({ inspection_countdown })}
            />
            <Switch
              label="Auto-save solves"
              checked={values.auto_save_solves}
              onChange={(auto_save_solves) => change({ auto_save_solves })}
            />
          </div>
        </div>

        <div className={styles.hints}>
          <p>
            WCA mode: +2 after 15s; DNF after 17s. The 17s option is for practice and gives no
            penalty.
          </p>
          <p>Hold to arm, release to start. Choose how to stop above.</p>
        </div>

        <Button
          type="submit"
          className={styles.save}
          loading={status === 'saving'}
          loadingLabel="Saving…"
        >
          Save preferences
        </Button>
        <div className={styles.status}>
          {status === 'saved' && Object.keys(changes).length === 0 ? (
            <StatusMessage tone="success">Your preferences have been saved.</StatusMessage>
          ) : status === 'failed' ? (
            <StatusMessage tone="error">{NOT_SAVED}</StatusMessage>
          ) : (
            <p className={styles.note}>Choose your defaults, then save your preferences.</p>
          )}
        </div>
      </form>
    </Card>
  );
}
