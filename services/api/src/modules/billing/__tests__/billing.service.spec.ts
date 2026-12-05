import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PlanType, OrganizationStatus } from '@prisma/client';
import { BillingService } from '../billing.service';
import {
  getPlanLimits,
  isTrialExpired,
  planHasFeature,
} from '../plan-limits.util';

describe('BillingService', () => {
  const mockPrisma: any = {
    organization: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    stripeWebhookEvent: {
      create: jest.fn(),
    },
    config: { count: jest.fn().mockResolvedValue(2) },
    asset: {
      count: jest.fn().mockResolvedValue(1),
      aggregate: jest.fn().mockResolvedValue({ _sum: { sizeBytes: 5 * 1024 * 1024 } }),
    },
    domain: { count: jest.fn().mockResolvedValue(1) },
    lead: { count: jest.fn().mockResolvedValue(4) },
    quote: { count: jest.fn().mockResolvedValue(4) },
    $transaction: jest.fn(async (fn: any) => fn(mockPrisma)),
  };

  const mockConfigService: any = {
    get: jest.fn(() => undefined),
  };

  let service: BillingService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new BillingService(mockPrisma, mockConfigService);
  });

  it('returns billing overview in local mode with usage counts and assetsMb', async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: 'org-1',
      name: 'Acme',
      plan: PlanType.TRIAL,
      status: OrganizationStatus.IN_TRIAL,
    });

    const overview = await service.getBillingOverview('org-1');
    expect(overview.mode).toBe('local');
    expect(overview.usage).toEqual({
      configs: 2,
      assets: 1,
      assetsMb: 5,
      domains: 1,
      leads: 4,
      quotes: 4,
    });
    expect(overview.plans).toHaveLength(4);
  });

  it('activates selected plan immediately in local dev mode', async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: 'org-1',
      name: 'Acme',
      plan: PlanType.TRIAL,
      status: OrganizationStatus.IN_TRIAL,
    });
    mockPrisma.organization.update.mockResolvedValue({
      id: 'org-1',
      plan: PlanType.PRO,
      status: OrganizationStatus.ACTIVE,
    });

    const result = await service.createCheckout('org-1', PlanType.PRO);
    expect(result.mode).toBe('local');
    expect(result.plan).toBe(PlanType.PRO);
    expect(result.status).toBe(OrganizationStatus.ACTIVE);
  });

  it('rejects local billing fallback in production', async () => {
    const prodConfig: any = {
      get: jest.fn((key: string) => (key === 'NODE_ENV' ? 'production' : undefined)),
    };
    const prodService = new BillingService(mockPrisma, prodConfig);
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: 'org-1',
      name: 'Acme',
      plan: PlanType.TRIAL,
      status: OrganizationStatus.IN_TRIAL,
    });

    await expect(prodService.createCheckout('org-1', PlanType.ENTERPRISE)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('rejects webhook calls when Stripe or signature is missing', async () => {
    await expect(
      service.handleStripeWebhook(Buffer.from('{}'), undefined),
    ).rejects.toThrow(BadRequestException);

    const stripeConfig: any = {
      get: jest.fn((key: string) => {
        if (key === 'STRIPE_SECRET_KEY') return 'sk_test_dummy';
        if (key === 'STRIPE_WEBHOOK_SECRET') return 'whsec_dummy';
        return undefined;
      }),
    };
    const stripeService = new BillingService(mockPrisma, stripeConfig);

    await expect(
      stripeService.handleStripeWebhook(Buffer.from('{"type":"checkout.session.completed"}'), undefined),
    ).rejects.toThrow(BadRequestException);
  });

  it('handles invoice.payment_failed, customer.subscription.updated, and deduplicates events', async () => {
    const stripeConfig: any = {
      get: jest.fn((key: string) => {
        if (key === 'STRIPE_SECRET_KEY') return 'sk_test_dummy';
        if (key === 'STRIPE_WEBHOOK_SECRET') return 'whsec_dummy';
        return undefined;
      }),
    };
    const stripeService = new BillingService(mockPrisma, stripeConfig);
    const constructEventMock = jest.fn();
    (stripeService as any).stripe = {
      webhooks: { constructEvent: constructEventMock },
    };

    mockPrisma.stripeWebhookEvent.create.mockResolvedValueOnce({ id: 'evt_1' });
    constructEventMock.mockReturnValueOnce({
      id: 'evt_1',
      type: 'invoice.payment_failed',
      data: { object: { subscription: 'sub_123', customer: 'cus_123' } },
    });
    const res1 = await stripeService.handleStripeWebhook(Buffer.from('{}'), 'sig');
    expect(res1).toEqual({ received: true });
    expect(mockPrisma.organization.updateMany).toHaveBeenCalledWith({
      where: { stripeSubscriptionId: 'sub_123' },
      data: { status: OrganizationStatus.PAST_DUE },
    });

    mockPrisma.stripeWebhookEvent.create.mockResolvedValueOnce({ id: 'evt_2' });
    constructEventMock.mockReturnValueOnce({
      id: 'evt_2',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_123',
          status: 'active',
          metadata: { plan: PlanType.ENTERPRISE },
        },
      },
    });
    await stripeService.handleStripeWebhook(Buffer.from('{}'), 'sig');
    expect(mockPrisma.organization.updateMany).toHaveBeenCalledWith({
      where: { stripeSubscriptionId: 'sub_123' },
      data: { status: OrganizationStatus.ACTIVE, plan: PlanType.ENTERPRISE },
    });

    // Duplicate event returns early without touching organization rows again
    mockPrisma.organization.updateMany.mockClear();
    mockPrisma.stripeWebhookEvent.create.mockRejectedValueOnce({ code: 'P2002' });
    constructEventMock.mockReturnValueOnce({
      id: 'evt_1',
      type: 'invoice.payment_failed',
      data: { object: { subscription: 'sub_123' } },
    });
    const resDup = await stripeService.handleStripeWebhook(Buffer.from('{}'), 'sig');
    expect(resDup).toEqual({ received: true, duplicate: true });
    expect(mockPrisma.organization.updateMany).not.toHaveBeenCalled();
  });

  it('rejects duplicate Stripe subscription creation when org already has an active subscription', async () => {
    const stripeConfig: any = {
      get: jest.fn((key: string) => {
        if (key === 'STRIPE_SECRET_KEY') return 'sk_test_dummy';
        return undefined;
      }),
    };
    const stripeService = new BillingService(mockPrisma, stripeConfig);
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: 'org-1',
      name: 'Acme',
      plan: PlanType.STARTER,
      status: OrganizationStatus.ACTIVE,
      stripeCustomerId: 'cus_123',
      stripeSubscriptionId: 'sub_123',
    });

    await expect(stripeService.createCheckout('org-1', PlanType.PRO)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('creates a Stripe Billing Portal session when Stripe and customer exist', async () => {
    const stripeConfig: any = {
      get: jest.fn((key: string) => {
        if (key === 'STRIPE_SECRET_KEY') return 'sk_test_dummy';
        if (key === 'ADMIN_UI_HOST') return 'https://admin.example.com/';
        return undefined;
      }),
    };
    const stripeService = new BillingService(mockPrisma, stripeConfig);
    const portalCreateMock = jest.fn().mockResolvedValue({
      url: 'https://billing.stripe.com/session/bps_123',
    });
    (stripeService as any).stripe = {
      billingPortal: { sessions: { create: portalCreateMock } },
    };

    mockPrisma.organization.findUnique.mockResolvedValueOnce({
      id: 'org-1',
      stripeCustomerId: 'cus_123',
    });

    const portal = await stripeService.createPortalSession('org-1');
    expect(portal).toEqual({ url: 'https://billing.stripe.com/session/bps_123' });
    expect(portalCreateMock).toHaveBeenCalledWith({
      customer: 'cus_123',
      return_url: 'https://admin.example.com/billing',
    });

    mockPrisma.organization.findUnique.mockResolvedValueOnce({
      id: 'org-1',
      stripeCustomerId: null,
    });
    await expect(stripeService.createPortalSession('org-1')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('runs webhook handlers inside $transaction, recovers PAST_DUE on invoice.paid, clears subscription on delete, and propagates DB errors', async () => {
    const stripeConfig: any = {
      get: jest.fn((key: string) => {
        if (key === 'STRIPE_SECRET_KEY') return 'sk_test_dummy';
        if (key === 'STRIPE_WEBHOOK_SECRET') return 'whsec_dummy';
        return undefined;
      }),
    };
    const stripeService = new BillingService(mockPrisma, stripeConfig);
    const constructEventMock = jest.fn();
    (stripeService as any).stripe = {
      webhooks: { constructEvent: constructEventMock },
    };

    mockPrisma.stripeWebhookEvent.create.mockResolvedValueOnce({ id: 'evt_paid' });
    constructEventMock.mockReturnValueOnce({
      id: 'evt_paid',
      type: 'invoice.paid',
      data: { object: { subscription: 'sub_123', customer: 'cus_123' } },
    });
    await stripeService.handleStripeWebhook(Buffer.from('{}'), 'sig');
    expect(mockPrisma.$transaction).toHaveBeenCalled();
    expect(mockPrisma.organization.updateMany).toHaveBeenCalledWith({
      where: {
        stripeSubscriptionId: 'sub_123',
        status: OrganizationStatus.PAST_DUE,
      },
      data: { status: OrganizationStatus.ACTIVE },
    });

    mockPrisma.stripeWebhookEvent.create.mockResolvedValueOnce({ id: 'evt_del' });
    constructEventMock.mockReturnValueOnce({
      id: 'evt_del',
      type: 'customer.subscription.deleted',
      data: { object: { id: 'sub_123' } },
    });
    await stripeService.handleStripeWebhook(Buffer.from('{}'), 'sig');
    expect(mockPrisma.organization.updateMany).toHaveBeenCalledWith({
      where: { stripeSubscriptionId: 'sub_123' },
      data: {
        status: OrganizationStatus.SUSPENDED,
        stripeSubscriptionId: null,
      },
    });

    mockPrisma.stripeWebhookEvent.create.mockResolvedValueOnce({ id: 'evt_fail' });
    mockPrisma.organization.updateMany.mockRejectedValueOnce(new Error('DB down'));
    constructEventMock.mockReturnValueOnce({
      id: 'evt_fail',
      type: 'customer.subscription.deleted',
      data: { object: { id: 'sub_123' } },
    });
    await expect(
      stripeService.handleStripeWebhook(Buffer.from('{}'), 'sig'),
    ).rejects.toThrow('DB down');
  });

  it('exposes seat limits, feature gates, and trial expiration helpers', () => {
    expect(getPlanLimits(PlanType.TRIAL).seats).toBe(2);
    expect(getPlanLimits(PlanType.PRO).seats).toBe(15);
    expect(planHasFeature(PlanType.TRIAL, 'pdf_export')).toBe(false);
    expect(planHasFeature(PlanType.BASIC, 'pdf_export')).toBe(true);
    expect(planHasFeature(PlanType.BASIC, 'ar_usdz')).toBe(false);
    expect(planHasFeature(PlanType.PRO, 'ar_usdz')).toBe(true);
    expect(planHasFeature(PlanType.PRO, 'webhooks')).toBe(true);
    expect(planHasFeature(PlanType.ENTERPRISE, 'sso')).toBe(true);

    expect(
      isTrialExpired({
        plan: PlanType.TRIAL,
        status: OrganizationStatus.IN_TRIAL,
        trialEndsAt: new Date(Date.now() - 1000),
      }),
    ).toBe(true);
    expect(
      isTrialExpired({
        plan: PlanType.PRO,
        status: OrganizationStatus.ACTIVE,
        trialEndsAt: new Date(Date.now() - 1000),
      }),
    ).toBe(false);
  });
});
