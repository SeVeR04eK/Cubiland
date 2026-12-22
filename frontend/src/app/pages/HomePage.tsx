import { useAuthStore } from '@/features/identity';
import { WorkspacePage } from '@/shared/ui';

export function HomePage() {
  const displayName = useAuthStore((state) => state.user?.display_name);

  return (
    <WorkspacePage
      title="Overview"
      subtitle={`${displayName ? `Welcome, ${displayName}. ` : ''}Learn, practice and track your speedcubing.`}
    />
  );
}
