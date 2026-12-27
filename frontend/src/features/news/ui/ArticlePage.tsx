import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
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
  usePageTitle(article.data?.title ?? t`News`);

  if (article.error instanceof ApiError && article.error.status === 404) {
    return (
      <MatPage
        cube="lostCorner"
        title={t`There is no such article`}
        text={t`The address is wrong, or the article is no longer online.`}
        actions={
          <ButtonLink to={NEWS_PATH}>
            <Trans>Go to the news</Trans>
          </ButtonLink>
        }
      />
    );
  }
  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`The article did not load`}
        text={t`Check your connection, then load it again.`}
        actions={
          <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
            <Trans>Load it again</Trans>
          </Button>
        }
      />
    );
  }
  if (!article.data) {
    return (
      <main data-ground="sheet" style={{ flex: 1 }}>
        <p role="status" className="visually-hidden">
          <Trans>Loading the article</Trans>
        </p>
      </main>
    );
  }
  return <ArticleView {...article.data} />;
}
