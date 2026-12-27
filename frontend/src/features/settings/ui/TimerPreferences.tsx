import { type FormEvent, type ReactNode, useId } from 'react';

import { cx } from '@/shared/lib/cx';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { Button, Choice, Skeleton, Switch } from '@/shared/ui';

import type { Preferences } from '../api/settingsApi';
import type { TimerPreferencesForm } from '../model/useTimerPreferences';
import styles from './TimerPreferences.module.css';

type Options<Key extends keyof Preferences> = { value: Preferences[Key]; label: string }[];

const INSPECTIONS: Options<'inspection'> = [
  { value: 'OFF', label: 'Off' },
  { value: '15S', label: '15 s' },
  { value: '17S', label: '17 s' },
];
const LATE_STARTS: Options<'time_penalties'> = [
  { value: 'MANUAL', label: 'By hand' },
  { value: 'INSPECTION_AND_MANUAL', label: 'Automatic' },
];
const HOLD_DURATIONS: Options<'hold_duration_ms'> = [
  { value: 0, label: '0 s' },
  { value: 300, label: '0.3 s' },
  { value: 550, label: '0.55 s' },
];
const STOP_TRIGGERS: Options<'stop_trigger'> = [
  { value: 'ANY_KEY', label: 'Any key' },
  { value: 'SPACE', label: 'Spacebar' },
];
const STOP_TRIGGERS_ON_PHONE: Options<'stop_trigger'> = [
  { value: 'ANY_KEY', label: 'Any key or touch' },
  { value: 'SPACE', label: 'Spacebar' },
];
const TIMED_STEPS: Options<'timed_steps'> = [
  { value: 'OFF', label: 'Off' },
  { value: 'CROSS_F2L_LL', label: '3 steps' },
  { value: 'CROSS_F2L_OLL_PLL', label: '4 steps' },
];
const PRECISIONS: Options<'time_precision'> = [
  { value: 'SECONDS', label: '1 s' },
  { value: 'CENTISECONDS', label: '0.01 s' },
  { value: 'MILLISECONDS', label: '0.001 s' },
];
const THEMES: Options<'theme'> = [
  { value: 'DEVICE', label: 'Device' },
  { value: 'LIGHT', label: 'Light' },
  { value: 'DARK', label: 'Dark' },
];

