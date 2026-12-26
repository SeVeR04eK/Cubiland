import { useQuery } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronRight,
  House,
  LogOut,
  Settings,
  ShoppingBag,
  Star,
  User,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { achievementsQuery } from '@/features/progression';
import { coinsQuery } from '@/features/shop';
import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { usePopover } from '@/shared/lib/usePopover';
import { Avatar } from '@/shared/ui';

import styles from './AccountMenu.module.css';

const LINKS = [
  { to: '/', label: 'Overview', icon: House, phoneOnly: true },
  { to: '/profile', label: 'Profile', phoneLabel: 'Profile and achievements', icon: Star },
  { to: '/shop', label: 'Shop', icon: ShoppingBag, phoneOnly: true },
  { to: '/account', label: 'Account', icon: User },
  { to: '/settings', label: 'Timer settings', icon: Settings },
];

/**
 * Who is signed in, and the pages about them. On a large screen the menu hangs
 * from the name; on a phone it takes the place of the page.
 */
export function AccountMenu() {
  const navigate = useNavigate();
  const isPhone = usePhoneLayout();
  const name = useAuthStore((state) => state.user?.display_name) ?? '';
  const username = useAuthStore((state) => state.user?.username) ?? '';
  const logout = useAuthStore((state) => state.logout);
  const { open, setOpen, rootRef, handleBlur, toggleRef, id, presence } = usePopover();
  const { ref: menuRef, present, state } = presence;
  const [signingOut, setSigningOut] = useState(false);
  // Only asked for when someone looks. Until it is there, the line stays empty.
  const achievements = useQuery({ ...achievementsQuery(), enabled: open });
  const coins = useQuery({ ...coinsQuery(), enabled: open });
  const stars = achievements.data && countOf(achievements.data.stars, 'star');
  // Both at once, so that the line does not grow while it is read.
  const earned =
    stars && !coins.isPending
      ? [stars, coins.data && countOf(coins.data.coins, 'coin')].filter(Boolean).join(', ')
      : undefined;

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
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <Avatar name={name} size={36} className={styles.picture} />
        <span className={styles.name} title={name}>
          {name}
        </span>
        <ChevronDown aria-hidden="true" size={18} className={styles.chevron} />
        <X aria-hidden="true" size={26} className={styles.cross} />
      </button>
      {present && (
        <div ref={menuRef} id={id} data-state={state} inert={!open} className={styles.menu}>
          <div className={styles.head}>
            <Avatar name={name} size={44} className={styles.headPicture} />
            <div className={styles.headText}>
              <p className={styles.headName} title={name}>
                {name}
              </p>
              <p className={styles.headDetail}>
                {earned ?? (achievements.isError ? username : '\u00a0')}
              </p>
            </div>
          </div>
          <ul className={styles.items}>
            {LINKS.map(({ to, label, phoneLabel = label, icon: Icon, phoneOnly }) => (
              <li key={to} className={cx(phoneOnly && styles.phoneOnly)}>
                <Link to={to} className={styles.item} onClick={() => setOpen(false)}>
                  <Icon aria-hidden="true" size={20} className={styles.icon} />
                  {isPhone ? phoneLabel : label}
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
