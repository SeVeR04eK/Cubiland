import {
  type CourseEntry,
  type CourseProgress,
  type LearningStreak,
  lessonCount,
  lessonNumber,
  type LessonProgress,
} from '@/features/learning';

/** "9 lessons · from Notation to Last layer" */
export function courseContents({ course, lessons }: CourseEntry): string {
  const count = lessonCount(course.lesson_count);
  const [first, last] = [lessons[0], lessons.at(-1)];
  return first && last && first !== last
    ? `${count} · from ${first.title} to ${last.title}`
    : count;
}

export interface NextLesson {
  id: string;
  /** Its place in the course: 01, 02, … */
  number: string;
  status: LessonProgress['status'];
}

/** The lesson to continue with, or undefined when every lesson is completed. */
export function nextLessonOf(progress: CourseProgress): NextLesson | undefined {
  const index = progress.lessons.findIndex((item) => item.lesson_id === progress.next_lesson_id);
  const lesson = progress.lessons[index];
  return lesson && { id: lesson.lesson_id, number: lessonNumber(index), status: lesson.status };
}

/** What the user can do for their streak. */
export function streakCaption(
  streak: LearningStreak,
  progress: CourseProgress | undefined,
): string {
  if (!progress) return 'Days in a row with a lesson';
  const next = nextLessonOf(progress);
  if (!next) return 'Every lesson completed';
  if (streak.day_count === 0 || streak.includes_today) return `Lesson ${next.number} next`;
  // Opening a lesson that was started before does not count as learning today.
  const step = next.status === 'IN_PROGRESS' ? 'Complete' : 'Start';
  return `${step} lesson ${next.number} today to keep it`;
}
