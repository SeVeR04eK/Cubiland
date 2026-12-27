import { useQuery } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { useParams } from 'react-router';

import { articlePath, ArticleView } from '@/features/news';
import { formatFullDay } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import {
  Button,
  Choice,
  Dialog,
  StatusMessage,
  TextArea,
  TextField,
  TextLink,
  toast,
  useFailureMessage,
} from '@/shared/ui';

import {
  type AdminArticle,
  adminArticleQuery,
  changeArticle,
  createArticle,
  deleteArticle,
  setArticleStatus,
} from '../api/newsApi';
import {
  ARTICLE_LIMITS,
  type ArticleDraft,
  type ArticleProblems,
  detailsOfArticle,
  draftOfArticle,
  problemsOfArticle,
} from '../lib/articleDraft';
import { useArticleChange } from '../model/useArticleChange';
import { isConflict } from '../model/useContentChange';
import { useUnsavedChanges } from '../model/useUnsavedChanges';
import { AdminFailure, AdminLoading, AdminPage } from './AdminPage';
import { LeaveQuestion } from './LeaveQuestion';
import styles from './LessonEditorPage.module.css';

const VIEWS = [
  { value: 'write', label: 'Write' },
  { value: 'preview', label: 'Preview' },
] as const;
const LIST = '/admin/news';

export function NewArticlePage() {
  usePageTitle('New article');
  return <ArticleEditor />;
}

/** Changes an article, and whether readers see it. */
export function ArticleEditorPage() {
  const { articleId = '' } = useParams();
  const article = useQuery(adminArticleQuery(articleId));
  const { hasFailed, ...failure } = loadFailure([article]);
  usePageTitle(article.data?.title ?? 'Article');

  if (hasFailed) return <AdminFailure title="The article did not load" {...failure} />;
  if (!article.data) return <AdminLoading what="the article" />;
  return <ArticleEditor key={articleId} article={article.data} />;
}

