import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { formatRecentDay } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, TextLink } from '@/shared/ui';

import { createCourse } from '../api/adminApi';
import { adminCoursesQuery } from '../api/queries';
import type { AdminCourse, AdminCourseOutline } from '../api/types';
import { adminCoursePath, STATUS_LABELS } from '../lib/publication';
import { useContentChange } from '../model/useContentChange';
import { AdminFailure, AdminLoading, AdminPage } from './AdminPage';
import { CourseDialog } from './CourseDialog';
import styles from './CoursesPage.module.css';

/** Every course, also those that only administrators can see. */
export function CoursesPage() {
  usePageTitle('Admin panel');
  const navigate = useNavigate();
  const query = useQuery(adminCoursesQuery());
  const { hasFailed, ...failure } = loadFailure([query]);
  const [isAdding, setIsAdding] = useState(false);
  const create = useContentChange<AdminCourseOutline>();

  if (hasFailed) return <AdminFailure title="The courses did not load" {...failure} />;
  if (!query.data) return <AdminLoading what="the courses" />;

  return (
    <AdminPage>
      <div className={styles.head}>
        <h1 className={styles.title}>Courses</h1>
        <Button size="small" onClick={() => setIsAdding(true)}>
          New course
        </Button>
      </div>
      {query.data.length === 0 ? (
        <p className={styles.empty}>
          There is no course yet. Write one here, or import those from the files.
        </p>
      ) : (
        <ul className={styles.courses}>
          {query.data.map((course) => (
            <li key={course.id} className={styles.course}>
              <div className={styles.name}>
                <TextLink to={adminCoursePath(course.id)}>{course.title}</TextLink>
                <span className={styles.detail}>
                  {course.source === 'FILES' ? 'From the files' : 'Edited here'}, last changed{' '}
                  {formatRecentDay(course.updated_at)}
                </span>
              </div>
              <span className={styles.lessons}>{lessonsOf(course)}</span>
              <span className={styles.status}>{STATUS_LABELS[course.status]}</span>
            </li>
          ))}
        </ul>
      )}
      <CourseDialog
        open={isAdding}
        title="New course"
        submitLabel="Add course"
        change={create}
        onSubmit={(details) =>
          create.mutate(() => createCourse(details), {
            onSuccess: (course) => void navigate(adminCoursePath(course.id)),
          })
        }
        onClose={() => setIsAdding(false)}
      />
    </AdminPage>
  );
}

function lessonsOf({ lesson_count, published_lesson_count }: AdminCourse): string {
  if (lesson_count === 0) return 'No lessons';
  const count = lesson_count === 1 ? '1 lesson' : `${lesson_count} lessons`;
  if (published_lesson_count === lesson_count) return count;
  return published_lesson_count === 0
    ? `${count}, none public`
    : `${count}, ${published_lesson_count} public`;
}
