import { createBrowserRouter, Navigate } from 'react-router';
import { Message, PageLoader } from '@/components/states';
import { AuthPage } from '@/features/auth/auth-page';
import { HomePage } from '@/features/workspaces/home-page';
import { WorkspaceLayout } from '@/features/workspaces/workspace-layout';
import { SessionGate, SignedInOnly, SignedOutOnly } from './route-guards';

export const router = createBrowserRouter([
  {
    element: <SessionGate />,
    hydrateFallbackElement: <PageLoader />,
    children: [
      {
        element: <SignedOutOnly />,
        children: [
          // Keys, or React would keep the typed values and errors when switching forms.
          { path: '/login', element: <AuthPage key="login" mode="login" /> },
          { path: '/register', element: <AuthPage key="register" mode="register" /> },
        ],
      },
      {
        element: <SignedInOnly />,
        children: [
          { path: '/', element: <HomePage /> },
          {
            path: '/w/:workspaceId',
            element: <WorkspaceLayout />,
            children: [
              { index: true, element: <Navigate to="tasks" replace /> },
              // Each page is a separate file, downloaded on the first visit. It matters most for
              // analytics: Recharts is the heaviest dependency and only that page needs it.
              {
                path: 'tasks',
                lazy: async () => ({
                  Component: (await import('@/features/tasks/tasks-page')).TasksPage,
                }),
              },
              {
                path: 'analytics',
                lazy: async () => ({
                  Component: (await import('@/features/analytics/analytics-page')).AnalyticsPage,
                }),
              },
              {
                path: 'settings',
                lazy: async () => ({
                  Component: (await import('@/features/settings/settings-page')).SettingsPage,
                }),
              },
            ],
          },
          { path: '*', element: <Message title="Page not found" /> },
        ],
      },
    ],
  },
]);
