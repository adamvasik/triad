import { OrganizationStatus, PlanType } from '@prisma/client';

export type PlanFeature = 'pdf_export' | 'ar_usdz' | 'webhooks' | 'sso';

export const MAX_TRIAL_ORGS_PER_USER = 3;
export const TRIAL_DURATION_DAYS = 14;

export interface PlanCatalogItem {
  id: PlanType;
  name: string;
  priceMonthlyCents: number;
  currency: string;
  limits: {
    configs: number;
    domains: number;
    assetsMb: number;
    seats: number;
  };
  features: string[];
}

export const PLAN_CATALOG: PlanCatalogItem[] = [
  {
    id: PlanType.TRIAL,
    name: 'Trial',
    priceMonthlyCents: 0,
    currency: 'EUR',
    limits: { configs: 2, domains: 0, assetsMb: 100, seats: 2 },
    features: [
      'Up to 2 configurators',
      '3D studio & live preview',
      'Quote generation',
    ],
  },
  {
    id: PlanType.BASIC,
    name: 'Starter',
    priceMonthlyCents: 4900,
    currency: 'EUR',
    limits: { configs: 5, domains: 1, assetsMb: 500, seats: 5 },
    features: ['5 configurators', '1 custom domain + TLS', 'PDF quote exports'],
  },
  {
    id: PlanType.PRO,
    name: 'Pro',
    priceMonthlyCents: 14900,
    currency: 'EUR',
    limits: { configs: 25, domains: 5, assetsMb: 5000, seats: 15 },
    features: [
      '25 configurators',
      '5 custom domains',
      'AR (USDZ + WebXR)',
      'Lead webhooks',
    ],
  },
  {
    id: PlanType.ENTERPRISE,
    name: 'Enterprise',
    priceMonthlyCents: 49900,
    currency: 'EUR',
    limits: { configs: 999, domains: 50, assetsMb: 50000, seats: 100 },
    features: [
      'Unlimited configurators',
      'Dedicated asset pipeline',
      'Custom SLA & SSO',
    ],
  },
];

const PLAN_FEATURES: Record<PlanType, ReadonlySet<PlanFeature>> = {
  [PlanType.TRIAL]: new Set<PlanFeature>(),
  [PlanType.BASIC]: new Set<PlanFeature>(['pdf_export']),
  [PlanType.PRO]: new Set<PlanFeature>(['pdf_export', 'ar_usdz', 'webhooks']),
  [PlanType.ENTERPRISE]: new Set<PlanFeature>([
    'pdf_export',
    'ar_usdz',
    'webhooks',
    'sso',
  ]),
};

export function getPlanLimits(plan?: PlanType | null) {
  const match = PLAN_CATALOG.find((p) => p.id === plan) || PLAN_CATALOG[0];
  return match.limits;
}

export function planHasFeature(
  plan: PlanType | null | undefined,
  feature: PlanFeature,
): boolean {
  const resolved = plan ?? PlanType.TRIAL;
  return PLAN_FEATURES[resolved]?.has(feature) ?? false;
}

export function isTrialExpired(org: {
  plan?: PlanType | null;
  status?: OrganizationStatus | null;
  trialEndsAt?: Date | string | null;
}): boolean {
  if (org.plan !== PlanType.TRIAL && org.status !== OrganizationStatus.IN_TRIAL) {
    return false;
  }
  if (!org.trialEndsAt) {
    return false;
  }
  const expiry =
    org.trialEndsAt instanceof Date ? org.trialEndsAt : new Date(org.trialEndsAt);
  return Number.isFinite(expiry.getTime()) && expiry.getTime() <= Date.now();
}
