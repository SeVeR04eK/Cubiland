import type { ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';
import { Avatar } from '@/shared/ui';

import styles from './ProfileMat.module.css';

interface ProfileMatProps {
  name: string;
  /** Where the user's own picture is, if they have one. */
  picture?: string;
  username: string;
  /** Whether it shows what the user is typing, instead of being the title of the page. */
  isPreview?: boolean;
  children: ReactNode;
}

/** The picture and the names of the user, as others see them. */
export function ProfileMat({
  name,
  picture,
  username,
  isPreview = false,
  children,
}: ProfileMatProps) {
  const Name = isPreview ? 'p' : 'h1';
  return (
    <div data-ground="mat" className={cx(styles.mat, isPreview && styles.preview)}>
      <div className={styles.head}>
        <Avatar name={name} picture={picture} size={184} className={styles.picture} />
        <div className={styles.names}>
          <Name className={styles.name}>{name}</Name>
          <p className={styles.username}>@{username}</p>
        </div>
      </div>
      {children}
    </div>
  );
}
