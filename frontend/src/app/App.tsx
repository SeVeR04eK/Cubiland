import { QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { Toaster } from '@/shared/ui';

import { countPageViews } from './pageViews';
import { createQueryClient } from './queryClient';
import { routes } from './routes';
import { PageAnnouncer } from './PageAnnouncer';
import { SessionGate } from './SessionGate';

const router = createBrowserRouter(routes);
countPageViews(router);
const queryClient = createQueryClient();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionGate
        queryClient={queryClient}
        openTimer={() => void router.navigate('/timer', { replace: true })}
      >
        <RouterProvider router={router} />
      </SessionGate>
      <PageAnnouncer />
      <Toaster />
    </QueryClientProvider>
  );
}
