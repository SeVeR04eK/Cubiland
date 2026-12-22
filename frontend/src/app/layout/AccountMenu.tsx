import { Ellipsis } from 'lucide-react';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { useAuthStore } from '@/features/identity';

import styles from './AccountMenu.module.css';

interface AccountMenuProps {
  /** Called when a destination is chosen. */
  onNavigate: () => void;
}

/** The sidebar's account card: who is signed in, and a menu for the account. */
export function AccountMenu({ onNavigate }: AccountMenuProps) {
  const navigate = useNavigate();
  const displayName = useAuthStore((state) => state.user?.display_name) ?? '';
  const logout = useAuthStore((state) => state.logout);
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (!cardRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return;
    setOpen(false);
    toggleRef.current?.focus();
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
    <div ref={cardRef} className={styles.card} onKeyDown={handleKeyDown}>
      <span aria-hidden="true" className={styles.avatar}>
        {[...displayName][0]?.toUpperCase()}
      </span>
      <span className={styles.name} title={displayName}>
        {displayName}
      </span>
      <button
        ref={toggleRef}
        type="button"
        className={styles.toggle}
        aria-label="Account menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <Ellipsis aria-hidden="true" size={18} />
      </button>
      <div id={menuId} hidden={!open} className={styles.menu}>
        <Link
          to="/account"
          className={styles.menuItem}
          onClick={() => {
            setOpen(false);
            onNavigate();
          }}
        >
          Account details
        </Link>
        <button
          type="button"
          className={styles.menuItem}
          disabled={signingOut}
          aria-busy={signingOut || undefined}
          onClick={handleSignOut}
        >
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </div>
  );
}
