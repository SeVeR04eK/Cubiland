import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';

import { formatFullDay } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { useAddressState } from '@/shared/lib/useAddressState';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, LinkButton, MatPage, Skeleton, TextLink } from '@/shared/ui';

import { type Article, ARTICLES_ON_A_PAGE, newsQuery } from '../api/newsApi';
import { articlePath } from '../lib/newsPath';
import { paragraphsOf } from '../lib/paragraphs';
import styles from './NewsPage.module.css';

/** What happens in speedcubing, the newest first. */
export function NewsPage() {
  usePageTitle(t`News`);
  const [inAddress, setPage] = useAddressState('page');
  const page = /^[1-9]\d{0,3}$/.test(inAddress) ? Number(inAddress) : 1;
  const news = useQuery(newsQuery(page));
  const { hasFailed, isRetrying, retry } = loadFailure([news]);

  function open(next: number) {
    setPage(next === 1 ? '' : String(next));
    window.scrollTo({ top: 0 });
  }

  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`The news did not load`}
        text={t`Check your connection, then load it again.`}
        actions={
          <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
            <Trans>Load it again</Trans>
          </Button>
        }
      />
    );
  }

  const isLast = !news.data || page * ARTICLES_ON_A_PAGE >= news.data.pagination.total;
  return (
    <div data-ground="sheet" className={styles.sheet}>
      <h1 className={styles.title}>
        <Trans>News</Trans>
      </h1>
      {!news.data ? (
        <Loading />
      ) : news.data.items.length === 0 ? (
        <p className={styles.empty}>{page === 1 ? t`There is no news yet.` : t`That was all.`}</p>
      ) : (
        <ul className={styles.articles}>
          {news.data.items.map((article) => (
            <Row key={article.slug} article={article} />
          ))}
        </ul>
      )}
      {(page > 1 || !isLast) && (
        <p className={styles.pages}>
          {page > 1 && (
            <LinkButton onClick={() => open(page - 1)}>
              <Trans>Newer news</Trans>
            </LinkButton>
          )}
          {!isLast && (
            <LinkButton onClick={() => open(page + 1)}>
              <Trans>Older news</Trans>
            </LinkButton>
          )}
        </p>
      )}
    </div>
  );
}

function Row({ article }: { article: Article }) {
  return (
    <li className={styles.article}>
      <time dateTime={article.published_at} className={styles.date}>
        {formatFullDay(article.published_at)}
      </time>
      <div className={styles.about}>
        <h2 lang="en" className={styles.heading}>
          <TextLink to={articlePath(article.slug)}>{article.title}</TextLink>
        </h2>
        <p lang="en" className={styles.start}>
          {paragraphsOf(article.text)[0]}
        </p>
      </div>
    </li>
  );
}

function Loading() {
  return (
    <>
      <p role="status" className="visually-hidden">
        <Trans>Loading the news</Trans>
      </p>
      <div aria-hidden="true" className={styles.articles}>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={styles.article}>
            <Skeleton width={120} />
            <Skeleton width={280} height={20} />
          </div>
        ))}
      </div>
    </>
  );
}
