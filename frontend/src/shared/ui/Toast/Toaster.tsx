import { Check, Info, TriangleAlert, X } from 'lucide-react';

import { cx } from '@/shared/lib/cx';

import { IconButton } from '../IconButton/IconButton';
import styles from './Toaster.module.css';
import { type ToastTone, useToastStore } from './toastStore';

const icons = { info: Info, success: Check, error: TriangleAlert } satisfies Record<
  ToastTone,
  unknown
>;

/**
 * Renders the toast queue. Mount it once at the app root; the region stays
 * in the DOM so screen readers pick up toasts added later.
 */
export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  return (
    <section aria-label="Notifications" className={styles.region}>
      {toasts.map((item) => {
        const Icon = icons[item.tone];
        return (
          <div
            key={item.id}
            role={item.tone === 'error' ? 'alert' : 'status'}
            className={cx(styles.toast, styles[item.tone])}
          >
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
      })}
    </section>
  );
}
