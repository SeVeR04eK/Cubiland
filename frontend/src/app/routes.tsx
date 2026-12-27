import { t } from '@lingui/core/macro';
import { type LoaderFunctionArgs, redirect, type RouteObject } from 'react-router';

import { AlgorithmPage, AlgorithmsPage, listOf, listPath } from '@/features/algorithms';
import {
  CheckEmailPage,
  ConfirmEmailPage,
  ForgotPasswordPage,
  GoogleConnectPage,
  GoogleRegisterPage,
  LoginPage,
  RegisterPage,
  RequireAdmin,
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
  LessonVideoPage,
} from '@/features/learning';
import { DrillPage, DrillResultPage, PracticePage } from '@/features/practice';
import { CheckoutPage, PremiumPage } from '@/features/premium';
import {
  ChallengesPage,
  ChatPage,
  CompetitionPage,
  CompetitionTimer,
  CommunityLayout,
  FriendsPage,
  InvitationPage,
  LeaderboardPage,
} from '@/features/community';
import {
  AccountPage,
  ChangeEmailPage,
  ChangePasswordPage,
  EditProfilePage,
  PersonPage,
  SettingsPage,
} from '@/features/profile';
import { AchievementsPage, ProfileLayout, StarsPage } from '@/features/progression';
import { StopRemindersPage } from '@/features/reminders';
import { CoinsPage, ShopLayout, ShopPage, TryOut, YoursPage } from '@/features/shop';
import { TimerPage } from '@/features/solving';
import { ArticlePage, NEWS_PATH, NewsPage } from '@/features/news';
import {
  BestAveragePage,
  PerformancePage,
  SolveHistoryPage,
  StatisticsLayout,
} from '@/features/statistics';
import { FirstStepPage, StartingPointPage } from '@/features/welcome';

import { AppLayout } from './layout/AppLayout';
import { BareLayout } from './layout/BareLayout';
import type { PageFrame } from './layout/pageFrame';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PageLoading } from './pages/PageLoading';
import { PrivacyPage } from './pages/PrivacyPage';
import { RouteErrorPage } from './pages/RouteErrorPage';
import { RulesPage } from './pages/RulesPage';
import { RequireFeature } from './RequireFeature';

/** The solve history was part of the timer, and people may have kept its address. */
function toStatistics({ params, request }: LoaderFunctionArgs) {
  const session = new URL(request.url).searchParams.get('session');
  const isOne = session !== null && session !== 'all';
  return redirect(
    `/statistics/history${params.solveId ? `/${params.solveId}` : ''}` +
      (isOne ? `?${new URLSearchParams({ session })}` : ''),
  );
}

/** Loaded only by those who open it, because hardly anyone may. */
const adminPage = (name: keyof typeof import('@/features/admin')) => async () => ({
  Component: (await import('@/features/admin'))[name],
});

const BACK_TO_NEWS: PageFrame = {
  back: { label: t`News`, to: () => '/admin/news' },
  tabBar: false,
};

const BACK_TO_COURSE: PageFrame = {
  back: { label: t`Course`, to: ({ courseId }) => `/admin/courses/${courseId}` },
  tabBar: false,
};

