import type { ReactNode } from 'react';

import styles from './Overview.module.css';

interface Stat {
  /** Missing when it could not be loaded, or when there is none. */
  value?: ReactNode;
  caption: ReactNode;
}

interface StatCardsProps {
  bestSingle: Stat;
  bestAo5: Stat;
  solvesToday: Stat;
  learningStreak: Stat;
}

/** The four numbers of the overview, each in the colour of a sticker. */
export function StatCards({ bestSingle, bestAo5, solvesToday, learningStreak }: StatCardsProps) {
  const stats = [
    { name: 'Best single', color: 'blue', ...bestSingle },
    // Written as it is everywhere, although the label is in capitals.
    {
      name: (
        <>
          Best <span className={styles.asWritten}>Ao5</span>
        </>
      ),
      color: 'yellow',
      ...bestAo5,
    },
    { name: 'Solves today', color: 'red', ...solvesToday },
    { name: 'Learning streak', color: 'green', ...learningStreak },
  ];

  return (
    <dl className={styles.stats}>
      {stats.map(({ name, color, value, caption }) => (
        <div key={color} className={styles.stat}>
          <dt className={styles[color]}>{name}</dt>
          <dd className={styles.value}>{value ?? '—'}</dd>
          <dd className={styles.caption}>{caption}</dd>
        </div>
      ))}
    </dl>
  );
}
