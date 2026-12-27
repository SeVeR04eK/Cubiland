import type { LessonContent, SkillLevel } from '@/features/learning';

export type PublicationStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface CourseDetails {
  title: string;
  description: string;
  puzzle: string;
  skill_level: SkillLevel;
  /** Its lessons open only with Premium. Without effect while Premium is off. */
  needs_premium: boolean;
}

export interface SectionDetails {
  title: string;
  description: string | null;
}

export interface LessonDetails {
  title: string;
  content: LessonContent;
}

export interface AdminCourse extends CourseDetails {
  id: string;
  status: PublicationStatus;
  /** `FILES` until an administrator changes the course; then the import leaves it alone. */
  source: 'FILES' | 'PANEL';
  /** Without archived lessons. */
  lesson_count: number;
  published_lesson_count: number;
  /** Whether it was never published, with all that is in it. */
  is_deletable: boolean;
  updated_at: string;
}

export interface AdminLessonSummary {
  id: string;
  title: string;
  status: PublicationStatus;
  is_deletable: boolean;
  updated_at: string;
}

export interface AdminSection extends SectionDetails {
  id: string;
  lessons: AdminLessonSummary[];
}

export interface AdminCourseOutline extends AdminCourse {
  sections: AdminSection[];
}

export interface AdminLesson extends AdminLessonSummary, LessonDetails {
  course_id: string;
  section_id: string;
}

export interface NamedCount {
  name: string;
  count: number;
}

/** The newest day and the highest counts first. */
export interface VisitReport {
  days: { day: string; visitors: number; views: number }[];
  pages: NamedCount[];
  referrers: NamedCount[];
}
