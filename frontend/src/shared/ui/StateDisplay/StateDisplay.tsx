import { X } from 'lucide-react';
import type { HTMLAttributes, ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import { Button } from '../Button/Button';
import { IconButton } from '../IconButton/IconButton';
import { Spinner } from '../Spinner/Spinner';
import { StatusMessage } from '../StatusMessage/StatusMessage';
import styles from './StateDisplay.module.css';

type HeadingLevel = 1 | 2 | 3;

interface StatePanelProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title: ReactNode;
  description?: ReactNode;
  headingLevel?: HeadingLevel;
  /** Shows a close button that calls this. */
  onDismiss?: () => void;
  dismissLabel?: string;
  status?: ReactNode;
  actions?: ReactNode;
}

/**
 * Shared layout of the design's empty, loading and error variants: an H3
 * title, a description, an optional status line and right-aligned actions
 * on the base surface.
 */
function StatePanel({
  title,
  description,
  headingLevel = 2,
  onDismiss,
  dismissLabel = 'Close',
  status,
  actions,
  className,
  ...rest
}: StatePanelProps) {
  const Heading = `h${headingLevel}` as const;

  return (
    <section {...rest} className={cx(styles.panel, className)}>
      <div className={styles.heading}>
        <Heading className={styles.title}>{title}</Heading>
        {onDismiss && (
          <IconButton
            label={dismissLabel}
            variant="ghost"
            icon={<X size={20} />}
            onClick={onDismiss}
          />
        )}
      </div>
      {description && <p className={styles.description}>{description}</p>}
      {status}
      {actions && <div className={styles.actions}>{actions}</div>}
    </section>
  );
}

interface StateDisplayBaseProps {
  title?: ReactNode;
  description?: ReactNode;
  headingLevel?: HeadingLevel;
  onDismiss?: () => void;
  className?: string;
}

export interface LoadingStateProps extends StateDisplayBaseProps {
  busyLabel?: string;
}

/**
 * Shown while content loads; announced politely. Not marked aria-busy, which
 * would let screen readers hold the announcement back; set that on the
 * content being loaded instead.
 */
export function LoadingState({
  title = 'Please wait',
  description,
  busyLabel = 'Loading…',
  ...rest
}: LoadingStateProps) {
  return (
    <StatePanel
      {...rest}
      role="status"
      title={title}
      description={description}
      actions={
        <p className={styles.busy}>
          <Spinner />
          {busyLabel}
        </p>
      }
    />
  );
}

export interface EmptyStateProps extends StateDisplayBaseProps {
  /** The next step, e.g. a Button or ButtonLink. */
  action?: ReactNode;
}

/** Shown when there is nothing to display yet, with the next step. */
export function EmptyState({ title = 'Nothing here yet', action, ...rest }: EmptyStateProps) {
  return <StatePanel {...rest} title={title} actions={action} />;
}

export interface ErrorStateProps extends StateDisplayBaseProps {
  /** Explicit error line under the description. */
  message?: ReactNode;
  /** Shows a "Try again" button that calls this. */
  onRetry?: () => void;
  retryLabel?: string;
  /** Extra actions shown before the retry button. */
  action?: ReactNode;
}

/** Shown when content could not be loaded or an action failed. */
export function ErrorState({
  title = 'Something went wrong',
  message = 'This action could not be completed.',
  onRetry,
  retryLabel = 'Try again',
  action,
  ...rest
}: ErrorStateProps) {
  const actions =
    action || onRetry ? (
      <>
        {action}
        {onRetry && <Button onClick={onRetry}>{retryLabel}</Button>}
      </>
    ) : undefined;

  return (
    <StatePanel
      {...rest}
      title={title}
      status={message && <StatusMessage tone="error">{message}</StatusMessage>}
      actions={actions}
    />
  );
}
