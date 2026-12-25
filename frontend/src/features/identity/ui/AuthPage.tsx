import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router';

import { cx } from '@/shared/lib/cx';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Logo } from '@/shared/ui';

import styles from './AuthPage.module.css';

interface AuthPageProps {
  title: string;
  /** Another step was on the screen before, with everything that had the focus. */
  isNextStep?: boolean;
  /** The sentence below the title. */
  lead?: ReactNode;
  /** Leaves the lead out on a phone, where the form needs the room. */
  shortOnPhone?: boolean;
  /** The cube on the mat. It says where the visitor stands. */
  cube: ReactNode;
  /** How the cube is drawn, because the design centres each drawing as a whole. */
  cubeLook?: 'scramble' | 'notation' | 'oneTurn';
  /** Stands at the foot of the mat, on large screens only. */
  foot?: ReactNode;
  children?: ReactNode;
}

/** Frame of the pages for account access: a cube on the mat, and a form on the sheet. */
export function AuthPage({
  title,
  isNextStep = false,
  lead,
  shortOnPhone,
  cube,
  cubeLook,
  foot,
  children,
}: AuthPageProps) {
  usePageTitle(title);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const shownTitle = useRef(isNextStep ? null : title);

  useLayoutEffect(() => {
    if (shownTitle.current === title) return;
    shownTitle.current = title;
    titleRef.current?.focus({ preventScroll: true });
  }, [title]);

  return (
    <div className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        <Link to="/" className={styles.home}>
          <Logo />
        </Link>
        <div
          className={cx(
            styles.cube,
            foot ? styles.aboveFoot : undefined,
            cubeLook && styles[cubeLook],
          )}
        >
          {cube}
        </div>
        {foot && <div className={styles.foot}>{foot}</div>}
      </div>
      <main data-ground="sheet" className={styles.sheet}>
        <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
          {title}
        </h1>
        {lead && <p className={cx(styles.lead, shortOnPhone && styles.largeOnly)}>{lead}</p>}
        {children}
      </main>
    </div>
  );
}

/** The one line that some pages have at the foot of the mat. */
export function AuthMotto({ children }: { children: ReactNode }) {
  return <p className={styles.motto}>{children}</p>;
}
