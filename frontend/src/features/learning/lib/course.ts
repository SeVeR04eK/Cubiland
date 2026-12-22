import { ApiError } from '@/services/api';

import type { CourseSection, LessonSummary, SkillLevel } from '../api/types';

export const SKILL_LEVELS: Record<SkillLevel, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
};

export const coursePath = (courseId: string) => `/courses/${courseId}`;

export const lessonPath = (courseId: string, lessonId: string) =>
  `/courses/${courseId}/lessons/${lessonId}`;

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
