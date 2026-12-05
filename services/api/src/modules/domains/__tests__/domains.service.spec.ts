import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { VerificationStatus, TlsStatus } from '@prisma/client';
import { DomainsService } from '../domains.service';

describe('DomainsService', () => {
  const mockPrisma: any = {
    config: { findFirst: jest.fn() },
    domain: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  const mockConfigService: any = {
    get: jest.fn((key: string, def?: string) => {
      if (key === 'ALLOW_DEV_DOMAIN_VERIFY') return 'true';
      if (key === 'PLATFORM_CNAME_TARGET') return 'edge.triad.dev';
      return def;
    }),
  };

  let service: DomainsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new DomainsService(mockPrisma, mockConfigService);
  });

  it('creates a domain with a verification token and DNS instructions', async () => {
    mockPrisma.config.findFirst.mockResolvedValue({ id: 'cfg-1', organizationId: 'org-1' });
    mockPrisma.domain.findUnique.mockResolvedValue(null);
    mockPrisma.domain.create.mockImplementation(async ({ data }: any) => ({
      id: 'dom-1',
      ...data,
    }));

    const res = await service.create('org-1', {
      hostname: 'config.acme.com',
      configId: 'cfg-1',
    });

    expect(res.verificationToken).toMatch(/^triad-verify-/);
    expect(res.dnsInstructions.txtHost).toBe('_triad-verify.config.acme.com');
  });

  it('rejects duplicate domain hostnames', async () => {
    mockPrisma.config.findFirst.mockResolvedValue({ id: 'cfg-1', organizationId: 'org-1' });
    mockPrisma.domain.findUnique.mockResolvedValue({ id: 'dom-existing' });

    await expect(
      service.create('org-1', { hostname: 'config.acme.com', configId: 'cfg-1' }),
    ).rejects.toThrow(ConflictException);
  });

  it('verifies domain in local dev mode when devBypass=true', async () => {
    mockPrisma.domain.findFirst.mockResolvedValue({
      id: 'dom-1',
      hostname: 'config.acme.com',
      organizationId: 'org-1',
      verificationToken: 'triad-verify-123',
    });
    mockPrisma.domain.update.mockImplementation(async ({ data }: any) => ({
      id: 'dom-1',
      hostname: 'config.acme.com',
      ...data,
    }));

    const res = await service.verify('org-1', 'dom-1', true);
    expect(res.verificationStatus).toBe(VerificationStatus.VERIFIED);
    expect(res.tlsStatus).toBe(TlsStatus.ISSUED);
  });

  it('rejects devBypass by default and in production', async () => {
    const defaultConfig: any = {
      get: jest.fn((_key: string, def?: string) => def),
    };
    const defaultService = new DomainsService(mockPrisma, defaultConfig);
    mockPrisma.domain.findFirst.mockResolvedValue({
      id: 'dom-1',
      hostname: 'config.acme.com',
      organizationId: 'org-1',
      verificationToken: 'triad-verify-123',
    });

    await expect(defaultService.verify('org-1', 'dom-1', true)).rejects.toThrow(
      ForbiddenException,
    );

    const prodConfig: any = {
      get: jest.fn((key: string, def?: string) => {
        if (key === 'NODE_ENV') return 'production';
        if (key === 'ALLOW_DEV_DOMAIN_VERIFY') return 'true';
        return def;
      }),
    };
    const prodService = new DomainsService(mockPrisma, prodConfig);
    await expect(prodService.verify('org-1', 'dom-1', true)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects reserved platform hostnames', async () => {
    await expect(
      service.create('org-1', { hostname: 'edge.triad.dev', configId: 'cfg-1' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.create('org-1', { hostname: 'localhost', configId: 'cfg-1' }),
    ).rejects.toThrow(BadRequestException);
  });
});
