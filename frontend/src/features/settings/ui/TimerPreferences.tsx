import { language, LANGUAGE_CODES, languageOf } from '@/shared/i18n';
import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type FormEvent, type ReactNode, useId } from 'react';

import { cx } from '@/shared/lib/cx';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { Button, Choice, Skeleton, Switch } from '@/shared/ui';

import type { Preferences } from '../api/settingsApi';
import type { TimerPreferencesForm } from '../model/useTimerPreferences';
import styles from './TimerPreferences.module.css';

type Options<Key extends keyof Preferences> = { value: Preferences[Key]; label: string }[];

const INSPECTIONS: Options<'inspection'> = [
  { value: 'OFF', label: t`Off` },
  { value: '15S', label: '15 s' },
  { value: '17S', label: '17 s' },
];
const LATE_STARTS: Options<'time_penalties'> = [
  { value: 'MANUAL', label: t`By hand` },
  { value: 'INSPECTION_AND_MANUAL', label: t`Automatic` },
];
const HOLD_DURATIONS: Options<'hold_duration_ms'> = [
  { value: 0, label: '0 s' },
  { value: 300, label: '0.3 s' },
  { value: 550, label: '0.55 s' },
];
const STOP_TRIGGERS: Options<'stop_trigger'> = [
  { value: 'ANY_KEY', label: t`Any key` },
  { value: 'SPACE', label: t`Spacebar` },
];
const STOP_TRIGGERS_ON_PHONE: Options<'stop_trigger'> = [
  { value: 'ANY_KEY', label: t`Any key or touch` },
  { value: 'SPACE', label: t`Spacebar` },
];
const TIMED_STEPS: Options<'timed_steps'> = [
  { value: 'OFF', label: t`Off` },
  { value: 'CROSS_F2L_LL', label: t`3 steps` },
  { value: 'CROSS_F2L_OLL_PLL', label: t`4 steps` },
];
const PRECISIONS: Options<'time_precision'> = [
  { value: 'SECONDS', label: '1 s' },
  { value: 'CENTISECONDS', label: '0.01 s' },
  { value: 'MILLISECONDS', label: '0.001 s' },
];
const THEMES: Options<'theme'> = [
  { value: 'DEVICE', label: t`Device` },
  { value: 'LIGHT', label: t`Light` },
  { value: 'DARK', label: t`Dark` },
];
const LANGUAGE_NAMES = LANGUAGE_CODES.map((code) => ({
  value: code,
  label: languageOf(code).name,
}));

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
          <Trans>Loading your settings</Trans>
        </p>
      )}
      <Section title={t`Before the solve`}>
        <Setting title={t`Inspection`} text={t`Look at the cube before the clock starts.`} isWide>
          {(describedBy) =>
            values && (
              <Choice
                label={t`Inspection`}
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
          title={t`Alerts`}
          text={t`A call after 8 and after 12 seconds.`}
          textOnPhone={t`After 8 and after 12 seconds.`}
        >
          {(describedBy) =>
            values && (
              <Switch
                label={t`Alerts`}
                describedBy={describedBy}
                checked={values.inspection_alerts}
                disabled={!inspects}
                onChange={(inspection_alerts) => change({ inspection_alerts })}
              />
            )
          }
        </Setting>
        <Setting title={t`Show the countdown`} text={t`See the seconds you have left.`}>
          {(describedBy) =>
            values && (
              <Switch
                label={t`Show the countdown`}
                describedBy={describedBy}
                checked={values.inspection_countdown}
                disabled={!inspects}
                onChange={(inspection_countdown) => change({ inspection_countdown })}
              />
            )
          }
        </Setting>
        <Setting
          title={t`Late start`}
          text={t`After 15 seconds +2, after 17 seconds DNF.`}
          textOnPhone={t`After 15 seconds +2, after 17 seconds DNF.`}
          isWide
        >
          {(describedBy) =>
            values && (
              <Choice
                label={t`Late start`}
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

      <Section title={t`Start and stop`}>
        <Setting title={t`Hold before start`} text={t`How long you hold the spacebar.`} isWide>
          {(describedBy) =>
            values && (
              <Choice
                label={t`Hold before start`}
                describedBy={describedBy}
                options={HOLD_DURATIONS}
                value={values.hold_duration_ms}
                className={styles.choice}
                onChange={(hold_duration_ms) => change({ hold_duration_ms })}
              />
            )
          }
        </Setting>
        <Setting title={t`Stop with`} text={t`Any key also means touch and mouse.`} isWide>
          {(describedBy) =>
            values && (
              <Choice
                label={t`Stop with`}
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
          title={t`Time each step`}
          text={t`Press after the cross, F2L and the last layer, or after OLL and PLL.`}
          textOnPhone={t`Press after the cross, F2L and the last layer, or after OLL and PLL.`}
          isWide
        >
          {(describedBy) =>
            values && (
              <Choice
                label={t`Time each step`}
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

      <Section title={t`The result`}>
        <Setting title={t`Smallest unit`} text={t`Times are always stored in milliseconds.`} isWide>
          {(describedBy) =>
            values && (
              <Choice
                label={t`Smallest unit`}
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
          title={t`Save every solve`}
          text={t`If off, you save the solves you choose.`}
          textOnPhone={t`If off, you save the solves you choose.`}
        >
          {(describedBy) =>
            values && (
              <Switch
                label={t`Save every solve`}
                describedBy={describedBy}
                checked={values.auto_save_solves}
                onChange={(auto_save_solves) => change({ auto_save_solves })}
              />
            )
          }
        </Setting>
      </Section>

      <Section title={t`Appearance`}>
        <Setting
          title={t`Theme`}
          text={t`“Device” is light or dark as your device is.`}
          textOnPhone={t`“Device” is light or dark as your device is.`}
          isWide
        >
          {(describedBy) =>
            values && (
              <Choice
                label={t`Theme`}
                describedBy={describedBy}
                options={THEMES}
                value={values.theme}
                className={styles.choice}
                onChange={(theme) => change({ theme })}
              />
            )
          }
        </Setting>
        {LANGUAGE_NAMES.length > 1 && (
          <Setting
            title={t`Language`}
            text={t`Lessons, algorithms and news stay in English.`}
            textOnPhone={t`Lessons, algorithms and news stay in English.`}
            isWide
          >
            {(describedBy) =>
              values && (
                <Choice
                  label={t`Language`}
                  describedBy={describedBy}
                  options={LANGUAGE_NAMES}
                  value={values.language ?? language}
                  className={styles.choice}
                  onChange={(next) => change({ language: next })}
                />
              )
            }
          </Setting>
        )}
      </Section>

      <div className={styles.foot}>
        <Button type="submit" disabled={!values} loading={isSaving} loadingLabel={t`Saving`}>
          <Trans>Save settings</Trans>
        </Button>
        <p className={styles.text}>
          <Trans>Used on every device you sign in on.</Trans>
        </p>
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
