import { ApiError } from '@/services/api';

import type {
  Course,
  CourseProgress,
  CourseSection,
  LessonStatus,
  LessonSummary,
} from '../api/types';

export const coursePath = (courseId: string) => `/courses/${courseId}`;

export const lessonPath = (courseId: string, lessonId: string) =>
  `/courses/${courseId}/lessons/${lessonId}`;

export const lessonCompletionPath = (courseId: string, lessonId: string) =>
  `${lessonPath(courseId, lessonId)}/complete`;

/** What the reader can do with a lesson. */
export type LessonState = LessonStatus | 'LOCKED';

export const LESSON_STATES: Record<LessonState, string> = {
  COMPLETED: 'Complete',
  IN_PROGRESS: 'In progress',
  NOT_STARTED: 'Not started',
  LOCKED: 'Locked',
};

/** Without progress every lesson is locked, as it is for a visitor. */
export function lessonState(progress: CourseProgress | undefined, lessonId: string): LessonState {
  const lesson = progress?.lessons.find((item) => item.lesson_id === lessonId);
  return !lesson || lesson.is_locked ? 'LOCKED' : lesson.status;
}

/** What the user has to do before a locked lesson opens. */
export function whatOpens(
  lessons: LessonSummary[],
  number: number,
  next: LessonSummary | undefined,
): string {
  const before = lessons[number - 2];
  if (!before) return 'Lessons open one after another.';
  if (!next || before.id === next.id) {
    return `It opens when you finish lesson ${number - 1}, ${before.title}.`;
  }
  return `Lessons open one after another. Lesson ${lessons.indexOf(next) + 1}, ${next.title}, is next.`;
}

/** Whether the user has opened or completed any lesson of the course. */
export function hasStarted(progress: CourseProgress): boolean {
  return progress.lessons.some((lesson) => lesson.status !== 'NOT_STARTED');
}

/** What a button does with the next lesson: "Start" or "Continue". */
export function startLabel(progress: CourseProgress, next: LessonSummary): 'Start' | 'Continue' {
  const lesson = progress.lessons.find((item) => item.lesson_id === next.id);
  return lesson?.status === 'IN_PROGRESS' ? 'Continue' : 'Start';
}

/** The lesson to continue with, or undefined when every lesson is completed. */
export function nextLesson(
  lessons: LessonSummary[],
  progress: CourseProgress | undefined,
): LessonSummary | undefined {
  return lessons.find((lesson) => lesson.id === progress?.next_lesson_id);
}

function lastActivity(progress: CourseProgress | undefined): number {
  const times = progress?.lessons.flatMap(({ started_at, completed_at }) => [
    started_at,
    completed_at,
  ]);
  return Math.max(0, ...(times ?? []).map((time) => (time ? Date.parse(time) : 0)));
}

/**
 * The course the user was in last, unless it is completed. Then it is another
 * one that is not, in the order of the catalog, for as long as there is any.
 */
export function courseToContinue<
  Entry extends { course: Course; progress: CourseProgress | undefined },
>(entries: Entry[]): Entry | undefined {
  const withLessons = entries.filter(({ course }) => course.lesson_count > 0);
  const isOpen = ({ progress }: Entry) => Boolean(progress?.next_lesson_id);
  const last = withLessons.toSorted(
    (a, b) => lastActivity(b.progress) - lastActivity(a.progress),
  )[0];
  return last && isOpen(last) ? last : (withLessons.find(isOpen) ?? last);
}

/** Every lesson of a course in the order learners take them. */
export function lessonsInOrder(sections: CourseSection[]): LessonSummary[] {
  return sections.flatMap((section) => section.lessons);
}

/** A lesson's place in its course as the design writes it: 01, 02, … */
export function lessonNumber(index: number): string {
  return String(index + 1).padStart(2, '0');
}

export function lessonCount(count: number): string {
  return `${count} ${count === 1 ? 'lesson' : 'lessons'}`;
}

/**
 * Whether the content does not exist or is not published. A malformed id in
 * the address is rejected with 422 and means the same to the reader.
 */
export function isUnavailable(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 422);
}
