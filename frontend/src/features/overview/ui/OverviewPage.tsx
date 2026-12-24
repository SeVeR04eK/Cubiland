import { useAuthStore } from '@/features/identity';

import { MemberOverview } from './MemberOverview';
import { VisitorOverview } from './VisitorOverview';

/** The home page: where the user left off, or for a visitor where to begin. */
export function OverviewPage() {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  return signedIn ? <MemberOverview /> : <VisitorOverview />;
}