/** `article` is missing as long as it is not saved for the first time. */
function ArticleEditor({ article }: { article?: AdminArticle }) {
  const formRef = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const [view, setView] = useState<'write' | 'preview'>('write');
  /** The text that the draft began with. Another one can be stored in the meantime. */
  const [base, setBase] = useState(article);
  const [draft, setDraft] = useState(() => draftOfArticle(article));
  const [problems, setProblems] = useState<ArticleProblems>({});
  const [isDeleting, setIsDeleting] = useState(false);
  const save = useArticleChange<AdminArticle>();
  const status = useArticleChange<AdminArticle>();
  const remove = useArticleChange<void>();
  /** The last change of the status, with what follows it. */
  const again = useRef<() => void>(undefined);
  useFailureMessage(
    { title: 'The change was not saved', description: 'Check your connection, then try again.' },
    status.isError || remove.isError,
    () => (status.isError ? again.current?.() : setIsDeleting(true)),
  );

  const details = detailsOfArticle(draft);
  const isChanged =
    JSON.stringify(details) !== JSON.stringify(detailsOfArticle(draftOfArticle(base)));
  const { leaveTo, question } = useUnsavedChanges(isChanged);
  const isBusy = isChanged || status.isPending || remove.isPending;

  /** Goes on from what is stored now. */
  function continueWith(saved: AdminArticle) {
    setBase(saved);
    setDraft(draftOfArticle(saved));
  }

  function change(changes: Partial<ArticleDraft>) {
    setDraft((current) => ({ ...current, ...changes }));
    // What was wrong may be right now; the next attempt checks all of it again.
    setProblems({});
    save.reset();
    // Trying these again would put the stored text in the place of this one.
    status.reset();
    remove.reset();
  }

  /** Whether the draft can be saved and shown. Otherwise the first problem gets the focus. */
  function isReady(): boolean {
    const found = problemsOfArticle(draft);
    setProblems(found);
    const first = Object.keys(found)[0];
    if (first === undefined) return true;
    formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    return false;
  }

  function submit() {
    if (save.isPending || !isReady()) return;
    save.mutate(
      () => (base ? changeArticle(base.id, details, base.updated_at) : createArticle(details)),
      {
        onSuccess: (saved) => {
          continueWith(saved);
          toast.success('Article saved');
          if (!article) leaveTo(`${LIST}/${saved.id}`);
        },
      },
    );
  }

  function changeStatus(id: string, action: 'publish' | 'unpublish') {
    remove.reset();
    // The answer can also hold a text that someone else has saved in the meantime.
    again.current = () =>
      status.mutate(() => setArticleStatus(id, action), {
        onSuccess: (saved) => continueWith(saved),
      });
    again.current();
  }

  const field = (name: keyof ArticleDraft) => ({
    name,
    value: draft[name],
    maxLength: ARTICLE_LIMITS[name],
    error: problems[name],
    readOnly: save.isPending || status.isPending,
    onChange: (event: { target: { value: string } }) => change({ [name]: event.target.value }),
  });

  return (
    <>
      <section aria-labelledby={titleId} data-ground="sheet" className={styles.bar}>
        <div className={styles.about}>
          <h1 id={titleId} className={styles.title}>
            {base?.title ?? 'New article'}
          </h1>
          {article && (
            <p className={styles.facts}>
              {article.is_published && article.slug && article.published_at ? (
                <>
                  Published on {formatFullDay(article.published_at)},{' '}
                  <TextLink to={articlePath(article.slug)}>see it online</TextLink>
                </>
              ) : (
                'Draft, which only administrators see'
              )}
            </p>
          )}
        </div>
        <div className={styles.actions}>
          <Choice
            label="View"
            options={VIEWS}
            value={view}
            onChange={(next) => {
              if (next === 'write' || isReady()) setView(next);
            }}
          />
          <Button
            size="small"
            disabled={base !== undefined && !isChanged}
            loading={save.isPending}
            loadingLabel="Saving"
            onClick={submit}
          >
            Save article
          </Button>
          {article && (
            <Button
              kind="secondary"
              size="small"
              disabled={isBusy}
              onClick={() =>
                changeStatus(article.id, article.is_published ? 'unpublish' : 'publish')
              }
            >
              {article.is_published ? 'Take offline' : 'Publish'}
            </Button>
          )}
          {article && !article.is_published && (
            <Button
              kind="secondary"
              size="small"
              disabled={isBusy}
              onClick={() => setIsDeleting(true)}
            >
              Delete
            </Button>
          )}
        </div>
        <p className={styles.hint}>
          {article && isChanged && 'Save your changes before you publish or withdraw the article.'}
        </p>
        {save.isError && (
          <StatusMessage tone="error" boxed>
            {isConflict(save.error)
              ? 'This article was changed somewhere else since you opened it. Copy what you want to keep, then load the page again.'
              : 'The article was not saved. Check your connection, then try again.'}
          </StatusMessage>
        )}
      </section>
      {view === 'preview' ? (
        <ArticleView
          {...details}
          published_at={article?.published_at ?? article?.updated_at ?? new Date().toISOString()}
        />
      ) : (
        <AdminPage>
          <form
            ref={formRef}
            noValidate
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <TextField label="Title" autoComplete="off" {...field('title')} />
            <TextArea
              label="Text"
              hint="An empty line begins a new paragraph."
              rows={14}
              {...field('text')}
            />
            <TextField
              label="Source"
              hint="Whose page you know it from. Leave this and the address empty for news of Cubiland itself."
              autoComplete="off"
              {...field('sourceName')}
            />
            <TextField
              label="Address of the source"
              type="url"
              autoComplete="off"
              {...field('sourceUrl')}
            />
            {/* Enter in a field saves, as in every form. */}
            <button type="submit" hidden />
          </form>
        </AdminPage>
      )}
      <LeaveQuestion {...question} />
      {article && (
        <Dialog
          open={isDeleting}
          onClose={() => setIsDeleting(false)}
          title="Delete this article?"
          description="This cannot be undone."
          actions={
            <>
              <Button
                kind="destructive"
                onClick={() => {
                  setIsDeleting(false);
                  status.reset();
                  remove.mutate(() => deleteArticle(article.id), {
                    onSuccess: () => leaveTo(LIST),
                  });
                }}
              >
                Delete article
              </Button>
              <Button kind="secondary" onClick={() => setIsDeleting(false)}>
                Keep it
              </Button>
            </>
          }
        />
      )}
    </>
  );
}
