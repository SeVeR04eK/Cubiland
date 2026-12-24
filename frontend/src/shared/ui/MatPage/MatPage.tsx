import type { ReactNode } from 'react';

import { SOLVED_CUBE } from '@/shared/lib/cubeState';

import { Cube } from '../Cube/Cube';
import { LostCornerCube } from '../Cube/LostCornerCube';
import styles from './MatPage.module.css';

export interface MatPageProps {
  title: string;
  text: string;
  actions: ReactNode;
  /**
   * The cube beside the text. One has lost a corner, for what does not exist;
   * the other is stuck between two turns, for what does not go on.
   */
  cube: 'lostCorner' | 'stuck';
}

/** A page on the mat that says what has happened and where to go on. */
export function MatPage({ title, text, actions, cube }: MatPageProps) {
  return (
    <main data-ground="mat" className={styles.page}>
      <div className={styles.text}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.lead}>{text}</p>
        <div className={styles.actions}>{actions}</div>
      </div>
      <div className={styles.picture}>
        {cube === 'lostCorner' ? (
          <LostCornerCube className={styles.lostCorner} />
        ) : (
          <Cube state={SOLVED_CUBE} move="U" progress={0.5} shadow className={styles.stuck} />
        )}
      </div>
    </main>
  );
}
