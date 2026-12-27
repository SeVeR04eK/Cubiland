import { t } from '@lingui/core/macro';

import { useAuthStore } from '@/features/identity';
import { usePageTitle } from '@/shared/lib/usePageTitle';

import { MemberTimer } from './MemberTimer';
import { VisitorTimer } from './VisitorTimer';

/** The timer. Open to everyone; saving solves needs an account. */
export function TimerPage() {
  usePageTitle(t`Timer`);
  const userId = useAuthStore((state) => state.user?.id);

  return userId ? <MemberTimer key={userId} userId={userId} /> : <VisitorTimer />;
}
