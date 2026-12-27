import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { startErrorReports } from '@/services/errorReports';
import { followInstallOffer } from '@/shared/lib/installApp';
import { followLook } from '@/shared/lib/look';
import { followTheme } from '@/shared/lib/theme';

import { App } from './App';
import { startServiceWorker } from './serviceWorker';

/** Shows the app. */
export function start(): void {
  const rootElement = document.getElementById('root');
  if (!rootElement) {
    throw new Error('Root element #root not found in index.html');
  }

  startErrorReports();
  startServiceWorker();
  followInstallOffer();
  followLook();
  followTheme();
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
