import { useQuery } from '@tanstack/react-query';
import { Check, Lock, type LucideIcon, Play, Timer } from 'lucide-react';
import { Link, useParams } from 'react-router';

import { type LoginLocationState, useAuthStore } from '@/features/identity';
import { cx } from '@/shared/lib/cx';
import { ButtonLink, Card, EmptyState, ErrorState, LoadingState, WorkspacePage } from '@/shared/ui';

import { courseProgressQuery, courseQuery, sectionsQuery } from '../api/queries';
import type { LessonSummary } from '../api/types';
import {
  isUnavailable,
  LESSON_STATES,
  lessonNumber,
  lessonPath,
  lessonsInOrder,
  type LessonState,
  lessonState,
  nextLesson,
  resumeLabel,
  SKILL_LEVELS,
} from '../lib/course';
import styles from './Learning.module.css';
import { StateScreen } from './StateScreen';

const backToCourses = <ButtonLink to="/courses">Back to courses</ButtonLink>;

/** A course and its lessons. Visitors see the list; the lessons need an account. */
export function CoursePage() {
  const { courseId = '' } = useParams();
  const course = useQuery(courseQuery(courseId));
  const sections = useQuery(sectionsQuery(courseId));
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const progress = useQuery({ ...courseProgressQuery(courseId), enabled: signedIn });
  // A query that is not enabled stays pending.
  const queries = signedIn ? [course, sections, progress] : [course, sections];

  if (queries.some((query) => isUnavailable(query.error))) {
    return (
      <StateScreen>
        <EmptyState
          headingLevel={1}
          title="Course"
          description="This course is not available."
          action={backToCourses}
        />
      </StateScreen>
    );
  }

  if (queries.some((query) => query.isError && !query.data)) {
    return (
      <StateScreen>
        <ErrorState
          headingLevel={1}
          title="Course lessons"
          message="This course could not be opened. You can also return to courses."
          onRetry={() => {
            for (const query of queries) if (query.isError) void query.refetch();
          }}
          action={
            <ButtonLink to="/courses" kind="secondary">
              Back to courses
            </ButtonLink>
          }
        />
      </StateScreen>
    );
  }

  if (!course.data || !sections.data || (signedIn && !progress.data)) {
    return (
      <StateScreen>
        <LoadingState
          headingLevel={1}
          title="Course lessons"
          description="Loading course lessons…"
        />
      </StateScreen>
    );
  }

  const lessons = lessonsInOrder(sections.data);
  const first = lessons[0];
  if (!first) {
    return (
      <StateScreen>
        <EmptyState
          headingLevel={1}
          title={course.data.title}
          description="No lessons are available in this course right now."
          action={backToCourses}
        />
      </StateScreen>
    );
  }

  const next = nextLesson(lessons, progress.data);
  const loginState: LoginLocationState = { from: lessonPath(courseId, first.id) };

  return (
    <WorkspacePage title={course.data.title} subtitle={course.data.description}>
      <div className={styles.columns}>
        <Card as="section" title="Course lessons" headingLevel={2}>
          {sections.data.map((section) => (
            <section key={section.id} className={styles.section}>
              <h3>{section.title}</h3>
              {section.description && (
                <p className={styles.sectionDescription}>{section.description}</p>
              )}
              <ul className={styles.rows}>
                {section.lessons.map((lesson) => (
                  <li key={lesson.id}>
                    <LessonRow
                      courseId={courseId}
                      lesson={lesson}
                      number={lessonNumber(lessons.indexOf(lesson))}
                      state={lessonState(progress.data, lesson.id)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!signedIn && <p>Create an account or sign in to start this course.</p>}
          <div className={styles.actions}>
            {progress.data && next && (
              <ButtonLink to={lessonPath(courseId, next.id)}>
                {resumeLabel(progress.data)}
              </ButtonLink>
            )}
            {!signedIn && (
              <>
                <ButtonLink to="/register" state={loginState}>
                  Create account
                </ButtonLink>
                <ButtonLink to="/login" state={loginState} kind="secondary">
                  Sign in
                </ButtonLink>
              </>
            )}
            <ButtonLink to="/courses" kind="secondary">
              Back to courses
            </ButtonLink>
          </div>
        </Card>

        <Card as="section" title="About this course" headingLevel={2}>
          <dl className={styles.facts}>
            <div>
              <dt>Puzzle</dt>
              <dd>{course.data.puzzle}</dd>
            </div>
            <div>
              <dt>Skill level</dt>
              <dd>{SKILL_LEVELS[course.data.skill_level]}</dd>
            </div>
          </dl>
        </Card>
      </div>
    </WorkspacePage>
  );
}

const STATE_ICONS: Record<LessonState, LucideIcon> = {
  COMPLETED: Check,
  IN_PROGRESS: Timer,
  NOT_STARTED: Play,
  LOCKED: Lock,
};

interface LessonRowProps {
  courseId: string;
  lesson: LessonSummary;
  number: string;
  state: LessonState;
}

function LessonRow({ courseId, lesson, number, state }: LessonRowProps) {
  const Icon = STATE_ICONS[state];
  const content = (
    <>
      <Icon aria-hidden="true" size={20} className={styles.rowIcon} />
      <span className={styles.number}>{number}</span>
      <span className={styles.rowTitle}>{lesson.title}</span>
      <span className={styles.rowState}>{LESSON_STATES[state]}</span>
    </>
  );

  if (state === 'LOCKED') {
    return <div className={cx(styles.row, styles.locked)}>{content}</div>;
  }
  return (
    <Link
      to={lessonPath(courseId, lesson.id)}
      className={cx(styles.row, state === 'IN_PROGRESS' && styles.inProgress)}
    >
      {content}
    </Link>
  );
}
