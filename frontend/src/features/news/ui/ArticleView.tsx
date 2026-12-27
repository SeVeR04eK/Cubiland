import { formatFullDay } from '@/shared/lib/formatDate';
import { TextLink } from '@/shared/ui';

import type { Article } from '../api/newsApi';
import { paragraphsOf } from '../lib/paragraphs';
import styles from './ArticleView.module.css';

/** An article as readers see it. */
export function ArticleView({ title, text, source, published_at }: Omit<Article, 'slug'>) {
  return (
    <main data-ground="sheet" className={styles.sheet}>
      <article className={styles.article}>
        <header>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.date}>
            <time dateTime={published_at}>{formatFullDay(published_at)}</time>
          </p>
        </header>
        <div className={styles.text}>
          {paragraphsOf(text).map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
          {source && (
            <p className={styles.source}>
              Source: <TextLink to={source.url}>{source.name}</TextLink>
            </p>
          )}
        </div>
      </article>
    </main>
  );
}
