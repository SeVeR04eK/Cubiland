import { Menu, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Outlet } from 'react-router';

import { cx } from '@/shared/lib/cx';
import { useFocusMode } from '@/shared/lib/focusMode';
import { AppHeader, IconButton } from '@/shared/ui';

import styles from './AppLayout.module.css';
import { FocusModeLabel } from './FocusModeLabel';
import { Sidebar } from './Sidebar';

/**
 * Frame of the signed-in app: the workspace header above the sidebar and the
 * page. Below desktop width the sidebar is collapsed, and the header's button
 * shows it in place of the page. A page in focus mode has no navigation.
 */
export function AppLayout() {
  const [navigationOpen, setNavigationOpen] = useState(false);
  const sidebarId = useId();
  const focused = useFocusMode((state) => state.active);

  return (
    <div className={cx(styles.layout, navigationOpen && styles.navigationOpen)}>
      <AppHeader variant="workspace">
        {focused ? (
          <FocusModeLabel />
        ) : (
          <div className={styles.toggle}>
            <IconButton
              variant="outline"
              label={navigationOpen ? 'Close navigation' : 'Open navigation'}
              icon={navigationOpen ? <X size={20} /> : <Menu size={20} />}
              aria-expanded={navigationOpen}
              aria-controls={sidebarId}
              onClick={() => setNavigationOpen((open) => !open)}
            />
          </div>
        )}
      </AppHeader>
      <div className={styles.body}>
        {!focused && (
          <Sidebar
            id={sidebarId}
            className={styles.sidebar}
            onNavigate={() => setNavigationOpen(false)}
          />
        )}
        <div className={styles.content}>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
