import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { useFeature } from '@/services/features';
import { countOf } from '@/shared/lib/countOf';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, Checkbox, Dialog, LinkButton, TextLink } from '@/shared/ui';

import {
  changeCourse,
  changeSection,
  createSection,
  deleteCourse,
  deleteSection,
  orderLessons,
  orderSections,
  setCourseStatus,
} from '../api/adminApi';
import { adminCourseQuery } from '../api/queries';
import type { AdminCourseOutline, AdminSection } from '../api/types';
import { type Direction, moved, moveLesson } from '../lib/lessonOrder';
import { moveButtonIds } from '../lib/moveButtonId';
import { adminLessonPath, newLessonPath, STATUS_LABELS } from '../lib/publication';
import { useContentAction, useContentChange } from '../model/useContentChange';
import { useFocusAfter } from '../model/useFocusAfter';
import { AdminFailure, AdminLoading, AdminPage } from './AdminPage';
import { CourseDialog } from './CourseDialog';
import styles from './CourseEditorPage.module.css';
import { MoveButtons } from './MoveButtons';
import { SectionDialog } from './SectionDialog';
import { StatusActions } from './StatusActions';

const LEVELS = { BEGINNER: 'Beginner', INTERMEDIATE: 'Intermediate', ADVANCED: 'Advanced' };

/** A course with everything in it, to change what it is made of. */
export function CourseEditorPage() {
  const { courseId = '' } = useParams();
  const query = useQuery(adminCourseQuery(courseId));
  const { hasFailed, ...failure } = loadFailure([query]);
  usePageTitle(query.data?.title ?? 'Course');

  if (hasFailed) return <AdminFailure title="The course did not load" {...failure} />;
  if (!query.data) return <AdminLoading what="the course" />;
  return <CourseEditor key={courseId} course={query.data} />;
}

type OpenDialog =
  | { kind: 'details' | 'publish' | 'newSection' }
  | { kind: 'section' | 'deleteSection'; section: AdminSection };

