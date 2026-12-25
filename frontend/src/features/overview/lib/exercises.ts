import { type CourseEntry, LESSON_IDS, lessonPath } from '@/features/learning';
import { drillPath } from '@/features/practice';

export interface Exercise {
  /** The lesson that it repeats, whose cube stands beside it. */
  lessonId: string;
  title: string;
  text: string;
  link: { to: string; label: string };
}

/** What the lessons are good for once more: as a drill, with a scramble, or as the lesson describes it. */
const EXERCISES = [
  {
    lessonId: LESSON_IDS.whiteCross,
    title: 'White cross, three times',
    text: 'Three fresh scrambles, without looking at the steps.',
    link: { to: drillPath('white-cross'), label: 'Open the drill' },
  },
  {
    lessonId: LESSON_IDS.firstLayerCorners,
    title: 'The first layer, three times',
    text: 'Every side should end with a full row that matches its centre.',
    link: { to: '/timer', label: 'Get a scramble' },
  },
  {
    lessonId: LESSON_IDS.notation,
    title: "R U R' U', six times",
    text: 'Start with a solved cube. If every turn was right, it is solved again.',
  },
];

/** Exercises from the lessons that the user has at least started. */
export function exercisesFrom(entries: readonly CourseEntry[]): Exercise[] {
  return EXERCISES.flatMap(({ link, ...exercise }) => {
    const entry = entries.find(({ progress }) =>
      progress?.lessons.some(
        ({ lesson_id, status }) => lesson_id === exercise.lessonId && status !== 'NOT_STARTED',
      ),
    );
    if (!entry) return [];
    const lesson = { to: lessonPath(entry.course.id, exercise.lessonId), label: 'Open the lesson' };
    return [{ ...exercise, link: link ?? lesson }];
  });
}
