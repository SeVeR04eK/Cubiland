import { LOCALE } from '@/shared/i18n';
import { ph, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useAuthStore } from '@/features/identity';
import { isSameClock, localTimeZone } from '@/shared/lib/timeZone';
import { LinkButton, Switch, TextField, toast } from '@/shared/ui';

import { type ReminderSchedule, reminderQuery, saveReminder } from '../api/remindersApi';
import styles from './LessonReminders.module.css';

/** Weekdays by their number, from Monday. The first of January 2024 was one. */
const DAYS = [1, 2, 3, 4, 5, 6, 7].map((day) => {
  const date = new Date(2024, 0, day);
  const name = (weekday: 'long' | 'short') => date.toLocaleDateString(LOCALE, { weekday });
  return { day, name: name('long'), short: name('short') };
});

/** What the user sees first. Three days leave time to practise in between. */
const suggestion = (): ReminderSchedule => ({
  weekdays: [1, 3, 5],
  time: '18:00',
  time_zone: localTimeZone(),
});

/** Lets the user choose when an email reminds them of their next lesson. */
export function LessonReminders({ headingClassName }: { headingClassName?: string }) {
  const queryClient = useQueryClient();
  const { queryKey } = reminderQuery();
  const stored = useQuery(reminderQuery());
  const save = useMutation({
    mutationFn: saveReminder,
    // One after the other, so that the last change is the one that stays.
    scope: { id: 'reminder' },
    onMutate: () => useAuthStore.getState().user?.id,
    onSuccess: async (updated, _sent, userId) => {
      // Someone else may have signed in by the time the server answers.
      if (useAuthStore.getState().user?.id !== userId) return;
      // An answer from before the change must not replace this one.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, updated);
    },
    onError: () => {
      toast.error(t`Your reminders were not changed`, {
        description: t`Check your connection, then try again.`,
      });
    },
  });
  const schedule = save.isPending ? save.variables : (stored.data ?? null);

  return (
    <section aria-labelledby="lesson-reminders">
      <div className={styles.head}>
        <h2 id="lesson-reminders" className={headingClassName}>
          <Trans>Lesson reminders</Trans>
        </h2>
        <Switch
          label={t`Lesson reminders`}
          describedBy="lesson-reminders-text"
          checked={schedule !== null}
          // What is stored is not known until it has loaded.
          disabled={stored.data === undefined}
          onChange={(isOn) => save.mutate(isOn ? suggestion() : null)}
        />
      </div>
      <p id="lesson-reminders-text" className={styles.explanation}>
        <Trans>
          If on, an email names your next lesson on the days that you choose. You get none on a day
          on which you have already done a lesson. After five emails without a lesson, they stop.
        </Trans>
      </p>
      {(stored.isError || stored.isPaused) && stored.data === undefined && (
        <p className={styles.explanation}>
          <Trans>
            Your reminders could not be loaded.{' '}
            <LinkButton onClick={() => void stored.refetch()}>Load again</LinkButton>
          </Trans>
        </p>
      )}
      {schedule && (
        <Schedule
          schedule={schedule}
          onChange={(change) => save.mutate({ ...schedule, ...change })}
        />
      )}
    </section>
  );
}

interface ScheduleProps {
  schedule: ReminderSchedule;
  onChange: (change: Partial<ReminderSchedule>) => void;
}

function Schedule({ schedule, onChange }: ScheduleProps) {
  const { weekdays, time_zone } = schedule;
  // What is being typed. It is saved at the end, because a time is typed in parts.
  const [typed, setTyped] = useState<string | null>(null);
  const here = localTimeZone();

  function choose(day: number, isChosen: boolean) {
    onChange({
      weekdays: isChosen
        ? [...weekdays, day].toSorted((a, b) => a - b)
        : weekdays.filter((other) => other !== day),
    });
  }

  function saveTime() {
    if (typed && typed !== schedule.time) onChange({ time: typed });
    setTyped(null);
  }

  return (
    <div className={styles.schedule}>
      <fieldset className={styles.days}>
        <legend className={styles.legend}>
          <Trans>Days</Trans>
        </legend>
        {DAYS.map(({ day, name, short }) => {
          const isChosen = weekdays.includes(day);
          return (
            <label key={day} className={styles.day}>
              <input
                type="checkbox"
                aria-label={name}
                className="visually-hidden"
                checked={isChosen}
                // Without any day, the reminders are off, for which there is the switch.
                disabled={isChosen && weekdays.length === 1}
                onChange={(event) => choose(day, event.target.checked)}
              />
              <span aria-hidden="true">{short}</span>
            </label>
          );
        })}
      </fieldset>
      <TextField
        type="time"
        label={t`Time`}
        hint={t`${ph({ place: placeOf(time_zone) })} time`}
        className={styles.time}
        value={typed ?? schedule.time}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={saveTime}
        onKeyDown={(event) => {
          if (event.key === 'Enter') saveTime();
        }}
      />
      {!isSameClock(here, time_zone) && (
        <p className={styles.elsewhere}>
          <Trans>
            This device is on {placeOf(here)} time.{' '}
            <LinkButton onClick={() => onChange({ time_zone: here })}>Use that</LinkButton>
          </Trans>
        </p>
      )}
    </div>
  );
}

/** The city that names a time zone, such as "New York" for "America/New_York". */
function placeOf(timeZone: string): string {
  return timeZone.split('/').at(-1)!.replaceAll('_', ' ');
}
