import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource-variable/rubik';
import '@/shared/styles/global.css';

import { App } from '@/app/App';
import { startErrorReports } from '@/services/errorReports';
import { followLook } from '@/shared/lib/look';
import { followTheme } from '@/shared/lib/theme';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found in index.html');
}

startErrorReports();
followLook();
followTheme();
createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
