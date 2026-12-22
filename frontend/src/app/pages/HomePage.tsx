import { useAuthStore } from '@/features/identity';

import styles from './HomePage.module.css';

export function HomePage() {
  const displayName = useAuthStore((state) => state.user?.display_name);

  return (
    <main className={styles.page}>
      <h1>Overview</h1>
      <p className={styles.lead}>
        {displayName ? `Welcome, ${displayName}. ` : ''}Learn, practice and track your speedcubing.
      </p>
    </main>
  );
}
