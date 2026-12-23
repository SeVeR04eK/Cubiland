import { ApiError } from '@/services/api';

import type {
  CourseProgress,
  CourseSection,
  LessonStatus,
  LessonSummary,
  SkillLevel,
} from '../api/types';

export const SKILL_LEVELS: Record<SkillLevel, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
};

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

/** Whether the user has opened or completed any lesson of the course. */
export function hasStarted(progress: CourseProgress): boolean {
  return progress.lessons.some((lesson) => lesson.status !== 'NOT_STARTED');
}

/** What the link to the next lesson is called on a page that lists the lessons. */
export function resumeLabel(progress: CourseProgress): string {
  if (!hasStarted(progress)) return 'Start course';
  const next = progress.lessons.find((lesson) => lesson.lesson_id === progress.next_lesson_id);
  return next?.status === 'IN_PROGRESS' ? 'Resume lesson' : 'Resume course';
}

/** The lesson to continue with, or undefined when every lesson is completed. */
export function nextLesson(
  lessons: LessonSummary[],
  progress: CourseProgress | undefined,
): LessonSummary | undefined {
  return lessons.find((lesson) => lesson.id === progress?.next_lesson_id);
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