/** The form for the settings of the timer, and for how the pages look. */
export function TimerPreferences({ form }: { form: TimerPreferencesForm }) {
  const isPhone = usePhoneLayout();
  const { values, change, isSaving, save } = form;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save();
  }

  // What has no effect without inspection keeps its value, but cannot be changed.
  const inspects = values?.inspection !== 'OFF';
  return (
    <form className={styles.form} aria-busy={!values} onSubmit={handleSubmit}>
      {!values && (
        <p role="status" className="visually-hidden">
          Loading your settings
        </p>
      )}
      <Section title="Before the solve">
        <Setting title="Inspection" text="Look at the cube before the clock starts." isWide>
          {(describedBy) =>
            values && (
              <Choice
                label="Inspection"
                describedBy={describedBy}
                options={INSPECTIONS}
                value={values.inspection}
                className={styles.choice}
                onChange={(inspection) => change({ inspection })}
              />
            )
          }
        </Setting>
        <Setting
          title="Alerts"
          text="A call after 8 and after 12 seconds."
          textOnPhone="After 8 and after 12 seconds."
        >
          {(describedBy) =>
            values && (
              <Switch
                label="Alerts"
                describedBy={describedBy}
                checked={values.inspection_alerts}
                disabled={!inspects}
                onChange={(inspection_alerts) => change({ inspection_alerts })}
              />
            )
          }
        </Setting>
        <Setting title="Show the countdown" text="See the seconds you have left.">
          {(describedBy) =>
            values && (
              <Switch
                label="Show the countdown"
                describedBy={describedBy}
                checked={values.inspection_countdown}
                disabled={!inspects}
                onChange={(inspection_countdown) => change({ inspection_countdown })}
              />
            )
          }
        </Setting>
        <Setting
          title="Late start"
          text="After 15 seconds +2, after 17 seconds DNF."
          textOnPhone="After 15 seconds +2, after 17 seconds DNF."
          isWide
        >
          {(describedBy) =>
            values && (
              <Choice
                label="Late start"
                describedBy={describedBy}
                options={LATE_STARTS}
                value={values.time_penalties}
                disabled={values.inspection !== '15S'}
                className={styles.choice}
                onChange={(time_penalties) => change({ time_penalties })}
              />
            )
          }
        </Setting>
      </Section>

      <Section title="Start and stop">
        <Setting title="Hold before start" text="How long you hold the spacebar." isWide>
          {(describedBy) =>
            values && (
              <Choice
                label="Hold before start"
                describedBy={describedBy}
                options={HOLD_DURATIONS}
                value={values.hold_duration_ms}
                className={styles.choice}
                onChange={(hold_duration_ms) => change({ hold_duration_ms })}
              />
            )
          }
        </Setting>
        <Setting title="Stop with" text="Any key also means touch and mouse." isWide>
          {(describedBy) =>
            values && (
              <Choice
                label="Stop with"
                describedBy={describedBy}
                options={isPhone ? STOP_TRIGGERS_ON_PHONE : STOP_TRIGGERS}
                value={values.stop_trigger}
                className={styles.choice}
                onChange={(stop_trigger) => change({ stop_trigger })}
              />
            )
          }
        </Setting>
        <Setting
          title="Time each step"
          text="Press after the cross, F2L and the last layer, or after OLL and PLL."
          textOnPhone="Press after the cross, F2L and the last layer, or after OLL and PLL."
          isWide
        >
          {(describedBy) =>
            values && (
              <Choice
                label="Time each step"
                describedBy={describedBy}
                options={TIMED_STEPS}
                value={values.timed_steps}
                className={styles.choice}
                onChange={(timed_steps) => change({ timed_steps })}
              />
            )
          }
        </Setting>
      </Section>

      <Section title="The result">
        <Setting title="Smallest unit" text="Times are always stored in milliseconds." isWide>
          {(describedBy) =>
            values && (
              <Choice
                label="Smallest unit"
                describedBy={describedBy}
                options={PRECISIONS}
                value={values.time_precision}
                className={styles.choice}
                onChange={(time_precision) => change({ time_precision })}
              />
            )
          }
        </Setting>
        <Setting
          title="Save every solve"
          text="If off, you save the solves you choose."
          textOnPhone="If off, you save the solves you choose."
        >
          {(describedBy) =>
            values && (
              <Switch
                label="Save every solve"
                describedBy={describedBy}
                checked={values.auto_save_solves}
                onChange={(auto_save_solves) => change({ auto_save_solves })}
              />
            )
          }
        </Setting>
      </Section>

      <Section title="Appearance">
        <Setting
          title="Theme"
          text="“Device” is light or dark as your device is."
          textOnPhone="“Device” is light or dark as your device is."
          isWide
        >
          {(describedBy) =>
            values && (
              <Choice
                label="Theme"
                describedBy={describedBy}
                options={THEMES}
                value={values.theme}
                className={styles.choice}
                onChange={(theme) => change({ theme })}
              />
            )
          }
        </Setting>
      </Section>

      <div className={styles.foot}>
        <Button type="submit" disabled={!values} loading={isSaving} loadingLabel="Saving">
          Save settings
        </Button>
        <p className={styles.text}>Used on every device you sign in on.</p>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={styles.heading}>
        {title}
      </h2>
      {children}
    </section>
  );
}

interface SettingProps {
  title: string;
  text: string;
  /** The text on a phone, where most settings do without it. */
  textOnPhone?: string;
  /** Whether the control takes a line of its own on a phone. */
  isWide?: boolean;
  /** The control, which the text with this id describes. Nothing while it loads. */
  children: (describedBy: string) => ReactNode;
}

function Setting({ title, text, textOnPhone, isWide, children }: SettingProps) {
  const id = useId();
  const isPhone = usePhoneLayout();
  const shown = isPhone ? textOnPhone : text;
  return (
    <div className={cx(styles.setting, isWide && styles.wide)}>
      <div className={styles.about}>
        <p className={styles.title}>{title}</p>
        <p id={id} className={shown ? styles.text : 'visually-hidden'}>
          {shown ?? text}
        </p>
      </div>
      {children(id) || <Skeleton className={isWide ? styles.choiceShape : styles.switchShape} />}
    </div>
  );
}
