import { useQuery } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { Link, useParams } from 'react-router';

import { type LoginLocationState, useAuthStore } from '@/features/identity';
import { ButtonLink, Card, EmptyState, ErrorState, LoadingState, WorkspacePage } from '@/shared/ui';

import { courseQuery, sectionsQuery } from '../api/queries';
import type { LessonSummary } from '../api/types';
import {
  isUnavailable,
  lessonNumber,
  lessonPath,
  lessonsInOrder,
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

  if (isUnavailable(course.error) || isUnavailable(sections.error)) {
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

  if ((course.isError && !course.data) || (sections.isError && !sections.data)) {
    return (
      <StateScreen>
        <ErrorState
          headingLevel={1}
          title="Course lessons"
          message="This course could not be opened. You can also return to courses."
          onRetry={() => {
            if (course.isError) void course.refetch();
            if (sections.isError) void sections.refetch();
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

  if (course.isPending || sections.isPending) {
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

  const start = lessonPath(courseId, first.id);
  const loginState: LoginLocationState = { from: start };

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
                      locked={!signedIn}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!signedIn && <p>Create an account or sign in to start this course.</p>}
          <div className={styles.actions}>
            {signedIn ? (
              <ButtonLink to={start}>Start course</ButtonLink>
            ) : (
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

interface LessonRowProps {
  courseId: string;
  lesson: LessonSummary;
  number: string;
  locked: boolean;
}

function LessonRow({ courseId, lesson, number, locked }: LessonRowProps) {
  const label = (
    <>
      <span className={styles.number}>{number}</span>
      <span className={styles.rowTitle}>{lesson.title}</span>
    </>
  );

  if (locked) {
    return (
      <div className={styles.row}>
        {label}
        <span className={styles.locked}>
          <Lock aria-hidden="true" size={16} />
          Locked
        </span>
      </div>
    );
  }
  return (
    <Link to={lessonPath(courseId, lesson.id)} className={styles.row}>
      {label}
    </Link>
  );
}
