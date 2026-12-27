import { t } from '@lingui/core/macro';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronRight,
  Crown,
  House,
  LogOut,
  type LucideIcon,
  Settings,
  ShoppingBag,
  SquarePen,
  Star,
  User,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { accountQuery, pictureOf, useAuthStore } from '@/features/identity';
import { achievementsQuery } from '@/features/progression';
import { coinsQuery } from '@/features/shop';
import { useFeature } from '@/services/features';
import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { usePopover } from '@/shared/lib/usePopover';
import { Avatar } from '@/shared/ui';

import styles from './AccountMenu.module.css';
import { InstallItem } from './InstallItem';

interface MenuLink {
  to: string;
  label: string;
  phoneLabel?: string;
  icon: LucideIcon;
  phoneOnly?: boolean;
}

const LINKS: MenuLink[] = [
  { to: '/', label: t`Overview`, icon: House, phoneOnly: true },
  { to: '/profile', label: t`Profile`, phoneLabel: t`Profile and achievements`, icon: Star },
  { to: '/community', label: t`Community`, icon: Users, phoneOnly: true },
  { to: '/shop', label: t`Shop`, icon: ShoppingBag, phoneOnly: true },
  { to: '/account', label: t`Account`, icon: User },
  { to: '/settings', label: t`Settings`, icon: Settings },
];
const PREMIUM_LINK = { to: '/premium', label: 'Premium', icon: Crown };
const ADMIN_LINK = { to: '/admin', label: t`Admin panel`, icon: SquarePen };

/**
 * Who is signed in, and the pages about them. On a large screen the menu hangs
 * from the name; on a phone it takes the place of the page.
 */
export function AccountMenu() {
  const navigate = useNavigate();
  const isPhone = usePhoneLayout();
  const name = useAuthStore((state) => state.user?.display_name) ?? '';
  const username = useAuthStore((state) => state.user?.username) ?? '';
  const picture = useAuthStore((state) => state.user && pictureOf(state.user)) ?? undefined;
  const logout = useAuthStore((state) => state.logout);
  const { open, setOpen, rootRef, handleBlur, toggleRef, id, presence } = usePopover();
  const { ref: menuRef, present, state } = presence;
  const [signingOut, setSigningOut] = useState(false);
  // Only asked for when someone looks. Until it is there, the line stays empty.
  const queryClient = useQueryClient();
  const achievements = useQuery({ ...achievementsQuery(), enabled: open });
  const coins = useQuery({ ...coinsQuery(), enabled: open });
  const account = useQuery({ ...accountQuery(), enabled: open });
  // On the way to the button, so that the menu does not grow under the pointer.
  const loadAccount = () => void queryClient.prefetchQuery(accountQuery());
  const hasPremium = useFeature('premium');
  const links: MenuLink[] = [
    ...LINKS,
    ...(hasPremium ? [PREMIUM_LINK] : []),
    ...(account.data?.is_admin ? [ADMIN_LINK] : []),
  ];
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
        aria-label={t`Account menu of ${name}`}
        aria-expanded={open}
        aria-controls={id}
        onPointerEnter={loadAccount}
        onFocus={loadAccount}
        onClick={() => setOpen(!open)}
      >
        <Avatar name={name} picture={picture} size={36} className={styles.picture} />
        <span className={styles.name} title={name}>
          {name}
        </span>
        <ChevronDown aria-hidden="true" size={18} className={styles.chevron} />
        <X aria-hidden="true" size={26} className={styles.cross} />
      </button>
      {present && (
        <div ref={menuRef} id={id} data-state={state} inert={!open} className={styles.menu}>
          <div className={styles.head}>
            <Avatar name={name} picture={picture} size={44} className={styles.headPicture} />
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
            {links.map(({ to, label, phoneLabel = label, icon: Icon, phoneOnly }) => (
              <li key={to} className={cx(phoneOnly && styles.phoneOnly)}>
                <Link to={to} className={styles.item} onClick={() => setOpen(false)}>
                  <Icon aria-hidden="true" size={20} className={styles.icon} />
                  {isPhone ? phoneLabel : label}
                  <ChevronRight aria-hidden="true" size={20} className={styles.forward} />
                </Link>
              </li>
            ))}
            <InstallItem />
          </ul>
          <button
            type="button"
            className={cx(styles.item, styles.signOut)}
            disabled={signingOut}
            aria-busy={signingOut || undefined}
            onClick={handleSignOut}
          >
            <LogOut aria-hidden="true" size={20} className={styles.icon} />
            {signingOut ? t`Signing out` : t`Sign out`}
          </button>
        </div>
      )}
    </div>
  );
}
