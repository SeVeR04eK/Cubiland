import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useNavigate } from 'react-router';

import { Button, ButtonLink, useFailureMessage } from '@/shared/ui';

import { completeLesson } from '../api/learningApi';
import type { LessonSummary } from '../api/types';
import { coursePath, lessonCompletionPath, lessonPath } from '../lib/course';
import { useSaveProgress } from '../model/useSaveProgress';
import styles from './LessonPage.module.css';

interface LessonEndProps {
  courseId: string;
  lessonId: string;
  isDone: boolean;
  number: number;
  /** The lesson after this one, if there is any. */
  following: LessonSummary | undefined;
}

/** What to do after a lesson: complete the lesson, or go on if that is done. */
export function LessonEnd({ courseId, lessonId, isDone, number, following }: LessonEndProps) {
  const navigate = useNavigate();
  const { mutate, isPending, isSuccess, isError } = useSaveProgress(completeLesson);

  function complete() {
    mutate(lessonId, {
      // Not called when the reader has left the lesson in the meantime.
      onSuccess: () =>
        navigate(lessonCompletionPath(courseId, lessonId), { state: { justDone: true } }),
    });
  }
  // Only the answer may have been lost; then the lesson is done.
  useFailureMessage({ title: t`The lesson could not be saved` }, isError && !isDone, complete);

  if (isDone && !isPending && !isSuccess) {
    return (
      <div className={styles.end}>
        {following ? (
          <ButtonLink to={lessonPath(courseId, following.id)}>
            <Trans>Go to lesson {number + 1}</Trans>
          </ButtonLink>
        ) : (
          <ButtonLink to={coursePath(courseId)}>
            <Trans>Go to the course</Trans>
          </ButtonLink>
        )}
        <p>
          <Trans>You have finished this lesson.</Trans>
        </p>
      </div>
    );
  }

  return (
    <div className={styles.end}>
      <Button loading={isPending || isSuccess} loadingLabel={t`Saving`} onClick={complete}>
        <Trans>Complete lesson</Trans>
      </Button>
      <p>
        {following
          ? t`Opens lesson ${number + 1}, ${following.title}.`
          : t`This is the last lesson of the course.`}
      </p>
    </div>
  );
}
