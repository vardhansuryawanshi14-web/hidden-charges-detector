import { createBrowserRouter, Outlet, RouterProvider, ScrollRestoration } from 'react-router'
import { Toaster } from '@/components/ui/sonner'
import { RedirectIfSignedIn, RequireAdmin, RequireUser } from '@/components/RouteGuards'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/context/AuthContext'
import { PublicLayout } from '@/layouts/PublicLayout'
import { ErrorPage } from '@/pages/public/ErrorPage'

/** Download a page's code only when it is opened. */
const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({
  Component: (await load()).default,
})

const Root = () => (
  <AuthProvider>
    <TooltipProvider>
      <Outlet />
      <ScrollRestoration />
      <Toaster position="top-center" />
    </TooltipProvider>
  </AuthProvider>
)

const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <ErrorPage />,
    hydrateFallbackElement: <></>,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, lazy: page(() => import('@/pages/public/Landing')) },
          { path: 'demo', lazy: page(() => import('@/pages/public/Demo')) },
          {
            path: 'research',
            lazy: page(() => import('@/pages/public/Research')),
          },
          { path: 'about', lazy: page(() => import('@/pages/public/About')) },
          { path: '*', element: <ErrorPage notFound /> },
        ],
      },
      {
        // Password reset: one page, three steps (Stitch shows it without the site navbar).
        lazy: page(() => import('@/pages/public/ForgotPassword')),
        children: [
          { path: 'forgot-password', element: <></> },
          { path: 'verify-otp', element: <></> },
          { path: 'reset-password', element: <></> },
        ],
      },
      // Google sign-in and email-confirmation links come back here.
      {
        path: 'auth/callback',
        lazy: page(() => import('@/pages/public/AuthCallback')),
      },
      {
        element: <RedirectIfSignedIn />,
        children: [
          {
            // One page for both addresses, so switching tabs does not reload it.
            lazy: page(() => import('@/pages/public/Login')),
            children: [
              { path: 'login', element: <></> },
              { path: 'register', element: <></> },
            ],
          },
        ],
      },
      {
        element: <RequireUser />,
        children: [
          {
            lazy: async () => ({
              Component: (await import('@/layouts/UserLayout')).UserLayout,
            }),
            children: [
              {
                path: 'dashboard',
                lazy: page(() => import('@/pages/user/Dashboard')),
              },
              {
                path: 'upload',
                lazy: page(() => import('@/pages/user/Upload')),
              },
              {
                path: 'analyses/:id',
                lazy: page(() => import('@/pages/user/Results')),
              },
              {
                path: 'analyses/:id/ask',
                lazy: page(() => import('@/pages/user/AskDocument')),
              },
              {
                path: 'compare',
                lazy: page(() => import('@/pages/user/Compare')),
              },
              {
                path: 'calculator',
                lazy: page(() => import('@/pages/user/Calculator')),
              },
              {
                path: 'history',
                lazy: page(() => import('@/pages/user/History')),
              },
              {
                path: 'profile',
                lazy: page(() => import('@/pages/user/Profile')),
              },
            ],
          },
        ],
      },
      {
        path: 'admin',
        element: <RequireAdmin />,
        children: [
          {
            lazy: async () => ({
              Component: (await import('@/layouts/AdminLayout')).AdminLayout,
            }),
            children: [
              {
                index: true,
                lazy: page(() => import('@/pages/admin/AdminDashboard')),
              },
              {
                path: 'users',
                lazy: page(() => import('@/pages/admin/Users')),
              },
              {
                path: 'analyses',
                lazy: page(() => import('@/pages/admin/AllAnalyses')),
              },
              {
                path: 'review',
                lazy: page(() => import('@/pages/admin/ReviewCorrect')),
              },
              {
                path: 'demo-documents',
                lazy: page(() => import('@/pages/admin/DemoLibrary')),
              },
              {
                path: 'research',
                lazy: page(() => import('@/pages/admin/ResearchManager')),
              },
              {
                path: 'settings',
                lazy: page(() => import('@/pages/admin/Settings')),
              },
              {
                path: 'audit-log',
                lazy: page(() => import('@/pages/admin/AuditLog')),
              },
            ],
          },
        ],
      },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
