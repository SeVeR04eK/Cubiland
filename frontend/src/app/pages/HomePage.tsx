import { useAuthStore } from '@/features/identity';
import { OverviewPage } from '@/features/overview';
import { StartPage } from '@/features/start';

/** Where a user left off, or for a visitor what Cubiland is. */
export function HomePage() {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  return signedIn ? <OverviewPage /> : <StartPage />;
}
