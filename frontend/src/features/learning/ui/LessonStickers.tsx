import { t } from '@lingui/core/macro';
import type { CSSProperties } from 'react';

import type { CourseProgress } from '../api/types';

interface LessonStickersProps {
  lessonCount: number;
  /** Missing for a visitor, who has not done any. */
  progress?: CourseProgress;
  className?: string;
}

/* The proportions of the design, where a row of three stickers is 100 wide. */
const STEP = 35.34;
const STICKER = 29.33;
const RADIUS = 5.87;

const lengthOf = (stickers: number) => (stickers - 1) * STEP + STICKER;

/**
 * One sticker for every lesson: blue when it is done, and white for the next one.
 * Its style knows how much of a full row there is, as --stickers-share.
 */
export function LessonStickers({ lessonCount, progress, className }: LessonStickersProps) {
  const columns = Math.max(3, Math.ceil(Math.sqrt(lessonCount)));
  const rows = Math.ceil(lessonCount / columns);
  const width = lengthOf(Math.min(columns, lessonCount));
  const done = progress?.completed_lesson_count ?? 0;

  function fill(index: number) {
    const lesson = progress?.lessons[index];
    if (lesson?.status === 'COMPLETED') return 'var(--brand-azure)';
    if (lesson && lesson.lesson_id === progress?.next_lesson_id) return '#fff';
    return 'var(--mat-control)';
  }

  return (
    <svg
      role="img"
      aria-label={t`${done} of ${lessonCount} lessons done`}
      viewBox={`0 0 ${width} ${lengthOf(rows)}`}
      style={{ '--stickers-share': width / lengthOf(columns) } as CSSProperties}
      className={className}
    >
      {Array.from({ length: lessonCount }, (_, index) => (
        <rect
          key={index}
          x={(index % columns) * STEP}
          y={Math.floor(index / columns) * STEP}
          width={STICKER}
          height={STICKER}
          rx={RADIUS}
          style={{ fill: fill(index) }}
        />
      ))}
    </svg>
  );
}
