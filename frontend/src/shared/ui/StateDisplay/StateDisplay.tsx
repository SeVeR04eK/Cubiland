import type { HTMLAttributes, ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import { Button } from '../Button/Button';
import { StatusMessage } from '../StatusMessage/StatusMessage';
import styles from './StateDisplay.module.css';

interface StateDisplayBaseProps {
  /** Names the screen or section the state belongs to. */
  title: ReactNode;
  description?: ReactNode;
  headingLevel?: 1 | 2 | 3;
  className?: string;
}

interface StatePanelProps
  extends StateDisplayBaseProps, Omit<HTMLAttributes<HTMLElement>, 'title' | 'className'> {
  status?: ReactNode;
  actions?: ReactNode;
  actionsClassName?: string;
}

/** Shared 440 px feedback card of the design's empty, loading and error states. */
function StatePanel({
  title,
  description,
  headingLevel = 2,
  status,
  actions,
  actionsClassName,
  className,
  ...rest
}: StatePanelProps) {
  const Heading = `h${headingLevel}` as const;

  return (
    <section {...rest} className={cx(styles.panel, className)}>
      <Heading className={styles.title}>{title}</Heading>
      {description && <p className={styles.description}>{description}</p>}
      {status}
      {actions && <div className={cx(styles.actions, actionsClassName)}>{actions}</div>}
    </section>
  );
}

export type LoadingStateProps = StateDisplayBaseProps;

/**
 * Shown while content loads; announced politely. Not marked aria-busy, which
 * would let screen readers hold the announcement back; set that on the
 * content being loaded instead.
 */
export function LoadingState(props: LoadingStateProps) {
  return <StatePanel {...props} role="status" />;
}

export interface EmptyStateProps extends StateDisplayBaseProps {
  /** The next step, e.g. a Button or ButtonLink. */
  action?: ReactNode;
}

/** Shown when there is nothing to display yet, with the next step. */
export function EmptyState({ action, ...rest }: EmptyStateProps) {
  return <StatePanel {...rest} actions={action} />;
}

export interface ErrorStateProps extends StateDisplayBaseProps {
  /** What went wrong; announced at once. */
  message: ReactNode;
  /**
   * inline: a failed section, with a compact button. form: a failed form,
   * with the message framed and a full-width button.
   */
  variant?: 'inline' | 'form';
  /** Shows a retry button that calls this. */
  onRetry?: () => void;
  retryLabel?: string;
  /** Extra actions shown before the retry button. */
  action?: ReactNode;
}

/** Shown when content could not be loaded or an action failed. */
export function ErrorState({
  message,
  variant = 'inline',
  onRetry,
  retryLabel = variant === 'form' ? 'Try again' : 'Retry',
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
      status={
        <StatusMessage tone="error" boxed={variant === 'form'}>
          {message}
        </StatusMessage>
      }
      actions={actions}
      actionsClassName={variant === 'form' ? styles.formActions : undefined}
    />
  );
}

export interface SuccessStateProps extends StateDisplayBaseProps {
  /** What was done; announced politely. */
  message: ReactNode;
  /** The next step, e.g. a Button or ButtonLink. */
  action?: ReactNode;
}

/** Shown in place of a form once its action has succeeded. */
export function SuccessState({ message, action, ...rest }: SuccessStateProps) {
  return (
    <StatePanel
      {...rest}
      status={<StatusMessage tone="success">{message}</StatusMessage>}
      actions={action}
    />
  );
}
