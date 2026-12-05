import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TlsStatus } from '@prisma/client';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';

export interface TlsProvisionResult {
  status: TlsStatus;
  provider: 'cert-manager' | 'local';
  resourceName?: string;
  secretName?: string;
}

export function buildCertificateResourceName(hostname: string): {
  resourceName: string;
  secretName: string;
} {
  const hash = createHash('sha256')
    .update(hostname.trim().toLowerCase())
    .digest('hex')
    .slice(0, 16);
  return {
    resourceName: `triad-domain-${hash}`,
    secretName: `triad-tls-${hash}`,
  };
}

@Injectable()
export class TlsProvisioningService {
  private readonly logger = new Logger(TlsProvisioningService.name);

  constructor(@Optional() private readonly configService?: ConfigService) {}

  private isProduction(): boolean {
    return (
      this.configService?.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production'
    );
  }

  private getProvider(): 'cert-manager' | 'local' {
    const configured = (
      this.configService?.get<string>('TLS_PROVIDER') ||
      process.env.TLS_PROVIDER ||
      ''
    )
      .trim()
      .toLowerCase();

    if (configured === 'cert-manager' || configured === 'local') {
      return configured;
    }

    return this.isProduction() ? 'cert-manager' : 'local';
  }

  private getK8sConfig(): {
    apiUrl: string;
    namespace: string;
    token: string | null;
    issuer: string;
  } {
    const apiUrl = (
      this.configService?.get<string>('K8S_API_URL') ||
      process.env.K8S_API_URL ||
      'https://kubernetes.default.svc'
    ).replace(/\/$/, '');

    let namespace =
      this.configService?.get<string>('K8S_NAMESPACE') ||
      process.env.K8S_NAMESPACE ||
      '';
    if (!namespace) {
      try {
        namespace = fs
          .readFileSync(
            '/var/run/secrets/kubernetes.io/serviceaccount/namespace',
            'utf8',
          )
          .trim();
      } catch {
        namespace = 'default';
      }
    }

    let token =
      this.configService?.get<string>('K8S_BEARER_TOKEN') ||
      process.env.K8S_BEARER_TOKEN ||
      '';
    if (!token) {
      try {
        token = fs
          .readFileSync(
            '/var/run/secrets/kubernetes.io/serviceaccount/token',
            'utf8',
          )
          .trim();
      } catch {
        token = '';
      }
    }

    const issuer =
      this.configService?.get<string>('CERT_MANAGER_CLUSTER_ISSUER') ||
      process.env.CERT_MANAGER_CLUSTER_ISSUER ||
      'letsencrypt-prod';

    return {
      apiUrl,
      namespace,
      token: token || null,
      issuer,
    };
  }

  async provisionCertificate(hostname: string): Promise<TlsProvisionResult> {
    const provider = this.getProvider();
    const { resourceName, secretName } = buildCertificateResourceName(hostname);

    if (provider === 'local') {
      if (this.isProduction()) {
        this.logger.warn(
          `TLS_PROVIDER=local is disabled in production; keeping ${hostname} in PENDING state.`,
        );
        return { status: TlsStatus.PENDING, provider: 'local', resourceName, secretName };
      }
      return { status: TlsStatus.ISSUED, provider: 'local', resourceName, secretName };
    }

    const k8s = this.getK8sConfig();
    if (!k8s.token) {
      this.logger.warn(
        `Kubernetes ServiceAccount token unavailable; cert-manager Certificate ${resourceName} left PENDING.`,
      );
      return {
        status: TlsStatus.PENDING,
        provider: 'cert-manager',
        resourceName,
        secretName,
      };
    }

    const manifest = {
      apiVersion: 'cert-manager.io/v1',
      kind: 'Certificate',
      metadata: {
        name: resourceName,
        namespace: k8s.namespace,
        labels: {
          'app.kubernetes.io/managed-by': 'triad-api',
        },
      },
      spec: {
        secretName,
        dnsNames: [hostname],
        issuerRef: {
          name: k8s.issuer,
          kind: 'ClusterIssuer',
          group: 'cert-manager.io',
        },
      },
    };

    const collectionUrl = `${k8s.apiUrl}/apis/cert-manager.io/v1/namespaces/${encodeURIComponent(
      k8s.namespace,
    )}/certificates`;

    try {
      const createRes = await fetch(collectionUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${k8s.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(manifest),
      });

      if (createRes.status === 409) {
        const patchRes = await fetch(`${collectionUrl}/${resourceName}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${k8s.token}`,
            'Content-Type': 'application/merge-patch+json',
          },
          body: JSON.stringify({ spec: manifest.spec }),
        });
        if (!patchRes.ok) {
          this.logger.warn(
            `cert-manager Certificate patch returned HTTP ${patchRes.status} for ${hostname}`,
          );
        }
      } else if (!createRes.ok) {
        this.logger.warn(
          `cert-manager Certificate create returned HTTP ${createRes.status} for ${hostname}`,
        );
      }
    } catch (err: any) {
      this.logger.warn(
        `Failed to reconcile cert-manager Certificate for ${hostname}: ${err?.message || String(err)}`,
      );
    }

    return {
      status: TlsStatus.PENDING,
      provider: 'cert-manager',
      resourceName,
      secretName,
    };
  }

  async getCertificateStatus(hostname: string): Promise<TlsStatus> {
    const provider = this.getProvider();
    if (provider === 'local') {
      return this.isProduction() ? TlsStatus.PENDING : TlsStatus.ISSUED;
    }

    const k8s = this.getK8sConfig();
    if (!k8s.token) {
      return TlsStatus.PENDING;
    }

    const { resourceName } = buildCertificateResourceName(hostname);
    const url = `${k8s.apiUrl}/apis/cert-manager.io/v1/namespaces/${encodeURIComponent(
      k8s.namespace,
    )}/certificates/${resourceName}`;

    try {
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${k8s.token}`,
        },
      });
      if (!res.ok) {
        return TlsStatus.PENDING;
      }

      const cert = (await res.json()) as {
        status?: {
          conditions?: Array<{ type?: string; status?: string; reason?: string }>;
        };
      };

      const readyCond = cert?.status?.conditions?.find((c) => c.type === 'Ready');
      if (!readyCond) {
        return TlsStatus.PENDING;
      }
      if (readyCond.status === 'True') {
        return TlsStatus.ISSUED;
      }
      if (
        readyCond.reason === 'InvalidConfig' ||
        readyCond.reason === 'Failed' ||
        readyCond.reason === 'ErrInvalidConfig'
      ) {
        return TlsStatus.FAILED;
      }
      return TlsStatus.PENDING;
    } catch {
      return TlsStatus.PENDING;
    }
  }

  async deleteCertificate(hostname: string): Promise<void> {
    const provider = this.getProvider();
    if (provider !== 'cert-manager') {
      return;
    }

    const k8s = this.getK8sConfig();
    if (!k8s.token) {
      return;
    }

    const { resourceName } = buildCertificateResourceName(hostname);
    const url = `${k8s.apiUrl}/apis/cert-manager.io/v1/namespaces/${encodeURIComponent(
      k8s.namespace,
    )}/certificates/${resourceName}`;

    try {
      await fetch(url, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${k8s.token}`,
        },
      });
    } catch (err: any) {
      this.logger.warn(
        `Failed to delete cert-manager Certificate ${resourceName}: ${err?.message || String(err)}`,
      );
    }
  }
}
