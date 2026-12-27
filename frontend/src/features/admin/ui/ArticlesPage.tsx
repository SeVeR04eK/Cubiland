import { useQuery } from '@tanstack/react-query';

import { formatRecentDay } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { ButtonLink, TextLink } from '@/shared/ui';

import { adminNewsQuery } from '../api/newsApi';
import { AdminFailure, AdminLoading, AdminPage } from './AdminPage';
import styles from './CoursesPage.module.css';

/** The news, with those articles that nobody else sees yet. */
export function ArticlesPage() {
  usePageTitle('News');
  const news = useQuery(adminNewsQuery());
  const { hasFailed, ...failure } = loadFailure([news]);

  if (hasFailed) return <AdminFailure title="The news did not load" {...failure} />;
  if (!news.data) return <AdminLoading what="the news" />;

  return (
    <AdminPage>
      <div className={styles.head}>
        <h1 className={styles.title}>News</h1>
        <ButtonLink to="/admin/news/new" size="small">
          New article
        </ButtonLink>
      </div>
      {news.data.length === 0 ? (
        <p className={styles.empty}>
          There is no article yet. The community pages get the tab “News” with the first one that
          you publish.
        </p>
      ) : (
        <ul className={styles.courses}>
          {news.data.map(({ id, title, is_published, published_at, updated_at }) => (
            <li key={id} className={styles.course}>
              <div className={styles.name}>
                <TextLink to={`/admin/news/${id}`}>{title}</TextLink>
                <span className={styles.detail}>Last changed {formatRecentDay(updated_at)}</span>
              </div>
              <span className={styles.lessons}>
                {is_published && published_at && `Since ${formatRecentDay(published_at)}`}
              </span>
              <span className={styles.status}>{is_published ? 'Published' : 'Draft'}</span>
            </li>
          ))}
        </ul>
      )}
    </AdminPage>
  );
}
