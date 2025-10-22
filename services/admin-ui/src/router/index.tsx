import { createBrowserRouter } from "react-router-dom";
import ProtectedRoute from "../auth/ProtectedRoute";
import HomePage from "../pages/HomePage";
import SignInPage from "../pages/SignInPage";
import SignUpPage from "../pages/SignUpPage";
import DashboardPage from "../pages/DashboardPage";
import PricingSettingsPage from "../pages/PricingSettingsPage";
import AccountSettingsPage from "../pages/AccountSettingsPage";
import BillingPage from "../pages/BillingPage";
import SubscribePage from "../pages/SubscribePage";
import LeadsPage from "../pages/LeadsPage";
import QuotesPage from "../pages/QuotesPage";
import EditorPage from "../pages/EditorPage";
import AuthLayout from "../layouts/AuthLayout";
import SetupAccountPage from "../pages/SetupAccountPage";

import App from "../App";

const router = createBrowserRouter([
  {
    element: <AuthLayout><App /></AuthLayout>,
    children: [
      {
        path: "/",
        element: <HomePage />,
      },
      {
        path: "/sign-in",
        element: <SignInPage />,
      },
      {
        path: "/sign-up",
        element: <SignUpPage />,
      },
      {
        element: <ProtectedRoute><AuthLayout /></ProtectedRoute>,
        children: [
          {
            path: "/setup-account",
            element: <SetupAccountPage />,
          },
        ],
      },
      {
        path: "/dashboard",
        element: <DashboardPage />,
      },
      {
        path: "/pricing-settings",
        element: <PricingSettingsPage />,
      },
      {
        path: "/account-settings",
        element: <AccountSettingsPage />,
      },
      {
        path: "/billing",
        element: <BillingPage />,
      },
      {
        path: "/subscribe",
        element: <SubscribePage />,
      },
      {
        path: "/leads",
        element: <LeadsPage />,
      },
      {
        path: "/quotes",
        element: <QuotesPage />,
      },
      {
        path: "/editor",
        element: <EditorPage />,
      },
    ],
  },
  {
    path: "*",
    element: <div>Not Found</div>,
  }
]);

export default router;

