export type SkillLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export interface Course {
  id: string;
  title: string;
  description: string;
  puzzle: string;
  skill_level: SkillLevel;
  position: number;
  /** Published lessons only. */
  lesson_count: number;
  published_at: string;
}

export interface LessonSummary {
  id: string;
  title: string;
  /** Defines the order only; it may have gaps, so never show it. */
  position: number;
}

export interface CourseSection {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  position: number;
  lessons: LessonSummary[];
}

export type LessonBlock =
  | { type: 'heading' | 'paragraph' | 'practice'; text: string }
  | { type: 'list'; style: 'ordered' | 'unordered'; items: string[] }
  | { type: 'moves'; notation: string; description: string }
  | { type: 'image'; src: string; alt: string; caption: string | null };

export interface LessonContent {
  version: number;
  objective: string;
  blocks: LessonBlock[];
}

export interface Lesson {
  id: string;
  course_id: string;
  section_id: string;
  title: string;
  position: number;
  published_at: string;
  content: LessonContent;
}
