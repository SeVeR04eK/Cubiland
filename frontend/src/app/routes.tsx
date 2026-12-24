import type { RouteObject } from 'react-router';

import {
  AuthLayout,
  CheckEmailPage,
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  RequireAuth,
  RequireGuest,
  ResendVerificationPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from '@/features/identity';
import {
  CourseCatalogPage,
  CoursePage,
  LessonCompletionPage,
  LessonPage,
} from '@/features/learning';
import { OverviewPage } from '@/features/overview';
import { AccountPage, EditProfilePage, SettingsPage } from '@/features/profile';
import { SolveHistoryPage, TimerPage } from '@/features/solving';
import { PerformancePage } from '@/features/statistics';

import { AppLayout } from './layout/AppLayout';
import { PublicLayout } from './layout/PublicLayout';
import { NotFoundPage } from './pages/NotFoundPage';
import { PageLoading } from './pages/PageLoading';
import { RouteErrorPage } from './pages/RouteErrorPage';

export const routes: RouteObject[] = [
  {
    path: '/',
    errorElement: <RouteErrorPage />,
    // Rendered while the first matched route is still lazy-loading.
    hydrateFallbackElement: <PageLoading />,
    children: [
      // The home page, which also shows visitors where to begin.
      { element: <PublicLayout />, children: [{ index: true, element: <OverviewPage /> }] },
      // Signed-in pages.
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppLayout />,
            children: [
              { path: 'account', element: <AccountPage /> },
              { path: 'account/edit', element: <EditProfilePage /> },
              { path: 'settings', element: <SettingsPage /> },
              { path: 'statistics/:average?', element: <PerformancePage /> },
            ],
          },
        ],
      },
      // Courses are open to everyone; reading a lesson needs an account.
      {
        path: 'courses',
        element: <PublicLayout />,
        children: [
          { index: true, element: <CourseCatalogPage /> },
          { path: ':courseId', element: <CoursePage /> },
          {
            element: <RequireAuth />,
            children: [
              { path: ':courseId/lessons/:lessonId', element: <LessonPage /> },
              {
                path: ':courseId/lessons/:lessonId/complete',
                element: <LessonCompletionPage />,
              },
            ],
          },
        ],
      },
      // The timer is open to everyone; saving solves needs an account.
      {
        path: 'timer',
        element: <PublicLayout />,
        children: [
          { index: true, element: <TimerPage /> },
          {
            element: <RequireAuth />,
            // One route, so that the list stays when the details open over it.
            children: [{ path: 'history/:solveId?', element: <SolveHistoryPage /> }],
          },
        ],
      },
      // Sign-in and registration, for signed-out visitors only.
      {
        element: <RequireGuest />,
        children: [
          {
            element: <AuthLayout />,
            children: [
              { path: 'login', element: <LoginPage /> },
              { path: 'register', element: <RegisterPage /> },
              { path: 'check-email', element: <CheckEmailPage /> },
              { path: 'forgot-password', element: <ForgotPasswordPage /> },
              { path: 'resend-verification', element: <ResendVerificationPage /> },
            ],
          },
        ],
      },
      // Emailed links must work whoever is signed in in this browser.
      {
        element: <AuthLayout />,
        children: [
          { path: 'verify-email', element: <VerifyEmailPage /> },
          { path: 'reset-password', element: <ResetPasswordPage /> },
        ],
      },
      // Component gallery for development. import.meta.env.DEV is false in
      // production builds, so the route and its lazy chunk are left out.
      ...(import.meta.env.DEV
        ? [
            {
              path: 'design-system',
              lazy: async () => {
                const { DesignSystemPage } = await import('./pages/DesignSystemPage');
                return { Component: DesignSystemPage };
              },
            },
          ]
        : []),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
