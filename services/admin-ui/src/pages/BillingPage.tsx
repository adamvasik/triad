import React, { useEffect, useState } from 'react';
import { Check, CreditCard } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import {
  getBillingOverview,
  createCheckout,
  createBillingPortalSession,
} from '../api/apiClient';

function isAllowedCheckoutRedirect(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    return !import.meta.env.PROD && parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const BillingPage: React.FC = () => {
  const { activeOrg, refreshUser } = useAuth();
  const [overview, setOverview] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [processingPlan, setProcessingPlan] = useState<string | null>(null);
  const [openingPortal, setOpeningPortal] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const canManageBilling =
    activeOrg?.role === 'OWNER' ||
    activeOrg?.role === 'ADMIN' ||
    activeOrg?.role === 'BILLING';

  const load = async () => {
    if (!activeOrg) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await getBillingOverview(activeOrg.id);
      setOverview(data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load billing details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [activeOrg?.id]);

  const hasActiveStripeSub = Boolean(
    overview?.mode === 'stripe' &&
      overview?.organization?.stripeSubscriptionId &&
      overview?.organization?.status !== 'SUSPENDED',
  );

  const handleOpenPortal = async () => {
    if (!activeOrg || !canManageBilling) return;
    setOpeningPortal(true);
    setMessage('');
    setError('');
    try {
      const { data } = await createBillingPortalSession(activeOrg.id);
      if (!data?.url || !isAllowedCheckoutRedirect(data.url)) {
        throw new Error('Received unsafe billing portal URL.');
      }
      window.location.href = data.url;
    } catch (err: any) {
      setError(
        err.response?.data?.message || err.message || 'Failed to open billing portal.',
      );
    } finally {
      setOpeningPortal(false);
    }
  };

  const handleSelectPlan = async (planId: string) => {
    if (!activeOrg || !canManageBilling) return;
    if (hasActiveStripeSub) {
      await handleOpenPortal();
      return;
    }
    setProcessingPlan(planId);
    setMessage('');
    setError('');
    try {
      const { data } = await createCheckout(activeOrg.id, planId);
      if (data.checkoutUrl) {
        if (!isAllowedCheckoutRedirect(data.checkoutUrl)) {
          throw new Error('Received unsafe checkout redirect URL.');
        }
        window.location.href = data.checkoutUrl;
        return;
      }
      await refreshUser();
      await load();
      setMessage(`Workspace switched to ${planId} plan.`);
    } catch (err: any) {
      setError(
        err.response?.data?.message || err.message || 'Failed to start checkout.',
      );
    } finally {
      setProcessingPlan(null);
    }
  };

  if (loading) {
    return <div className="p-4 sm:p-6 lg:p-8 text-sm text-neutral-500">Loading billing details...</div>;
  }

  if (!overview) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-error-dark">
          {error || 'No workspace selected or billing data unavailable.'}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-heading font-bold text-neutral-900">
            Subscription & Usage
          </h1>
          <p className="text-sm text-neutral-500">
            Current plan: <strong>{overview.organization.plan}</strong> ({overview.organization.status})
          </p>
        </div>
        {canManageBilling &&
          overview.mode === 'stripe' &&
          overview.organization.stripeCustomerId && (
            <button
              type="button"
              disabled={openingPortal}
              onClick={handleOpenPortal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-sm font-semibold text-neutral-800"
            >
              <CreditCard className="w-4 h-4" />
              {openingPortal ? 'Opening Portal...' : 'Manage Subscription'}
            </button>
          )}
      </div>

      {!canManageBilling && (
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900">
          Your role ({activeOrg?.role}) has read-only access to billing. Ask an Owner, Admin, or Billing manager to change plans.
        </div>
      )}

      {message && (
        <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-800">
          {message}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-error-dark">
          {error}
        </div>
      )}

      {/* Usage Counters */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        {Object.entries(overview.usage || {}).map(([key, val]) => (
          <div key={key} className="bg-white p-4 rounded-xl border border-neutral-200 min-w-0">
            <div className="text-xs uppercase text-neutral-500 truncate">{key}</div>
            <div className="text-2xl font-bold mt-1">{String(val)}</div>
          </div>
        ))}
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        {(overview.plans || []).map((plan: any) => {
          const isCurrent = overview.organization.plan === plan.id;
          return (
            <div
              key={plan.id}
              className={`bg-white p-5 sm:p-6 rounded-xl border flex flex-col justify-between ${
                isCurrent ? 'border-primary ring-2 ring-primary/20' : 'border-neutral-200'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-heading font-bold text-lg">{plan.name}</h3>
                  {isCurrent && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                      Current
                    </span>
                  )}
                </div>
                <div className="mt-3 text-3xl font-bold text-neutral-900">
                  €{(plan.priceMonthlyCents / 100).toFixed(0)}
                  <span className="text-sm font-normal text-neutral-500">/mo</span>
                </div>
                <ul className="mt-5 space-y-2 text-xs text-neutral-600">
                  {(plan.features || []).map((feat: string) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-success shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={
                  !canManageBilling ||
                  isCurrent ||
                  processingPlan === plan.id ||
                  openingPortal
                }
                onClick={() => handleSelectPlan(plan.id)}
                className={`mt-6 w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-sm font-semibold ${
                  isCurrent || !canManageBilling
                    ? 'bg-neutral-100 text-neutral-400 cursor-default'
                    : 'bg-primary hover:bg-primary-dark text-white'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                {isCurrent
                  ? 'Active Plan'
                  : hasActiveStripeSub
                  ? openingPortal
                    ? 'Opening Portal...'
                    : 'Manage in Billing Portal'
                  : processingPlan === plan.id
                  ? 'Processing...'
                  : `Switch to ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default BillingPage;
