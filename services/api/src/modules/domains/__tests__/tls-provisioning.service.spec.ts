import { TlsStatus } from '@prisma/client';
import {
  TlsProvisioningService,
  buildCertificateResourceName,
} from '../tls-provisioning.service';

describe('TlsProvisioningService', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('builds deterministic RFC 1123 certificate and secret names', () => {
    const a = buildCertificateResourceName('Config.Acme.Com');
    const b = buildCertificateResourceName('config.acme.com');
    expect(a).toEqual(b);
    expect(a.resourceName).toMatch(/^triad-domain-[0-9a-f]{16}$/);
    expect(a.secretName).toMatch(/^triad-tls-[0-9a-f]{16}$/);
  });

  it('returns ISSUED in local dev mode, but refuses local bypass in production', async () => {
    const devService = new TlsProvisioningService({
      get: jest.fn((key: string) => (key === 'TLS_PROVIDER' ? 'local' : undefined)),
    } as any);
    expect(await devService.provisionCertificate('shop.localhost')).toEqual(
      expect.objectContaining({ status: TlsStatus.ISSUED, provider: 'local' }),
    );

    const prodLocalService = new TlsProvisioningService({
      get: jest.fn((key: string) => {
        if (key === 'NODE_ENV') return 'production';
        if (key === 'TLS_PROVIDER') return 'local';
        return undefined;
      }),
    } as any);
    expect(await prodLocalService.provisionCertificate('config.acme.com')).toEqual(
      expect.objectContaining({ status: TlsStatus.PENDING, provider: 'local' }),
    );
  });

  it('reconciles cert-manager Certificate and maps Ready condition status', async () => {
    const configService: any = {
      get: jest.fn((key: string) => {
        if (key === 'TLS_PROVIDER') return 'cert-manager';
        if (key === 'K8S_API_URL') return 'https://k8s.local';
        if (key === 'K8S_NAMESPACE') return 'triad-prod';
        if (key === 'K8S_BEARER_TOKEN') return 'k8s-sa-token';
        if (key === 'CERT_MANAGER_CLUSTER_ISSUER') return 'letsencrypt-prod';
        return undefined;
      }),
    };
    const service = new TlsProvisioningService(configService);

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({}),
    }) as any;

    const provisionRes = await service.provisionCertificate('config.acme.com');
    expect(provisionRes.status).toBe(TlsStatus.PENDING);
    expect(provisionRes.provider).toBe('cert-manager');

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: { conditions: [{ type: 'Ready', status: 'True' }] },
      }),
    }) as any;
    expect(await service.getCertificateStatus('config.acme.com')).toBe(
      TlsStatus.ISSUED,
    );

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: { conditions: [{ type: 'Ready', status: 'False', reason: 'Pending' }] },
      }),
    }) as any;
    expect(await service.getCertificateStatus('config.acme.com')).toBe(
      TlsStatus.PENDING,
    );
  });
});
