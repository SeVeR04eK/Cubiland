import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';

import { ApiError } from '@/services/api';
import { useFailureMessage } from '@/shared/ui';

import { ADMIN_CONTENT, adminCourseQuery, adminLessonQuery } from '../api/queries';
import type { AdminCourseOutline, AdminLesson } from '../api/types';

type Saved = AdminCourseOutline | AdminLesson | void;

/** What learners see of the courses. It has changed as well. */
const PUBLIC_KEYS = [['courses'], ['lessons'], ['course-progress']];

/** Sends a change of the content, and shows it wherever the content is. */
export function useContentChange<Result extends Saved>() {
  const queryClient = useQueryClient();
  const reload = () => {
    for (const queryKey of [ADMIN_CONTENT, ...PUBLIC_KEYS]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };

  return useMutation({
    mutationFn: (send: () => Promise<Result>) => send(),
    onSuccess: (saved) => {
      // At once, so that a page does not show the old state until it is loaded again.
      if (saved && 'sections' in saved) {
        queryClient.setQueryData(adminCourseQuery(saved.id).queryKey, saved);
      } else if (saved) {
        queryClient.setQueryData(adminLessonQuery(saved.id).queryKey, saved);
      }
      reload();
    },
    // Something else has changed in the meantime.
    onError: (error) => {
      if (isConflict(error)) reload();
    },
  });
}

/**
 * A change that is made at once, without a form. If it fails, a message offers
 * to try it again, together with what was to follow it. `reset` takes it back.
 */
export function useContentAction<Result extends Saved>() {
  const change = useContentChange<Result>();
  const again = useRef<() => void>(undefined);
  useFailureMessage(changeFailure(change.error), change.isError, () => again.current?.());

  function run(send: () => Promise<Result>, onSuccess?: (saved: Result) => void) {
    again.current = () => change.mutate(send, { onSuccess });
    again.current();
  }
  return { run, isPending: change.isPending, reset: change.reset };
}

export const isConflict = (error: unknown) => error instanceof ApiError && error.status === 409;

/** What to say when a change was not saved. */
export function changeFailure(error: unknown) {
  return isConflict(error)
    ? {
        title: 'The change does not fit any more',
        description:
          'The course was changed somewhere else in the meantime. Now you see it as it is.',
      }
    : { title: 'The change was not saved', description: 'Check your connection, then try again.' };
}
