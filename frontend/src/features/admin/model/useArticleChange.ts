import { useMutation, useQueryClient } from '@tanstack/react-query';

import { NEWS_KEY } from '@/features/news';

import { ADMIN_NEWS, type AdminArticle, adminArticleQuery } from '../api/newsApi';

/** Sends a change of an article, and shows it wherever the article is. */
export function useArticleChange<Result extends AdminArticle | void>() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (send: () => Promise<Result>) => send(),
    onSuccess: (saved) => {
      // At once, so that the page does not show the old state until it is loaded again.
      if (saved) queryClient.setQueryData(adminArticleQuery(saved.id).queryKey, saved);
    },
    // Not waited for. After a failure, someone else may have changed it.
    onSettled: () => {
      for (const queryKey of [ADMIN_NEWS, NEWS_KEY]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}
