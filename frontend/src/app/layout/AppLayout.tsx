import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { ArrowLeft, BookOpen, ChartLine, Grid3x3, Repeat2, Timer, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';

import { type LoginLocationState, useAuthStore } from '@/features/identity';
import { endUndo } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { ButtonLink, Logo, TopBarEndContext } from '@/shared/ui';

import { AccountMenu } from './AccountMenu';
import styles from './AppLayout.module.css';
import { usePageFrame } from './pageFrame';

const LEARN = { to: '/courses', label: t`Learn`, icon: BookOpen };
const ALGORITHMS = { to: '/algorithms', label: t`Algorithms`, icon: Grid3x3 };
const PRACTICE = { to: '/practice', label: t`Practice`, icon: Repeat2 };
const TIMER = { to: '/timer', label: t`Timer`, icon: Timer };
const STATISTICS = { to: '/statistics', label: t`Statistics`, icon: ChartLine };
const COMMUNITY = { to: '/community', label: t`Community`, icon: Users };

/**
 * The destinations that exist; the design's others join as their screens do. In
 * the tab bar the timer has the middle, where a thumb finds it. A sixth one does
 * not fit there, so a phone has the community in the account menu.
 */
const DESTINATIONS = [LEARN, ALGORITHMS, PRACTICE, TIMER, STATISTICS, COMMUNITY];
const TAB_BAR = [LEARN, ALGORITHMS, TIMER, PRACTICE, STATISTICS];

/**
 * Frame of every page of the app, for users and for visitors. On a large screen
 * the navigation stands at the top. On a phone it is a tab bar at the foot, and
 * the top bar has the logo or a way back.
 */
export function AppLayout() {
  const { pathname, search } = useLocation();
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const { back, tabBar, account } = usePageFrame();
  const destinations = usePhoneLayout() ? TAB_BAR : DESTINATIONS;
  const [topBarEnd, setTopBarEnd] = useState<HTMLElement | null>(null);
  // The start page shows visitors where to begin, so it has no tab bar.
  const hasTabBar = tabBar && (signedIn || pathname !== '/');

  // Whoever goes to another part of the app no longer thinks of the solve.
  const part = pathname.split('/')[1];
  useEffect(() => endUndo, [part]);

  return (
    <div className={cx(styles.layout, hasTabBar && styles.hasTabBar)}>
      <a href="#page" className={styles.skip}>
        <Trans>Skip to the page</Trans>
      </a>
      <header data-ground="mat" className={styles.bar}>
        <Link to="/" className={cx(styles.home, back && styles.largeOnly)}>
          <Logo />
        </Link>
        {back && (
          <Link to={back.to} className={styles.back}>
            <ArrowLeft aria-hidden="true" size={20} />
            {back.label}
          </Link>
        )}
        <nav aria-label={t`Main`} className={cx(styles.navigation, !hasTabBar && styles.largeOnly)}>
          {destinations.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={styles.destination}>
              <Icon aria-hidden="true" size={24} className={styles.icon} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div ref={setTopBarEnd} className={styles.end} />
        <div className={cx(styles.account, !account && styles.largeOnly)}>
          {signedIn && (
            <NavLink to="/shop" className={cx(styles.shop, styles.largeOnly)}>
              <Trans>Shop</Trans>
            </NavLink>
          )}
          {signedIn ? <AccountMenu /> : <VisitorActions from={pathname + search} />}
        </div>
      </header>
      <TopBarEndContext value={topBarEnd}>
        <div id="page" tabIndex={-1} className={styles.page}>
          <Outlet />
        </div>
      </TopBarEndContext>
      {/* The next lesson opens at its top, and Back returns to the same place. */}
      <ScrollRestoration />
    </div>
  );
}

/** Come back to the page the visitor was on. */
function VisitorActions({ from }: { from: string }) {
  const state: LoginLocationState = { from };
  return (
    <>
      <Link to="/login" state={state} className={styles.signIn}>
        <Trans>Sign in</Trans>
      </Link>
      <ButtonLink
        to="/register"
        state={state}
        kind="secondary"
        size="small"
        className={cx(styles.register, styles.largeOnly)}
      >
        <Trans>Create account</Trans>
      </ButtonLink>
    </>
  );
}
