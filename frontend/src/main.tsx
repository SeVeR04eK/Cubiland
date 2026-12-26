import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource-variable/rubik';
import '@/shared/styles/global.css';

import { App } from '@/app/App';
import { followLook } from '@/shared/lib/look';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found in index.html');
}

followLook();
createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
