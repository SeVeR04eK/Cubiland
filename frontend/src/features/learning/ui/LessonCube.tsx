import { cx } from '@/shared/lib/cx';
import { Cube } from '@/shared/ui';

import { lessonGuide } from '../lib/lessonGuides';
import styles from './LessonCube.module.css';

interface LessonCubeProps {
  lessonId: string;
  ground: 'mat' | 'sheet';
  className?: string;
}

/** The cube that stands for a lesson beside its title. */
export function LessonCube({ lessonId, ground, className }: LessonCubeProps) {
  const { cube } = lessonGuide(lessonId);
  return (
    <span className={cx(styles.box, className)}>
      <Cube {...cube} fit ground={ground} />
    </span>
  );
}
