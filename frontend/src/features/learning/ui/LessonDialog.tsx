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
  onClose: () => void;
}

/** Says why a lesson does not open, and what opens it. */
export function LessonDialog({ courseId, lessons, next, lesson, onClose }: LessonDialogProps) {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  // By id, because the lessons may have been loaded again since it was chosen.
  const number = lessons.findIndex(({ id }) => id === lesson?.id) + 1;
  const open = number > 0;

  if (!signedIn) {
    const loginState: LoginLocationState = {
      from: lessons[0] && lessonPath(courseId, lessons[0].id),
    };
    return (
      <Dialog
        open={open}
        onClose={onClose}
        closeButton={false}
        title="Lessons need an account"
        description="It is free. Cubiland uses it to remember which lessons you have finished."
        actions={
          <>
            <ButtonLink to="/register" state={loginState}>
              Create account
            </ButtonLink>
            <ButtonLink to="/login" state={loginState} kind="secondary">
              Sign in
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
      closeButton={false}
      title={`Lesson ${number} is still locked`}
      description={whatOpens(lessons, number, next)}
      actions={
        <>
          {next && (
            <ButtonLink to={lessonPath(courseId, next.id)}>
              Go to lesson {lessons.indexOf(next) + 1}
            </ButtonLink>
          )}
          <Button kind="secondary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    />
  );
}