function CourseEditor({ course }: { course: AdminCourseOutline }) {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<OpenDialog>();
  const closeDialog = () => setDialog(undefined);
  // The dialogs show their own failures.
  const form = useContentChange<AdminCourseOutline>();
  const hasPremium = useFeature('premium');
  const change = useContentAction<AdminCourseOutline | void>();

  const { id, sections } = course;
  const lessons = sections.flatMap((section) => section.lessons);
  const drafts = lessons.filter(({ status }) => status === 'DRAFT').length;
  const isBusy = change.isPending;
  const focusAfter = useFocusAfter(sections);

  /** The buttons stay in use meanwhile, because a disabled one would lose the focus. */
  function move(movedId: string, by: Direction, send: () => Promise<AdminCourseOutline>) {
    if (isBusy) return;
    focusAfter(moveButtonIds(movedId, by));
    change.run(send);
  }

  function moveSection(index: number, by: Direction) {
    const all = sections.map((section) => section.id);
    const ids = moved(all, index, by);
    if (ids) move(all[index]!, by, () => orderSections(id, ids));
  }

  function publish(withLessons: boolean) {
    change.run(() => setCourseStatus(id, 'publish', withLessons));
  }

  return (
    <AdminPage>
      <div className={styles.columns}>
        <div className={styles.details}>
          <h1 className={styles.title}>{course.title}</h1>
          <p className={styles.facts}>
            <strong>{STATUS_LABELS[course.status]}</strong>, {LEVELS[course.skill_level]},{' '}
            {course.puzzle}
            {hasPremium && course.needs_premium && ', Premium'}
          </p>
          <p className={styles.description}>{course.description}</p>
          <div className={styles.actions}>
            <Button kind="secondary" size="small" onClick={() => setDialog({ kind: 'details' })}>
              Edit details
            </Button>
            <StatusActions
              kind="course"
              status={course.status}
              isDeletable={course.is_deletable}
              deleteText={
                lessons.length > 0
                  ? `Its ${countOf(lessons.length, 'lesson')} will be deleted with it. This cannot be undone.`
                  : 'This cannot be undone.'
              }
              canPublish={lessons.length > 0}
              disabled={isBusy}
              onPublish={() => (drafts > 0 ? setDialog({ kind: 'publish' }) : publish(false))}
              onWithdraw={(action) => change.run(() => setCourseStatus(id, action))}
              onDelete={() =>
                change.run(
                  () => deleteCourse(id),
                  () => void navigate('/admin'),
                )
              }
            />
          </div>
          {course.source === 'FILES' && (
            <p className={styles.note}>
              This course comes from the files of the project. Once you change it here, the import
              leaves it alone.
            </p>
          )}
        </div>
        <div>
          {sections.map((section, index) => (
            <section key={section.id} aria-labelledby={section.id} className={styles.section}>
              <div className={styles.sectionHead}>
                <h2 id={section.id} className={styles.sectionTitle}>
                  {section.title}
                </h2>
                <span className={styles.move}>
                  <MoveButtons
                    id={section.id}
                    name={section.title}
                    canMoveUp={index > 0}
                    canMoveDown={index < sections.length - 1}
                    onMove={(by) => moveSection(index, by)}
                  />
                </span>
              </div>
              {section.description && (
                <p className={styles.sectionDescription}>{section.description}</p>
              )}
              {section.lessons.length > 0 && (
                <ol className={styles.lessons}>
                  {section.lessons.map((lesson) => (
                    <li key={lesson.id} className={styles.lesson}>
                      <TextLink to={adminLessonPath(id, lesson.id)} className={styles.lessonTitle}>
                        {lesson.title}
                      </TextLink>
                      <span className={styles.status}>{STATUS_LABELS[lesson.status]}</span>
                      <span className={styles.move}>
                        <MoveButtons
                          id={lesson.id}
                          name={lesson.title}
                          canMoveUp={moveLesson(sections, lesson.id, 'up') !== null}
                          canMoveDown={moveLesson(sections, lesson.id, 'down') !== null}
                          onMove={(by) => {
                            const order = moveLesson(sections, lesson.id, by);
                            if (order)
                              move(lesson.id, by, () => orderLessons(order.sectionId, order.ids));
                          }}
                        />
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              <div className={styles.sectionActions}>
                <TextLink to={newLessonPath(id, section.id)}>Write a lesson</TextLink>
                <LinkButton
                  aria-label={`Edit the section ${section.title}`}
                  onClick={() => setDialog({ kind: 'section', section })}
                >
                  Edit section
                </LinkButton>
                {section.lessons.every(({ is_deletable }) => is_deletable) && (
                  <LinkButton
                    aria-label={`Delete the section ${section.title}`}
                    disabled={isBusy}
                    onClick={() => setDialog({ kind: 'deleteSection', section })}
                  >
                    Delete section
                  </LinkButton>
                )}
              </div>
            </section>
          ))}
          <Button
            kind="secondary"
            className={styles.addSection}
            onClick={() => setDialog({ kind: 'newSection' })}
          >
            Add a section
          </Button>
        </div>
      </div>

      <CourseDialog
        open={dialog?.kind === 'details'}
        title="Edit the course"
        submitLabel="Save course"
        initial={course}
        change={form}
        onSubmit={({ title, description, puzzle, skill_level, needs_premium }) =>
          form.mutate(
            () => changeCourse(id, { title, description, puzzle, skill_level, needs_premium }),
            { onSuccess: closeDialog },
          )
        }
        onClose={closeDialog}
      />
      <SectionDialog
        open={dialog?.kind === 'newSection'}
        title="New section"
        submitLabel="Add section"
        change={form}
        onSubmit={(details) =>
          form.mutate(() => createSection(id, details), { onSuccess: closeDialog })
        }
        onClose={closeDialog}
      />
      <SectionDialog
        open={dialog?.kind === 'section'}
        title="Edit the section"
        submitLabel="Save section"
        initial={dialog?.kind === 'section' ? dialog.section : undefined}
        change={form}
        onSubmit={(details) =>
          dialog?.kind === 'section' &&
          form.mutate(() => changeSection(dialog.section.id, details), { onSuccess: closeDialog })
        }
        onClose={closeDialog}
      />
      <Dialog
        open={dialog?.kind === 'deleteSection'}
        onClose={closeDialog}
        title="Delete this section?"
        description={
          dialog?.kind === 'deleteSection' && dialog.section.lessons.length > 0
            ? `Its ${countOf(dialog.section.lessons.length, 'lesson')} will be deleted with it. This cannot be undone.`
            : 'This cannot be undone.'
        }
        actions={
          <>
            <Button
              kind="destructive"
              onClick={() => {
                if (dialog?.kind !== 'deleteSection') return;
                closeDialog();
                change.run(() => deleteSection(dialog.section.id));
              }}
            >
              Delete section
            </Button>
            <Button kind="secondary" onClick={closeDialog}>
              Keep it
            </Button>
          </>
        }
      />
      <PublishDialog
        open={dialog?.kind === 'publish'}
        drafts={drafts}
        needsDrafts={course.published_lesson_count === 0}
        onPublish={(withLessons) => {
          closeDialog();
          publish(withLessons);
        }}
        onClose={closeDialog}
      />
    </AdminPage>
  );
}

interface PublishDialogProps {
  open: boolean;
  drafts: number;
  /** Whether nothing in the course would be public without them. */
  needsDrafts: boolean;
  onPublish: (withLessons: boolean) => void;
  onClose: () => void;
}

/** Asks what happens to the lessons that are not finished yet. */
function PublishDialog({ open, drafts, needsDrafts, onPublish, onClose }: PublishDialogProps) {
  const [withLessons, setWithLessons] = useState(true);
  const count = drafts === 1 ? 'a draft' : `${drafts} drafts`;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Publish this course?"
      description={
        needsDrafts
          ? `Everyone can open it then, together with its ${countOf(drafts, 'lesson')}.`
          : `Everyone can open it then. It has ${count}, which nobody sees until you publish ${drafts === 1 ? 'it' : 'them'}.`
      }
      actions={
        <>
          <Button onClick={() => onPublish(needsDrafts || withLessons)}>Publish course</Button>
          <Button kind="secondary" onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      {!needsDrafts && (
        <Checkbox checked={withLessons} onChange={setWithLessons}>
          Publish {drafts === 1 ? 'the draft' : 'the drafts'} as well
        </Checkbox>
      )}
    </Dialog>
  );
}
