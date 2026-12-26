import type { PublicationStatus } from '../api/types';

export const STATUS_LABELS: Record<PublicationStatus, string> = {
  PUBLISHED: 'Published',
  DRAFT: 'Draft',
  ARCHIVED: 'Archived',
};

export const adminCoursePath = (courseId: string) => `/admin/courses/${courseId}`;

export const adminLessonPath = (courseId: string, lessonId: string) =>
  `${adminCoursePath(courseId)}/lessons/${lessonId}`;

export const newLessonPath = (courseId: string, sectionId: string) =>
  `${adminCoursePath(courseId)}/sections/${sectionId}/new`;
