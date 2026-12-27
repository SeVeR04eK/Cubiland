import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource-variable/rubik';
import '@/shared/styles/global.css';

import { App } from '@/app/App';
import { startServiceWorker } from '@/app/serviceWorker';
import { startErrorReports } from '@/services/errorReports';
import { followInstallOffer } from '@/shared/lib/installApp';
import { followLook } from '@/shared/lib/look';
import { followTheme } from '@/shared/lib/theme';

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