export const routes: RouteObject[] = [
  {
    path: '/',
    errorElement: (
      <BareLayout>
        <RouteErrorPage />
      </BareLayout>
    ),
    // Rendered while the first matched route is still lazy-loading.
    hydrateFallbackElement: <PageLoading />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            // Inside the layout, so that the navigation stays when a page breaks.
            errorElement: <RouteErrorPage />,
            children: [
              // The home page, which also shows visitors where to begin.
              { index: true, element: <HomePage /> },
              // Signed-in pages.
              {
                element: <RequireAuth />,
                children: [
                  { path: 'account', element: <AccountPage /> },
                  { path: 'account/edit', element: <EditProfilePage /> },
                  { path: 'account/email', element: <ChangeEmailPage /> },
                  { path: 'account/password', element: <ChangePasswordPage /> },
                  { path: 'settings', element: <SettingsPage /> },
                  {
                    path: 'profile',
                    element: <ProfileLayout />,
                    children: [
                      { index: true, element: <AchievementsPage /> },
                      { path: 'stars', element: <StarsPage /> },
                      { path: 'coins', element: <CoinsPage /> },
                    ],
                  },
                  {
                    path: 'shop',
                    element: <ShopLayout />,
                    children: [
                      { index: true, element: <ShopPage /> },
                      { path: 'yours', element: <YoursPage /> },
                    ],
                  },
                  {
                    path: 'statistics',
                    element: <StatisticsLayout />,
                    children: [
                      { index: true, element: <PerformancePage /> },
                      {
                        path: 'history',
                        element: <SolveHistoryPage />,
                        children: [
                          {
                            // The list stays when a solve opens beside it.
                            path: ':solveId',
                            element: null,
                            handle: {
                              back: {
                                label: t`History`,
                                to: (_, search) => `/statistics/history${search}`,
                              },
                              account: false,
                            } satisfies PageFrame,
                          },
                        ],
                      },
                    ],
                  },
                  {
                    path: 'admin',
                    element: <RequireAdmin fallback={<NotFoundPage />} />,
                    children: [
                      {
                        lazy: adminPage('AdminLayout'),
                        children: [
                          { index: true, lazy: adminPage('CoursesPage') },
                          { path: 'news', lazy: adminPage('ArticlesPage') },
                          { path: 'visits', lazy: adminPage('VisitsPage') },
                          { path: 'reports', lazy: adminPage('ReportsPage') },
                        ],
                      },
                      {
                        path: 'news/new',
                        lazy: adminPage('NewArticlePage'),
                        handle: BACK_TO_NEWS,
                      },
                      {
                        path: 'news/:articleId',
                        lazy: adminPage('ArticleEditorPage'),
                        handle: BACK_TO_NEWS,
                      },
                      {
                        path: 'courses/:courseId',
                        lazy: adminPage('CourseEditorPage'),
                        handle: {
                          back: { label: t`Courses`, to: () => '/admin' },
                        } satisfies PageFrame,
                      },
                      {
                        path: 'courses/:courseId/sections/:sectionId/new',
                        lazy: adminPage('NewLessonPage'),
                        handle: BACK_TO_COURSE,
                      },
                      {
                        path: 'courses/:courseId/lessons/:lessonId',
                        lazy: adminPage('LessonEditorPage'),
                        handle: BACK_TO_COURSE,
                      },
                    ],
                  },
                  {
                    path: 'statistics/:average',
                    element: <BestAveragePage />,
                    handle: {
                      back: { label: t`Performance`, to: (_, search) => `/statistics${search}` },
                      tabBar: false,
                    } satisfies PageFrame,
                  },
                ],
              },
              // Courses are open to everyone; reading a lesson needs an account.
              {
                path: 'courses',
                children: [
                  { index: true, element: <CourseCatalogPage /> },
                  {
                    path: ':courseId',
                    element: <CoursePage />,
                    handle: { back: { label: t`Learn`, to: () => '/courses' } } satisfies PageFrame,
                  },
                  {
                    element: <RequireAuth />,
                    children: [
                      {
                        path: ':courseId/lessons/:lessonId',
                        element: <LessonPage />,
                        handle: {
                          back: { label: t`Course`, to: ({ courseId }) => `/courses/${courseId}` },
                          tabBar: false,
                          account: false,
                        } satisfies PageFrame,
                      },
                      {
                        path: ':courseId/lessons/:lessonId/video',
                        element: <LessonVideoPage />,
                        handle: {
                          back: {
                            label: t`Lesson`,
                            to: ({ courseId, lessonId }) =>
                              `/courses/${courseId}/lessons/${lessonId}`,
                          },
                          tabBar: false,
                          account: false,
                        } satisfies PageFrame,
                      },
                      {
                        path: ':courseId/lessons/:lessonId/complete',
                        element: <LessonCompletionPage />,
                      },
                    ],
                  },
                ],
              },
              // Everyone can look up an algorithm.
              {
                path: 'algorithms',
                element: <AlgorithmsPage />,
                children: [
                  { index: true, element: null },
                  // The search goes on when the other list opens.
                  { path: 'oll', element: null },
                  { path: 'f2l', element: null },
                ],
              },
              {
                path: 'algorithms/:caseId',
                element: <AlgorithmPage />,
                handle: {
                  back: {
                    label: ({ caseId }) => listOf(caseId),
                    to: ({ caseId }, search) => listPath(caseId, search),
                  },
                  account: false,
                } satisfies PageFrame,
              },
              // The timer is open to everyone; saving solves needs an account.
              {
                path: 'timer',
                element: (
                  <>
                    <TryOut />
                    <TimerPage />
                  </>
                ),
              },
              // Practice is open to everyone, too; keeping the results needs an account.
              { path: 'practice/:drill?', element: <PracticePage /> },
              { path: 'practice/:drill/result', element: <DrillResultPage /> },
              // Where the solve history was before.
              { path: 'timer/history/:solveId?', loader: toStatistics },
              {
                path: 'community',
                element: <CommunityLayout />,
                children: [
                  { index: true, element: <LeaderboardPage /> },
                  { path: 'competition', element: <CompetitionPage /> },
                  { path: 'challenges', element: <ChallengesPage /> },
                  { path: 'news', element: <NewsPage /> },
                  {
                    element: <RequireAuth />,
                    children: [
                      { path: 'friends', element: <FriendsPage /> },
                      { path: 'chat', element: <ChatPage /> },
                    ],
                  },
                ],
              },
              {
                element: <RequireAuth />,
                children: [
                  {
                    path: 'community/competition/solve',
                    element: <CompetitionTimer />,
                    handle: {
                      back: { label: t`Results`, to: () => '/community/competition' },
                      tabBar: false,
                      account: false,
                    } satisfies PageFrame,
                  },
                ],
              },
              {
                path: 'community/news/:slug',
                element: <ArticlePage />,
                handle: { back: { label: t`News`, to: () => NEWS_PATH } } satisfies PageFrame,
              },
              {
                path: 'premium',
                element: <RequireFeature name="premium" />,
                children: [
                  { index: true, element: <PremiumPage /> },
                  {
                    element: <RequireAuth />,
                    children: [{ path: 'checkout', element: <CheckoutPage /> }],
                  },
                ],
              },
              { path: 'people/:username', element: <PersonPage /> },
              { path: 'friends', element: <InvitationPage /> },
              { path: 'privacy', element: <PrivacyPage /> },
              { path: 'rules', element: <RulesPage /> },
              { path: 'stop-reminders', element: <StopRemindersPage /> },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
      // What a new user is asked before they see the navigation.
      {
        path: 'welcome',
        element: <RequireAuth />,
        children: [
          { index: true, element: <StartingPointPage /> },
          { path: ':answer', element: <FirstStepPage /> },
        ],
      },
      // A drill has the screen to itself, without the navigation.
      { path: 'practice/:drill/run', element: <DrillPage /> },
      // Sign-in and registration, for signed-out visitors only.
      {
        element: <RequireGuest />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'login/google', element: <GoogleConnectPage /> },
          { path: 'register', element: <RegisterPage /> },
          { path: 'register/google', element: <GoogleRegisterPage /> },
          { path: 'check-email', element: <CheckEmailPage /> },
          { path: 'forgot-password', element: <ForgotPasswordPage /> },
          { path: 'resend-verification', element: <ResendVerificationPage /> },
        ],
      },
      // Emailed links must work whoever is signed in in this browser.
      { path: 'verify-email', element: <VerifyEmailPage /> },
      { path: 'confirm-email', element: <ConfirmEmailPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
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
    ],
  },
];
