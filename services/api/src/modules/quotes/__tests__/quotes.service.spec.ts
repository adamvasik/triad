import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigStatus, OrganizationStatus, PlanType } from '@prisma/client';
import { QuotesService } from '../quotes.service';
import { buildPergolaTemplateConfig } from '../../configs/configs.service';

describe('QuotesService', () => {
  const pergolaJson = buildPergolaTemplateConfig('Pergola');

  const mockPrisma: any = {
    config: {
      findFirst: jest.fn(),
    },
    lead: {
      create: jest.fn(),
    },
    quote: {
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(async (fn: any) => fn(mockPrisma)),
  };

  const mockStorage: any = {
    getObjectBuffer: jest.fn(),
  };

  const mockJobQueue: any = {
    enqueuePdfGeneration: jest.fn().mockResolvedValue(undefined),
    enqueueThumbnailGeneration: jest.fn().mockResolvedValue(undefined),
  };

  let service: QuotesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new QuotesService(mockPrisma, mockStorage, mockJobQueue);
  });

  it('rejects quote creation for DRAFT (unpublished) configurator', async () => {
    mockPrisma.config.findFirst.mockResolvedValue({
      id: 'cfg-1',
      name: 'Pergola',
      status: ConfigStatus.DRAFT,
      organizationId: 'org-1',
      jsonConfig: pergolaJson,
      organization: { id: 'org-1', name: 'Test Org', webhookUrl: null },
    });

    await expect(
      service.createPublicQuote({
        configId: 'cfg-1',
        fields: { width: 4 },
        customerInfo: { name: 'Jane', email: 'jane@example.com' },
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects out-of-range fields during authoritative pricing', async () => {
    mockPrisma.config.findFirst.mockResolvedValue({
      id: 'cfg-1',
      name: 'Pergola',
      status: ConfigStatus.PUBLISHED,
      organizationId: 'org-1',
      jsonConfig: pergolaJson,
      organization: { id: 'org-1', name: 'Test Org', webhookUrl: null },
    });

    await expect(
      service.createPublicQuote({
        configId: 'cfg-1',
        fields: { width: 99 },
        customerInfo: { name: 'Jane', email: 'jane@example.com' },
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('computes authoritative price server-side and stores immutable snapshots', async () => {
    mockPrisma.config.findFirst.mockResolvedValue({
      id: 'cfg-1',
      name: 'Pergola',
      status: ConfigStatus.PUBLISHED,
      organizationId: 'org-1',
      jsonConfig: pergolaJson,
      organization: { id: 'org-1', name: 'Test Org', webhookUrl: null },
    });
    mockPrisma.lead.create.mockImplementation(async ({ data }: any) => ({
      id: 'lead-1',
      ...data,
    }));
    mockPrisma.quote.create.mockImplementation(async ({ data }: any) => ({
      id: 'quote-1',
      ...data,
    }));
    mockPrisma.quote.update.mockResolvedValue({});

    const result = await service.createPublicQuote({
      configId: 'cfg-1',
      fields: {
        width: 4,
        depth: 3,
        height: 2.6,
        roofType: 'insulated_glass',
        showRoof: true,
        frameColor: '#334155',
      },
      customerInfo: { name: 'Jane', email: 'jane@example.com' },
    });

    // base (450000) + width 4*45000 (180000) + depth 3*35000 (105000) + insulated_glass (180000) = 915000
    expect(result.totalPriceCents).toBe(915000);
    expect(result.currency).toBe('EUR');
    expect(mockPrisma.lead.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: 'org-1',
          configSnapshot: pergolaJson,
        }),
      }),
    );
    expect(mockJobQueue.enqueuePdfGeneration).toHaveBeenCalledTimes(1);
    expect(result.pdfUrl).toMatch(/^\/api\/public\/quotes\/quote-1\/pdf\?token=/);
  });

  it('requires valid signed token for public quote PDF downloads', async () => {
    const signedUrl = service.signQuotePdfUrl('quote-1', 'org-1');
    const token = decodeURIComponent(signedUrl.split('token=')[1]);

    mockPrisma.quote.findUnique.mockResolvedValue({
      id: 'quote-1',
      organizationId: 'org-1',
      totalPriceCents: 10000,
      currency: 'EUR',
      lineItems: [{ label: 'Base', amount_cents: 10000 }],
      createdAt: new Date(),
      lead: { customerInfo: { name: 'Jane' }, fieldsSnapshot: {} },
      organization: { name: 'Test Org' },
    });

    await expect(service.getPublicQuotePdfBuffer('quote-1')).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(
      service.getPublicQuotePdfBuffer('quote-1', '12345.deadbeef'),
    ).rejects.toThrow(ForbiddenException);

    const pdf = await service.getPublicQuotePdfBuffer('quote-1', token);
    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.subarray(0, 4).toString('ascii')).toBe('%PDF');
  });

  it('rejects quote creation for suspended organizations', async () => {
    mockPrisma.config.findFirst.mockResolvedValue({
      id: 'cfg-1',
      name: 'Pergola',
      status: ConfigStatus.PUBLISHED,
      organizationId: 'org-1',
      jsonConfig: pergolaJson,
      organization: {
        id: 'org-1',
        name: 'Test Org',
        status: OrganizationStatus.SUSPENDED,
      },
    });

    await expect(
      service.createPublicQuote({
        configId: 'cfg-1',
        fields: { width: 4 },
        customerInfo: { name: 'Jane', email: 'jane@example.com' },
      }),
    ).rejects.toThrow();
  });

  it('rejects public quote PDF downloads for suspended and archived organizations', async () => {
    const signedUrl = service.signQuotePdfUrl('quote-1', 'org-1');
    const token = decodeURIComponent(signedUrl.split('token=')[1]);

    mockPrisma.quote.findUnique.mockResolvedValueOnce({
      id: 'quote-1',
      organizationId: 'org-1',
      organization: { name: 'Test Org', status: OrganizationStatus.SUSPENDED },
    });
    await expect(service.getPublicQuotePdfBuffer('quote-1', token)).rejects.toThrow(
      NotFoundException,
    );

    mockPrisma.quote.findUnique.mockResolvedValueOnce({
      id: 'quote-1',
      organizationId: 'org-1',
      organization: { name: 'Test Org', status: OrganizationStatus.ARCHIVED },
    });
    await expect(service.getPublicQuotePdfBuffer('quote-1', token)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('uses /v1/public/ path in confirmation email when PUBLIC_API_URL is set while keeping /api/public/ for browser response', async () => {
    const mockConfigService: any = {
      get: jest.fn((key: string) => {
        if (key === 'PUBLIC_API_URL') return 'https://api.triad.example.com/';
        return undefined;
      }),
    };
    const mockMailService: any = {
      sendQuoteConfirmation: jest.fn().mockResolvedValue(true),
    };
    const mailAwareService = new QuotesService(
      mockPrisma,
      mockStorage,
      mockJobQueue,
      mockConfigService,
      mockMailService,
    );

    mockPrisma.config.findFirst.mockResolvedValueOnce({
      id: 'cfg-1',
      name: 'Pergola',
      status: ConfigStatus.PUBLISHED,
      organizationId: 'org-1',
      jsonConfig: pergolaJson,
      organization: { id: 'org-1', name: 'Test Org', webhookUrl: null },
    });
    mockPrisma.lead.create.mockResolvedValueOnce({ id: 'lead-1' });
    mockPrisma.quote.create.mockResolvedValueOnce({
      id: 'quote-1',
      totalPriceCents: 915000,
      currency: 'EUR',
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.quote.update.mockResolvedValueOnce({});

    const result = await mailAwareService.createPublicQuote({
      configId: 'cfg-1',
      fields: {
        width: 4,
        depth: 3,
        height: 2.6,
        roofType: 'insulated_glass',
        showRoof: true,
        frameColor: '#334155',
      },
      customerInfo: { name: 'Jane', email: 'jane@example.com' },
    });

    expect(result.pdfUrl).toMatch(/^\/api\/public\/quotes\/quote-1\/pdf\?token=/);
    expect(mockMailService.sendQuoteConfirmation).toHaveBeenCalledWith(
      'jane@example.com',
      expect.objectContaining({
        pdfUrl: expect.stringMatching(
          /^https:\/\/api\.triad\.example\.com\/v1\/public\/quotes\/quote-1\/pdf\?token=/,
        ),
      }),
    );
  });

  it('notifies org OWNER/ADMIN members and dispatches HMAC-signed webhooks with retries', async () => {
    const mockConfigService: any = {
      get: jest.fn((key: string) => {
        if (key === 'ADMIN_UI_HOST') return 'https://studio.triad.example.com';
        return undefined;
      }),
    };
    const mockMailService: any = {
      sendQuoteConfirmation: jest.fn().mockResolvedValue(true),
      sendMerchantQuoteNotification: jest.fn().mockResolvedValue(true),
    };
    const prismaWithMembers: any = {
      ...mockPrisma,
      organizationMembership: {
        findMany: jest.fn().mockResolvedValue([
          { user: { email: 'owner@acme.com' } },
          { user: { email: 'admin@acme.com' } },
        ]),
      },
    };

    const svc = new QuotesService(
      prismaWithMembers,
      mockStorage,
      mockJobQueue,
      mockConfigService,
      mockMailService,
    );

    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: false, status: 500 } as any)
      .mockResolvedValueOnce({ ok: true, status: 200 } as any);

    await svc.dispatchWebhook(
      'https://93.184.216.34/webhook',
      { event: 'quote.created', quoteId: 'q-1' },
      { secret: 'whsec_test_secret', maxAttempts: 3, baseDelayMs: 1 },
    );

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const [, init] = fetchSpy.mock.calls[0];
    expect((init?.headers as Record<string, string>)['X-Triad-Timestamp']).toMatch(/^\d+$/);
    expect((init?.headers as Record<string, string>)['X-Triad-Signature']).toMatch(
      /^t=\d+,v1=[0-9a-f]{64}$/,
    );
    fetchSpy.mockRestore();

    mockPrisma.config.findFirst.mockResolvedValueOnce({
      id: 'cfg-1',
      name: 'Pergola',
      status: ConfigStatus.PUBLISHED,
      organizationId: 'org-1',
      jsonConfig: pergolaJson,
      organization: { id: 'org-1', name: 'Acme', webhookUrl: null },
    });
    mockPrisma.lead.create.mockResolvedValueOnce({ id: 'lead-1' });
    mockPrisma.quote.create.mockResolvedValueOnce({
      id: 'quote-1',
      totalPriceCents: 915000,
      currency: 'EUR',
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.quote.update.mockResolvedValueOnce({});

    await svc.createPublicQuote({
      configId: 'cfg-1',
      fields: {
        width: 4,
        depth: 3,
        height: 2.6,
        roofType: 'insulated_glass',
        showRoof: true,
        frameColor: '#334155',
      },
      customerInfo: { name: 'Jane', email: 'jane@example.com' },
    });

    await new Promise((r) => setTimeout(r, 10));
    expect(mockMailService.sendMerchantQuoteNotification).toHaveBeenCalledTimes(2);
    expect(mockMailService.sendMerchantQuoteNotification).toHaveBeenCalledWith(
      'owner@acme.com',
      expect.objectContaining({
        quoteId: 'quote-1',
        adminQuoteUrl: 'https://studio.triad.example.com/quotes',
      }),
    );
  });

  it('gates PDF quote generation and downloads behind Starter+ plans', async () => {
    mockPrisma.config.findFirst.mockResolvedValueOnce({
      id: 'cfg-1',
      name: 'Pergola',
      status: ConfigStatus.PUBLISHED,
      organizationId: 'org-1',
      jsonConfig: pergolaJson,
      organization: { id: 'org-1', name: 'Trial Org', plan: PlanType.TRIAL, webhookUrl: null },
    });
    mockPrisma.lead.create.mockResolvedValueOnce({ id: 'lead-1' });
    mockPrisma.quote.create.mockResolvedValueOnce({
      id: 'quote-trial',
      totalPriceCents: 915000,
      currency: 'EUR',
      expiresAt: new Date(Date.now() + 86_400_000),
    });

    const trialResult = await service.createPublicQuote({
      configId: 'cfg-1',
      fields: {
        width: 4,
        depth: 3,
        height: 2.6,
        roofType: 'insulated_glass',
        showRoof: true,
        frameColor: '#334155',
      },
      customerInfo: { name: 'Jane', email: 'jane@example.com' },
    });

    expect(trialResult.pdfUrl).toBeUndefined();
    expect(mockJobQueue.enqueuePdfGeneration).not.toHaveBeenCalled();

    const token = decodeURIComponent(
      service.signQuotePdfUrl('quote-trial', 'org-1').split('token=')[1],
    );
    mockPrisma.quote.findUnique.mockResolvedValueOnce({
      id: 'quote-trial',
      organizationId: 'org-1',
      organization: {
        name: 'Trial Org',
        status: OrganizationStatus.IN_TRIAL,
        plan: PlanType.TRIAL,
      },
    });
    await expect(service.getPublicQuotePdfBuffer('quote-trial', token)).rejects.toThrow(
      ForbiddenException,
    );
  });
});
