import { NavLink, Outlet } from 'react-router';

import { cx } from '@/shared/lib/cx';

import styles from './AuthLayout.module.css';

/** Frame of the sign-in and registration screens: brand header, tabs and a centred card. */
export function AuthLayout() {
  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <span className={styles.brand}>Cubiland</span>
      </header>
      <main className={styles.main}>
        <div className={styles.panel}>
          <nav aria-label="Account access" className={styles.tabs}>
            <NavLink
              to="/login"
              className={({ isActive }) => cx(styles.tab, isActive && styles.tabActive)}
            >
              Sign in
            </NavLink>
            <NavLink
              to="/register"
              className={({ isActive }) => cx(styles.tab, isActive && styles.tabActive)}
            >
              Create account
            </NavLink>
          </nav>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
