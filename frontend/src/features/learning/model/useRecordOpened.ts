import { t } from '@lingui/core/macro';
import { useEffect } from 'react';

import { useFailureMessage } from '@/shared/ui';

import { recordLessonOpened } from '../api/learningApi';
import { useSaveProgress } from './useSaveProgress';

/** Tells the API that the user has started the lesson. */
export function useRecordOpened(lessonId: string, isNew: boolean) {
  const { mutate, isError } = useSaveProgress(recordLessonOpened);
  useEffect(() => {
    if (isNew) mutate(lessonId);
  }, [isNew, lessonId, mutate]);
  useFailureMessage({ title: t`Your start was not saved` }, isError && isNew, () =>
    mutate(lessonId),
  );
}
