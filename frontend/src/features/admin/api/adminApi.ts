import { apiRequest } from '@/services/api';

import type {
  AdminCourse,
  AdminCourseOutline,
  AdminLesson,
  CourseDetails,
  LessonDetails,
  SectionDetails,
  VisitReport,
} from './types';

/** What can be done with the status of a course or lesson. */
export type StatusAction = 'publish' | 'unpublish' | 'archive';

const COURSES = '/admin/courses';
const course = (id: string) => `${COURSES}/${id}`;
const section = (id: string) => `/admin/sections/${id}`;
const lesson = (id: string) => `/admin/lessons/${id}`;

/** Stores a picture for a lesson and returns what the lesson calls it. */
export async function uploadPicture(picture: Blob): Promise<string> {
  return (await apiRequest<{ src: string }>('/admin/media', { method: 'POST', body: picture })).src;
}

export async function fetchCourses(signal?: AbortSignal): Promise<AdminCourse[]> {
  return (await apiRequest<{ items: AdminCourse[] }>(COURSES, { signal })).items;
}

export const fetchCourse = (id: string, signal?: AbortSignal) =>
  apiRequest<AdminCourseOutline>(course(id), { signal });

export const fetchLesson = (id: string, signal?: AbortSignal) =>
  apiRequest<AdminLesson>(lesson(id), { signal });

export const fetchVisits = (days: number, signal?: AbortSignal) =>
  apiRequest<VisitReport>(`/admin/visits?days=${days}`, { signal });

export const createCourse = (body: CourseDetails) =>
  apiRequest<AdminCourseOutline>(COURSES, { method: 'POST', body });

export const changeCourse = (id: string, body: CourseDetails) =>
  apiRequest<AdminCourseOutline>(course(id), { method: 'PUT', body });

/** `withLessons` publishes the drafts in the course at the same moment. */
export const setCourseStatus = (id: string, action: StatusAction, withLessons = false) =>
  apiRequest<AdminCourseOutline>(`${course(id)}/${action}`, {
    method: 'POST',
    body: action === 'publish' ? { with_lessons: withLessons } : undefined,
  });

export const deleteCourse = (id: string) => apiRequest<void>(course(id), { method: 'DELETE' });

export const createSection = (courseId: string, body: SectionDetails) =>
  apiRequest<AdminCourseOutline>(`${course(courseId)}/sections`, { method: 'POST', body });

export const changeSection = (id: string, body: SectionDetails) =>
  apiRequest<AdminCourseOutline>(section(id), { method: 'PUT', body });

export const deleteSection = (id: string) =>
  apiRequest<AdminCourseOutline>(section(id), { method: 'DELETE' });

export const orderSections = (courseId: string, ids: string[]) =>
  apiRequest<AdminCourseOutline>(`${course(courseId)}/sections/order`, {
    method: 'PUT',
    body: { ids },
  });

/** A lesson from another section moves here when its id is among them. */
export const orderLessons = (sectionId: string, ids: string[]) =>
  apiRequest<AdminCourseOutline>(`${section(sectionId)}/lessons/order`, {
    method: 'PUT',
    body: { ids },
  });

export const createLesson = (sectionId: string, body: LessonDetails) =>
  apiRequest<AdminLesson>(`${section(sectionId)}/lessons`, { method: 'POST', body });

/** `basedOn` is the `updated_at` of the text that was changed. */
export const changeLesson = (id: string, body: LessonDetails, basedOn: string) =>
  apiRequest<AdminLesson>(lesson(id), { method: 'PUT', body: { ...body, based_on: basedOn } });

export const setLessonStatus = (id: string, action: StatusAction) =>
  apiRequest<AdminLesson>(`${lesson(id)}/${action}`, { method: 'POST' });

export const deleteLesson = (id: string) =>
  apiRequest<AdminCourseOutline>(lesson(id), { method: 'DELETE' });
