import { ChevronDown, ChevronRight, House, LogOut, Settings, User, X } from 'lucide-react';
import { type FocusEvent, useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { cx } from '@/shared/lib/cx';
import { usePresence } from '@/shared/lib/usePresence';
import { Avatar } from '@/shared/ui';

import styles from './AccountMenu.module.css';

const LINKS = [
  { to: '/', label: 'Overview', icon: House, phoneOnly: true },
  { to: '/account', label: 'Account', icon: User },
  { to: '/settings', label: 'Timer settings', icon: Settings },
];

/**
 * Who is signed in, and the pages about them. On a large screen the menu hangs
 * from the name; on a phone it takes the place of the page.
 */
export function AccountMenu() {
  const navigate = useNavigate();
  const name = useAuthStore((state) => state.user?.display_name) ?? '';
  const username = useAuthStore((state) => state.user?.username) ?? '';
  const logout = useAuthStore((state) => state.logout);
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { ref: menuRef, present, state } = usePresence<HTMLDivElement>(open);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    // On the document, because Safari does not focus a button that is clicked.
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  // The keyboard has left the menu, so the menu must not cover the page.
  function handleBlur(event: FocusEvent) {
    if (event.relatedTarget && !rootRef.current?.contains(event.relatedTarget)) setOpen(false);
  }

  async function handleSignOut() {
    setSigningOut(true);
    // logout() never throws: the local session ends even if the request fails.
    await logout();
    // Another session began here while the server was answering.
    if (useAuthStore.getState().status === 'authenticated') return;
    await navigate('/login', { replace: true });
  }

  return (
    <div ref={rootRef} className={styles.root} onBlur={handleBlur}>
      <button
        ref={toggleRef}
        type="button"
        className={styles.toggle}
        aria-label="Account menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <Avatar name={name} size={36} className={styles.picture} />
        <span className={styles.name} title={name}>
          {name}
        </span>
        <ChevronDown aria-hidden="true" size={18} className={styles.chevron} />
        <X aria-hidden="true" size={26} className={styles.cross} />
      </button>
      {present && (
        <div ref={menuRef} id={menuId} data-state={state} inert={!open} className={styles.menu}>
          <div className={styles.head}>
            <Avatar name={name} size={44} className={styles.headPicture} />
            <div className={styles.headText}>
              <p className={styles.headName} title={name}>
                {name}
              </p>
              <p className={styles.headDetail}>{username}</p>
            </div>
          </div>
          <ul className={styles.items}>
            {LINKS.map(({ to, label, icon: Icon, phoneOnly }) => (
              <li key={to} className={cx(phoneOnly && styles.phoneOnly)}>
                <Link to={to} className={styles.item} onClick={() => setOpen(false)}>
                  <Icon aria-hidden="true" size={20} className={styles.icon} />
                  {label}
                  <ChevronRight aria-hidden="true" size={20} className={styles.forward} />
                </Link>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className={cx(styles.item, styles.signOut)}
            disabled={signingOut}
            aria-busy={signingOut || undefined}
            onClick={handleSignOut}
          >
            <LogOut aria-hidden="true" size={20} className={styles.icon} />
            {signingOut ? 'Signing out' : 'Sign out'}
          </button>
        </div>
      )}
    </div>
  );
}
