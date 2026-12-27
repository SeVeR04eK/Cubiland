import { t } from '@lingui/core/macro';
import { Check, Info, TriangleAlert, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';

import { cx } from '@/shared/lib/cx';
import { prefersReducedMotion } from '@/shared/lib/prefersReducedMotion';
import { usePresence } from '@/shared/lib/usePresence';

import { IconButton } from '../IconButton/IconButton';
import { LinkButton } from '../TextLink/TextLink';
import styles from './Toaster.module.css';
import { type Toast, type ToastTone, useToastStore } from './toastStore';

const icons = { info: Info, success: Check, error: TriangleAlert } satisfies Record<
  ToastTone,
  unknown
>;

/**
 * Renders the messages at the foot of the page. Mount it once at the app root.
 * Both live regions stay in the DOM, empty until needed, so screen readers
 * announce messages added later: errors assertively, the rest politely.
 */
export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  // A message that the store has dropped stays here until it has moved out.
  const [shown, setShown] = useState(toasts);
  const added = toasts.filter((item) => !shown.some(({ id }) => id === item.id));
  if (added.length > 0) setShown([...shown, ...added]);
  const regionRef = useSlidingMessages(shown);

  function renderMessages(messages: Toast[]) {
    return messages.map((item) => (
      <ToastMessage
        key={item.id}
        item={item}
        open={toasts.some(({ id }) => id === item.id)}
        onGone={() => setShown((current) => current.filter(({ id }) => id !== item.id))}
      />
    ));
  }

  return (
    <section ref={regionRef} aria-label={t`Notifications`} className={styles.region}>
      <div aria-live="assertive" className={styles.list}>
        {renderMessages(shown.filter((item) => item.tone === 'error'))}
      </div>
      <div aria-live="polite" className={styles.list}>
        {renderMessages(shown.filter((item) => item.tone !== 'error'))}
      </div>
    </section>
  );
}

/**
 * Lets the other messages slide to their new place when one comes or goes. The
 * animations add up, so another change on the way does not make them jump.
 */
function useSlidingMessages(shown: Toast[]) {
  const regionRef = useRef<HTMLElement>(null);
  const placesRef = useRef(new Map<Element, number>());

  useLayoutEffect(() => {
    const region = regionRef.current;
    if (!region) return;
    const places = new Map<Element, number>();
    for (const message of region.querySelectorAll<HTMLElement>('[data-state]')) {
      // From the foot of the region, which stays where it is.
      const place = message.offsetTop - region.offsetHeight;
      const moved = (placesRef.current.get(message) ?? place) - place;
      places.set(message, place);
      if (moved === 0 || prefersReducedMotion()) continue;
      message.animate([{ transform: `translateY(${moved}px)` }, { transform: 'translateY(0)' }], {
        duration: 280,
        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
        composite: 'add',
      });
    }
    placesRef.current = places;
  }, [shown]);

  return regionRef;
}

interface ToastMessageProps {
  item: Toast;
  open: boolean;
  onGone: () => void;
}

function ToastMessage({ item, open, onGone }: ToastMessageProps) {
  const dismiss = useToastStore((state) => state.dismiss);
  const { ref, state } = usePresence<HTMLDivElement>(open, onGone);
  const Icon = icons[item.tone];

  return (
    <div
      ref={ref}
      data-state={state}
      data-ground="mat"
      // On its way out it is no longer there for the keyboard.
      inert={!open}
      className={styles.toast}
    >
      <Icon aria-hidden="true" size={22} className={cx(styles.icon, styles[item.tone])} />
      <div className={styles.content}>
        <p className={styles.title}>{item.title}</p>
        {item.description && <p className={styles.description}>{item.description}</p>}
      </div>
      {item.action && (
        <LinkButton
          className={styles.action}
          onClick={() => {
            dismiss(item.id);
            item.action?.onSelect();
          }}
        >
          {item.action.label}
        </LinkButton>
      )}
      {item.persistent && (
        <IconButton
          label={t`Dismiss notification`}
          variant="ghost"
          icon={<X size={20} />}
          className={styles.dismiss}
          onClick={() => dismiss(item.id)}
        />
      )}
    </div>
  );
}
