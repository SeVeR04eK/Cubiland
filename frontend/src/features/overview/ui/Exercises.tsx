import { Trans } from '@lingui/react/macro';

import { lessonGuide } from '@/features/learning';
import { Cube, TextLink } from '@/shared/ui';

import { exercisesFrom } from '../lib/exercises';
import type { Overview } from '../model/useOverview';
import styles from './Exercises.module.css';

/** What to practise again from the lessons so far; nothing before the first one. */
export function Exercises({ entries }: { entries: NonNullable<Overview['learning']['entries']> }) {
  const exercises = exercisesFrom(entries);
  if (exercises.length === 0) return null;

  return (
    <section aria-labelledby="practice">
      <h2 id="practice" className={styles.heading}>
        <Trans>Practice from your lessons</Trans>
      </h2>
      <ul className={styles.exercises}>
        {exercises.map(({ lessonId, title, text, link }) => {
          const { cube } = lessonGuide(lessonId);
          return (
            <li key={lessonId} className={styles.exercise}>
              <Cube {...cube} ground="sheet" className={styles.cube} />
              <div className={styles.about}>
                <h3 className={styles.title}>{title}</h3>
                <p className={styles.text}>{text}</p>
                <TextLink to={link.to} aria-label={`${link.label}: ${title}`}>
                  {link.label}
                </TextLink>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
