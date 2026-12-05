import { createBrowserRouter } from 'react-router-dom';
import ProtectedRoute from '../auth/ProtectedRoute';
import HomePage from '../pages/HomePage';
import SignInPage from '../pages/SignInPage';
import SignUpPage from '../pages/SignUpPage';
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import ResetPasswordPage from '../pages/ResetPasswordPage';
import VerifyEmailPage from '../pages/VerifyEmailPage';
import DashboardPage from '../pages/DashboardPage';
import PricingSettingsPage from '../pages/PricingSettingsPage';
import AccountSettingsPage from '../pages/AccountSettingsPage';
import BillingPage from '../pages/BillingPage';
import SubscribePage from '../pages/SubscribePage';
import LeadsPage from '../pages/LeadsPage';
import QuotesPage from '../pages/QuotesPage';
import EditorPage from '../pages/EditorPage';
import AssetsPage from '../pages/AssetsPage';
import AuthLayout from '../layouts/AuthLayout';
import DashboardLayout from '../layouts/DashboardLayout';
import SetupAccountPage from '../pages/SetupAccountPage';
import App from '../App';
import { TriadLogo } from '../components/TriadLogo';

const router = createBrowserRouter([
  {
    element: <App />,
    children: [
      {
        path: '/',
        element: <HomePage />,
      },
      {
        path: '/sign-in',
        element: <SignInPage />,
      },
      {
        path: '/sign-up',
        element: <SignUpPage />,
      },
      {
        path: '/forgot-password',
        element: <ForgotPasswordPage />,
      },
      {
        path: '/reset-password',
        element: <ResetPasswordPage />,
      },
      {
        path: '/verify-email',
        element: <VerifyEmailPage />,
      },
      {
        element: <ProtectedRoute />,
        children: [
          {
            element: <AuthLayout />,
            children: [
              {
                path: '/setup-account',
                element: <SetupAccountPage />,
              },
            ],
          },
          {
            element: <DashboardLayout />,
            children: [
              {
                path: '/dashboard',
                element: <DashboardPage />,
              },
              {
                path: '/editor',
                element: <EditorPage />,
              },
              {
                path: '/editor/:configId',
                element: <EditorPage />,
              },
              {
                path: '/assets',
                element: <AssetsPage />,
              },
              {
                path: '/pricing-settings',
                element: <PricingSettingsPage />,
              },
              {
                path: '/leads',
                element: <LeadsPage />,
              },
              {
                path: '/quotes',
                element: <QuotesPage />,
              },
              {
                path: '/account-settings',
                element: <AccountSettingsPage />,
              },
              {
                path: '/billing',
                element: <BillingPage />,
              },
              {
                path: '/subscribe',
                element: <SubscribePage />,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    path: '*',
    element: (
      <div className="min-h-dvh flex items-center justify-center bg-neutral-50 p-4 sm:p-6">
        <div className="text-center space-y-4">
          <div className="flex justify-center">
            <TriadLogo size="md" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900">404 — Page Not Found</h1>
          <a href="/" className="text-primary underline mt-4 inline-block">
            Return Home
          </a>
        </div>
      </div>
    ),
  },
]);

export default router;
