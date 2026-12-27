import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';

import { ApiError } from '@/services/api';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage } from '@/shared/ui';

import { articleQuery } from '../api/newsApi';
import { NEWS_PATH } from '../lib/newsPath';
import { ArticleView } from './ArticleView';

export function ArticlePage() {
  const { slug = '' } = useParams();
  const article = useQuery(articleQuery(slug));
  const { hasFailed, isRetrying, retry } = loadFailure([article]);
  usePageTitle(article.data?.title ?? 'News');

  if (article.error instanceof ApiError && article.error.status === 404) {
    return (
      <MatPage
        cube="lostCorner"
        title="There is no such article"
        text="The address is wrong, or the article is no longer online."
        actions={<ButtonLink to={NEWS_PATH}>Go to the news</ButtonLink>}
      />
    );
  }
  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title="The article did not load"
        text="Check your connection, then load it again."
        actions={
          <Button loading={isRetrying} loadingLabel="Loading" onClick={retry}>
            Load it again
          </Button>
        }
      />
    );
  }
  if (!article.data) {
    return (
      <main data-ground="sheet" style={{ flex: 1 }}>
        <p role="status" className="visually-hidden">
          Loading the article
        </p>
      </main>
    );
  }
  return <ArticleView {...article.data} />;
}
