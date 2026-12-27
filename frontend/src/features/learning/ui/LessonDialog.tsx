import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { type LoginLocationState, useAuthStore } from '@/features/identity';
import { Button, ButtonLink, Dialog } from '@/shared/ui';

import type { LessonSummary } from '../api/types';
import { lessonPath, whatOpens } from '../lib/course';

interface LessonDialogProps {
  courseId: string;
  /** Every lesson of the course, in order. */
  lessons: LessonSummary[];
  /** The next lesson of the user; none for a visitor. */
  next: LessonSummary | undefined;
  /** The locked lesson that was chosen. */
  lesson: LessonSummary | null;
  /** Whether the user would need Premium for the course. */
  isClosed: boolean;
  onClose: () => void;
}

/** Says why a lesson does not open, and what opens it. */
export function LessonDialog({
  courseId,
  lessons,
  next,
  lesson,
  isClosed,
  onClose,
}: LessonDialogProps) {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  // By id, because the lessons may have been loaded again since it was chosen.
  const number = lessons.findIndex(({ id }) => id === lesson?.id) + 1;
  const open = number > 0;

  if (isClosed) {
    return (
      <Dialog
        open={open}
        onClose={onClose}
        title={t`This lesson is in Premium`}
        description={t`The beginner course stays free. Premium adds more courses after it.`}
        actions={
          <>
            <ButtonLink to="/premium">
              <Trans>See Premium</Trans>
            </ButtonLink>
            <Button kind="secondary" onClick={onClose}>
              <Trans>Close</Trans>
            </Button>
          </>
        }
      />
    );
  }

  if (!signedIn) {
    const loginState: LoginLocationState = {
      from: lessons[0] && lessonPath(courseId, lessons[0].id),
    };
    return (
      <Dialog
        open={open}
        onClose={onClose}
        closeLabel={t`Stay here`}
        title={t`Lessons need an account`}
        description={t`It is free. Cubiland uses it to remember which lessons you have finished.`}
        actions={
          <>
            <ButtonLink to="/register" state={loginState}>
              <Trans>Create account</Trans>
            </ButtonLink>
            <ButtonLink to="/login" state={loginState} kind="secondary">
              <Trans>Sign in</Trans>
            </ButtonLink>
          </>
        }
      />
    );
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t`Lesson ${number} is still locked`}
      description={whatOpens(lessons, number, next)}
      actions={
        <>
          {next && (
            <ButtonLink to={lessonPath(courseId, next.id)}>
              <Trans>Go to lesson {lessons.indexOf(next) + 1}</Trans>
            </ButtonLink>
          )}
          <Button kind="secondary" onClick={onClose}>
            <Trans>Close</Trans>
          </Button>
        </>
      }
    />
  );
}
