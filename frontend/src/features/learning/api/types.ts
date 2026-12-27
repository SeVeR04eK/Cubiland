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
  /** Its lessons belong to Premium, if there is Premium. */
  needs_premium: boolean;
}

export interface LessonSummary {
  id: string;
  title: string;
  /** Defines the order only; it may have gaps, so never show it. */
  position: number;
  /** What the reader can do afterwards. */
  objective: string;
}

export interface CourseSection {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  position: number;
  lessons: LessonSummary[];
}

/** A course in the list, which has the sections and lessons of every course. */
export interface CourseOutline extends Course {
  sections: CourseSection[];
}

export type LessonBlock =
  | { type: 'heading' | 'paragraph'; text: string }
  | { type: 'list'; style: 'ordered' | 'unordered'; items: string[] }
  | { type: 'moves'; notation: string; description: string }
  | { type: 'image'; src: string; alt: string; caption: string | null }
  /** An exercise that begins with a scramble or with a solved cube. */
  | { type: 'practice'; text: string; needs_scramble: boolean };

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

/** A part of a video. A paragraph is one caption; the moves have a caption of their own. */
export interface VideoPart {
  title: string;
  scenes: Extract<LessonBlock, { type: 'heading' | 'paragraph' | 'moves' | 'image' }>[];
}

/** The script of a video. There is no file: the page plays it on a cube. */
export interface LessonVideo {
  lesson_id: string;
  title: string;
  parts: VideoPart[];
}

export type LessonStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';

export interface LessonProgress {
  lesson_id: string;
  status: LessonStatus;
  started_at: string | null;
  completed_at: string | null;
  /** Whether a lesson before it still has to be completed. */
  is_locked: boolean;
}

/** The days in a row on which the user started or completed a lesson. */
export interface LearningStreak {
  day_count: number;
  /** If false, the streak ends unless the user continues it today. */
  includes_today: boolean;
}

export interface CourseProgress {
  course_id: string;
  lesson_count: number;
  completed_lesson_count: number;
  /** The first lesson that is not completed; null when there is none left. */
  next_lesson_id: string | null;
  /** Every published lesson, in the order of the course. */
  lessons: LessonProgress[];
}
