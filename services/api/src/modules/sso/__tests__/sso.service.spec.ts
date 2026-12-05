import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { OrganizationRole, OrganizationStatus, PlanType } from '@prisma/client';
import { SsoService } from '../sso.service';

describe('SsoService', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  const mockConfig: any = {
    get: jest.fn((key: string, def?: string) => {
      if (key === 'ENCRYPTION_KEY') return 'super-strong-sso-encryption-key-32chars!';
      if (key === 'TOKEN_HASH_SECRET') return 'sso-signing-secret-1234567890123456';
      if (key === 'PUBLIC_API_URL') return 'https://api.triad.example.com';
      if (key === 'ADMIN_UI_HOST') return 'https://admin.triad.example.com';
      return def;
    }),
  };

  it('gates SSO configuration to Enterprise plan and encrypts clientSecret', async () => {
    const mockPrisma: any = {
      organization: { findUnique: jest.fn() },
      ssoConnection: { findUnique: jest.fn(), upsert: jest.fn() },
    };
    const service = new SsoService(mockPrisma, mockConfig, {} as any);

    mockPrisma.organization.findUnique.mockResolvedValueOnce({
      id: 'org-1',
      plan: PlanType.PRO,
    });
    await expect(
      service.upsertConnection('org-1', {
        issuerUrl: 'https://93.184.216.34',
        clientId: 'cid-1',
        clientSecret: 'sec-1',
      }),
    ).rejects.toThrow(ForbiddenException);

    mockPrisma.organization.findUnique.mockResolvedValueOnce({
      id: 'org-1',
      plan: PlanType.ENTERPRISE,
    });
    mockPrisma.ssoConnection.findUnique.mockResolvedValueOnce(null);
    let storedSecret = '';
    mockPrisma.ssoConnection.upsert.mockImplementation(async ({ create }: any) => {
      storedSecret = create.clientSecretEncrypted;
      return { id: 'sso-1', provider: 'oidc', updatedAt: new Date(), ...create };
    });

    const saved = await service.upsertConnection('org-1', {
      issuerUrl: 'https://93.184.216.34/',
      clientId: 'cid-1',
      clientSecret: 'super-secret-value',
      emailDomain: 'Acme.com',
      enabled: true,
    });

    expect(saved.hasClientSecret).toBe(true);
    expect((saved as any).clientSecretEncrypted).toBeUndefined();
    expect(storedSecret).toMatch(/^v1:/);
    expect(saved.emailDomain).toBe('acme.com');
  });

  it('discovers enabled SSO by email domain and completes OIDC callback', async () => {
    const mockPrisma: any = {
      organization: { findUnique: jest.fn() },
      ssoConnection: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      account: { findUnique: jest.fn(), create: jest.fn() },
      user: { findUnique: jest.fn(), create: jest.fn() },
      organizationMembership: { findUnique: jest.fn(), create: jest.fn() },
      session: { create: jest.fn().mockResolvedValue({ id: 'sess-sso-1' }) },
      $transaction: jest.fn(async (fn: any) => fn(mockPrisma)),
    };
    const mockTokens: any = {
      createRefreshToken: jest.fn().mockResolvedValue({ rawToken: 'rt-sso-1' }),
    };

    const service = new SsoService(mockPrisma, mockConfig, mockTokens);

    // Save connection first to produce valid encrypted secret
    mockPrisma.organization.findUnique.mockResolvedValueOnce({
      id: 'org-ent',
      plan: PlanType.ENTERPRISE,
    });
    mockPrisma.ssoConnection.findUnique.mockResolvedValueOnce(null);
    let encrypted = '';
    mockPrisma.ssoConnection.upsert.mockImplementation(async ({ create }: any) => {
      encrypted = create.clientSecretEncrypted;
      return { id: 'sso-1', provider: 'oidc', updatedAt: new Date(), ...create };
    });
    await service.upsertConnection('org-ent', {
      issuerUrl: 'https://93.184.216.34',
      clientId: 'cid-ent',
      clientSecret: 'secret-ent',
      emailDomain: 'acme.com',
      enabled: true,
    });

    mockPrisma.ssoConnection.findFirst.mockResolvedValueOnce({
      organizationId: 'org-ent',
      organization: { id: 'org-ent', name: 'Acme', plan: PlanType.ENTERPRISE },
    });
    const disc = await service.discoverByEmail('alice@acme.com');
    expect(disc).toEqual({
      enabled: true,
      organizationId: 'org-ent',
      organizationName: 'Acme',
      authorizeUrl: '/api/auth/sso/org-ent/login',
    });

    global.fetch = jest
      .fn()
      // discovery for login
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          authorization_endpoint: 'https://93.184.216.34/authorize',
          token_endpoint: 'https://93.184.216.34/token',
          userinfo_endpoint: 'https://93.184.216.34/userinfo',
        }),
      })
      // discovery for callback
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          authorization_endpoint: 'https://93.184.216.34/authorize',
          token_endpoint: 'https://93.184.216.34/token',
          userinfo_endpoint: 'https://93.184.216.34/userinfo',
        }),
      })
      // token exchange
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: 'idp-access', token_type: 'Bearer' }),
      })
      // userinfo
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          sub: 'idp-user-1',
          email: 'Alice@Acme.com',
          given_name: 'Alice',
        }),
      }) as any;

    mockPrisma.ssoConnection.findUnique.mockResolvedValue({
      organizationId: 'org-ent',
      issuerUrl: 'https://93.184.216.34',
      clientId: 'cid-ent',
      clientSecretEncrypted: encrypted,
      enabled: true,
      organization: {
        id: 'org-ent',
        plan: PlanType.ENTERPRISE,
        status: OrganizationStatus.ACTIVE,
      },
    });

    const authUrl = await service.buildAuthorizeRedirectUrl('org-ent');
    const state = new URL(authUrl).searchParams.get('state')!;
    expect(state).toBeTruthy();

    await expect(
      service.handleCallback('org-ent', 'code-1', 'bad-state'),
    ).rejects.toThrow(UnauthorizedException);

    mockPrisma.account.findUnique.mockResolvedValueOnce(null);
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.user.create.mockResolvedValueOnce({
      id: 'u-sso-1',
      email: 'alice@acme.com',
      isSuspended: false,
    });
    mockPrisma.organizationMembership.findUnique.mockResolvedValueOnce(null);

    const callbackRes = await service.handleCallback(
      'org-ent',
      'code-1',
      state,
      '1.2.3.4',
    );
    expect(callbackRes).toEqual({
      refreshToken: 'rt-sso-1',
      redirectUrl: 'https://admin.triad.example.com/dashboard',
    });
    expect(mockPrisma.organizationMembership.create).toHaveBeenCalledWith({
      data: {
        userId: 'u-sso-1',
        organizationId: 'org-ent',
        role: OrganizationRole.MEMBER,
      },
    });
  });
});
