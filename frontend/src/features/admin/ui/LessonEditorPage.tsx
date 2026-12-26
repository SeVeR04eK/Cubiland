import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router';

import { LessonReading } from '@/features/learning';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, Choice, Dialog, StatusMessage, TextArea, TextField, toast } from '@/shared/ui';

import { changeLesson, createLesson, deleteLesson, setLessonStatus } from '../api/adminApi';
import { adminCourseQuery, adminLessonQuery } from '../api/queries';
import type { AdminCourseOutline, AdminLesson } from '../api/types';
import {
  detailsOf,
  draftOf,
  type LessonDraft,
  MAX_TEXT_LENGTH,
  MAX_TITLE_LENGTH,
  newDraft,
  type Problems,
  problemsOf,
} from '../lib/lessonDraft';
import { adminCoursePath, adminLessonPath, STATUS_LABELS } from '../lib/publication';
import { isConflict, useContentAction, useContentChange } from '../model/useContentChange';
import { useIsUploading } from '../model/useIsUploading';
import { AdminFailure, AdminLoading, AdminPage } from './AdminPage';
import { BlockEditor } from './BlockEditor';
import styles from './LessonEditorPage.module.css';
import { StatusActions } from './StatusActions';

const VIEWS = [
  { value: 'write', label: 'Write' },
  { value: 'preview', label: 'Preview' },
] as const;

/** Writes a new lesson into the section that the address names. */
export function NewLessonPage() {
  const { courseId = '', sectionId = '' } = useParams();
  const course = useQuery(adminCourseQuery(courseId));
  const { hasFailed, ...failure } = loadFailure([course]);
  usePageTitle('New lesson');

  if (hasFailed) return <AdminFailure title="The course did not load" {...failure} />;
  if (!course.data) return <AdminLoading what="the course" />;
  return <LessonEditor key={sectionId} course={course.data} sectionId={sectionId} />;
}

/** Changes a lesson and its status. */
export function LessonEditorPage() {
  const { courseId = '', lessonId = '' } = useParams();
  const course = useQuery(adminCourseQuery(courseId));
  const lesson = useQuery(adminLessonQuery(lessonId));
  const { hasFailed, ...failure } = loadFailure([course, lesson]);
  usePageTitle(lesson.data?.title ?? 'Lesson');

  if (hasFailed) return <AdminFailure title="The lesson did not load" {...failure} />;
  if (!course.data || !lesson.data) return <AdminLoading what="the lesson" />;
  return (
    <LessonEditor
      key={lessonId}
      course={course.data}
      sectionId={lesson.data.section_id}
      lesson={lesson.data}
    />
  );
}

interface LessonEditorProps {
  course: AdminCourseOutline;
  sectionId: string;
  /** Missing as long as it is not saved for the first time. */
  lesson?: AdminLesson;
}

