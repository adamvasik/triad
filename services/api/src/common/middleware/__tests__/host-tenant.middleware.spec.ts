import { OrganizationStatus, VerificationStatus } from '@prisma/client';
import {
  HostTenantMiddleware,
  invalidateTenantCache,
} from '../host-tenant.middleware';

describe('HostTenantMiddleware', () => {
  const mockPrisma: any = {
    domain: {
      findUnique: jest.fn(),
    },
  };

  let middleware: HostTenantMiddleware;

  beforeEach(() => {
    jest.clearAllMocks();
    invalidateTenantCache();
    middleware = new HostTenantMiddleware(mockPrisma);
  });

  it('skips DB lookup on /health routes', async () => {
    const req: any = { path: '/health/ready', headers: { host: 'shop.acme.com' } };
    const next = jest.fn();

    await middleware.use(req, {} as any, next);
    expect(mockPrisma.domain.findUnique).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalled();
  });

  it('caches verified tenant lookups and respects invalidateTenantCache', async () => {
    mockPrisma.domain.findUnique.mockResolvedValue({
      id: 'dom-1',
      hostname: 'shop.acme.com',
      configId: 'cfg-1',
      verificationStatus: VerificationStatus.VERIFIED,
      organization: { id: 'org-1', status: OrganizationStatus.ACTIVE },
    });

    const req1: any = { path: '/v1/public/config', headers: { host: 'shop.acme.com' } };
    const req2: any = { path: '/v1/public/config', headers: { host: 'shop.acme.com' } };
    const next = jest.fn();

    await middleware.use(req1, {} as any, next);
    await middleware.use(req2, {} as any, next);

    expect(mockPrisma.domain.findUnique).toHaveBeenCalledTimes(1);
    expect(req2.tenant).toEqual({
      orgId: 'org-1',
      domainId: 'dom-1',
      configId: 'cfg-1',
      hostname: 'shop.acme.com',
    });

    invalidateTenantCache('shop.acme.com');
    const req3: any = { path: '/v1/public/config', headers: { host: 'shop.acme.com' } };
    await middleware.use(req3, {} as any, next);
    expect(mockPrisma.domain.findUnique).toHaveBeenCalledTimes(2);
  });

  it('does not attach tenant for SUSPENDED organizations', async () => {
    mockPrisma.domain.findUnique.mockResolvedValue({
      id: 'dom-2',
      hostname: 'suspended.acme.com',
      configId: 'cfg-2',
      verificationStatus: VerificationStatus.VERIFIED,
      organization: { id: 'org-2', status: OrganizationStatus.SUSPENDED },
    });

    const req: any = { path: '/v1/public/config', headers: { host: 'suspended.acme.com' } };
    const next = jest.fn();

    await middleware.use(req, {} as any, next);
    expect(req.tenant).toBeUndefined();
    expect(next).toHaveBeenCalled();
  });
});
