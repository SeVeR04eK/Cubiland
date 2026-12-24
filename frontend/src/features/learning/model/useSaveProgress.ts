import { useMutation, useQueryClient } from '@tanstack/react-query';

import { courseProgressQuery, learningStreakQuery } from '../api/queries';
import type { LessonProgress } from '../api/types';

/**
 * Saves progress in a lesson, then loads the progress of the course again,
 * because only the API knows which lessons that unlocks.
 */
export function useSaveProgress(
  courseId: string,
  save: (lessonId: string) => Promise<LessonProgress>,
) {
  const queryClient = useQueryClient();
  const reload = () => {
    void queryClient.invalidateQueries({ queryKey: learningStreakQuery().queryKey });
    return queryClient.invalidateQueries({ queryKey: courseProgressQuery(courseId).queryKey });
  };

  return useMutation({
    mutationFn: save,
    // Fails at once without a connection, instead of waiting for one unseen.
    networkMode: 'always',
    // Waited for, so the next screen starts with the new progress.
    onSuccess: reload,
    // The lesson may be locked or completed by now, for example in another tab.
    onError: () => void reload(),
  });
}