function LessonEditor({ course, sectionId, lesson }: LessonEditorProps) {
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const [view, setView] = useState<'write' | 'preview'>('write');
  /** The text that the draft began with. Another one can be stored in the meantime. */
  const [base, setBase] = useState(lesson);
  const [draft, setDraft] = useState<LessonDraft>(() => (lesson ? draftOf(lesson) : newDraft()));
  const [problems, setProblems] = useState<Problems>({});
  const save = useContentChange<AdminLesson>();
  const status = useContentAction<AdminLesson | AdminCourseOutline>();
  const isSending = save.isPending || status.isPending;
  const isUploading = useIsUploading();

  const details = detailsOf(draft);
  const isChanged =
    JSON.stringify(details) !== JSON.stringify(detailsOf(base ? draftOf(base) : newDraft()));
  const isLeaving = useRef(false);
  const blocker = useBlocker(() => isChanged && !isLeaving.current);
  useWarningBeforeUnload(isChanged);

  function leaveTo(path: string) {
    isLeaving.current = true;
    void navigate(path, { replace: true });
  }

  /** Goes on from what is stored now. */
  function continueWith(saved: AdminLesson) {
    setBase(saved);
    setDraft(draftOf(saved));
  }

  function change(changes: Partial<LessonDraft>) {
    setDraft((current) => ({ ...current, ...changes }));
    // What was wrong may be right now; the next attempt checks all of it again.
    setProblems({});
    save.reset();
  }

  /** Whether the draft can be saved and shown. Otherwise the first problem gets the focus. */
  function isReady(): boolean {
    const found = problemsOf(draft);
    setProblems(found);
    const first = Object.keys(found)[0];
    if (first === undefined) return true;
    formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    return false;
  }

  function submit() {
    if (save.isPending || isUploading || !isReady()) return;
    save.mutate(
      () =>
        base ? changeLesson(base.id, details, base.updated_at) : createLesson(sectionId, details),
      {
        onSuccess: (saved) => {
          continueWith(saved);
          toast.success('Lesson saved');
          if (!lesson) leaveTo(adminLessonPath(course.id, saved.id));
        },
      },
    );
  }

  function changeStatus(send: () => Promise<AdminLesson>) {
    // The answer can also hold a text that someone else has saved in the meantime.
    status.run(send, (saved) => 'content' in saved && continueWith(saved));
  }

  const isPublic = course.status === 'PUBLISHED';
  const isOnlyPublic =
    isPublic && lesson?.status === 'PUBLISHED' && course.published_lesson_count === 1;
  const isSaved = base !== undefined && !isChanged;

  return (
    <>
      <div data-ground="sheet" className={styles.bar}>
        <div className={styles.about}>
          <h1 className={styles.title}>{base?.title ?? 'New lesson'}</h1>
          <p className={styles.facts}>
            {course.title}
            {lesson && `, ${STATUS_LABELS[lesson.status].toLowerCase()}`}
          </p>
        </div>
        <div className={styles.actions}>
          <Choice
            label="View"
            options={VIEWS}
            value={view}
            disabled={isUploading}
            onChange={(next) => {
              if (next === 'write' || isReady()) setView(next);
            }}
          />
          <Button
            size="small"
            disabled={isSaved || isUploading}
            loading={save.isPending}
            loadingLabel="Saving"
            onClick={submit}
          >
            Save lesson
          </Button>
          {lesson && (
            <StatusActions
              kind="lesson"
              status={lesson.status}
              isDeletable={lesson.is_deletable}
              deleteText="This cannot be undone."
              canPublish={isPublic}
              canWithdraw={!isOnlyPublic}
              disabled={isChanged || isUploading || status.isPending}
              onPublish={() => changeStatus(() => setLessonStatus(lesson.id, 'publish'))}
              onWithdraw={(action) => changeStatus(() => setLessonStatus(lesson.id, action))}
              onDelete={() =>
                status.run(
                  () => deleteLesson(lesson.id),
                  () => leaveTo(adminCoursePath(course.id)),
                )
              }
            />
          )}
        </div>
        <p className={styles.hint}>
          {isUploading
            ? 'The lesson can be saved once the picture is uploaded.'
            : lesson && isChanged
              ? 'Save your changes before you publish or withdraw the lesson.'
              : lesson && !isPublic && lesson.status !== 'PUBLISHED'
                ? 'The lesson can be published once its course is.'
                : isOnlyPublic
                  ? 'This is the only public lesson of the course. Take the course offline instead.'
                  : undefined}
        </p>
        {save.isError && (
          <StatusMessage tone="error" boxed>
            {isConflict(save.error) && lesson ? (
              <>
                This lesson was changed somewhere else since you opened it. Copy what you want to
                keep, then load the page again.
              </>
            ) : (
              'The lesson was not saved. Check your connection, then try again.'
            )}
          </StatusMessage>
        )}
      </div>
      {view === 'preview' ? (
        <LessonReading
          lesson={{ id: lesson?.id ?? 'new', ...details }}
          place={<strong>{course.title}</strong>}
        />
      ) : (
        <AdminPage>
          <form
            ref={formRef}
            noValidate
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <TextField
              label="Title"
              name="title"
              autoComplete="off"
              maxLength={MAX_TITLE_LENGTH}
              value={draft.title}
              error={problems.title}
              readOnly={isSending}
              onChange={(event) => change({ title: event.target.value })}
            />
            <TextArea
              label="What the reader can do afterwards"
              name="objective"
              rows={2}
              maxLength={MAX_TEXT_LENGTH}
              value={draft.objective}
              error={problems.objective}
              readOnly={isSending}
              onChange={(event) => change({ objective: event.target.value })}
            />
            <BlockEditor
              blocks={draft.blocks}
              problems={problems}
              readOnly={isSending}
              onChange={(blocks) => change({ blocks })}
            />
          </form>
        </AdminPage>
      )}
      <Dialog
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        description="What you have written since the last time you saved is lost then."
        actions={
          <>
            <Button kind="destructive" onClick={() => blocker.proceed?.()}>
              Leave without saving
            </Button>
            <Button kind="secondary" onClick={() => blocker.reset?.()}>
              Keep writing
            </Button>
          </>
        }
      />
    </>
  );
}

/** Lets the browser ask as well, before the tab is closed or loaded again. */
function useWarningBeforeUnload(isActive: boolean) {
  useEffect(() => {
    if (!isActive) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isActive]);
}
