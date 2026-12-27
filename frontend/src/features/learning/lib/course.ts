import { ph, t } from '@lingui/core/macro';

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

export const lessonVideoPath = (courseId: string, lessonId: string) =>
  `${lessonPath(courseId, lessonId)}/video`;

/** What the reader can do with a lesson. */
export type LessonState = LessonStatus | 'LOCKED';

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
  if (!before) return t`Lessons open one after another.`;
  if (!next || before.id === next.id) {
    return t`It opens when you finish lesson ${ph({ number: number - 1 })}, ${before.title}.`;
  }
  const nextNumber = lessons.indexOf(next) + 1;
  return t`Lessons open one after another. Lesson ${nextNumber}, ${next.title}, is next.`;
}

/** Whether the user is in the middle of the lesson. */
export const isBegun = (progress: CourseProgress, { id }: LessonSummary) =>
  progress.lessons.some(({ lesson_id, status }) => lesson_id === id && status === 'IN_PROGRESS');

/** What a button does with the lesson of this number: "Start lesson 2", "Continue lesson 2". */
export function startLabel(progress: CourseProgress, lesson: LessonSummary, number: number) {
  return isBegun(progress, lesson) ? t`Continue lesson ${number}` : t`Start lesson ${number}`;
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
 * One that the user would need Premium for only stands there if there is no other.
 */
export function courseToContinue<
  Entry extends { course: Course; progress: CourseProgress | undefined; isClosed: boolean },
>(entries: Entry[]): Entry | undefined {
  const all = entries.filter(({ course }) => course.lesson_count > 0);
  const usable = all.filter(({ isClosed }) => !isClosed);
  const withLessons = usable.length > 0 ? usable : all;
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

/** Whether the user would need Premium for the content. */
export const needsPremium = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 403;

/**
 * Whether the content does not exist or is not published. A malformed id in
 * the address is rejected with 422 and means the same to the reader.
 */
export function isUnavailable(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 422);
}
