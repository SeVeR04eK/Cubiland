import { Check, Info, TriangleAlert, X } from 'lucide-react';

import { cx } from '@/shared/lib/cx';

import { IconButton } from '../IconButton/IconButton';
import styles from './Toaster.module.css';
import { type Toast, type ToastTone, useToastStore } from './toastStore';

const icons = { info: Info, success: Check, error: TriangleAlert } satisfies Record<
  ToastTone,
  unknown
>;

/**
 * Renders the toast queue. Mount it once at the app root. Both live regions
 * stay in the DOM, empty until needed, so screen readers announce toasts
 * added later: errors assertively, the rest politely.
 */
export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  function renderToast(item: Toast) {
    const Icon = icons[item.tone];
    return (
      <div key={item.id} className={cx(styles.toast, styles[item.tone])}>
        <Icon aria-hidden="true" size={20} className={styles.icon} />
        <div className={styles.content}>
          <p className={styles.title}>{item.title}</p>
          {item.description && <p className={styles.description}>{item.description}</p>}
        </div>
        <IconButton
          label="Dismiss notification"
          variant="ghost"
          icon={<X size={20} />}
          onClick={() => dismiss(item.id)}
        />
      </div>
    );
  }

  return (
    <section aria-label="Notifications" className={styles.region}>
      <div aria-live="assertive" className={styles.list}>
        {toasts.filter((item) => item.tone === 'error').map(renderToast)}
      </div>
      <div aria-live="polite" className={styles.list}>
        {toasts.filter((item) => item.tone !== 'error').map(renderToast)}
      </div>
    </section>
  );
}
