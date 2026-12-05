import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrganizationRole, OrganizationStatus } from '@prisma/client';
import { decrypt, encrypt } from '@triad/utils/encryption';
import { PrismaService } from '../../prisma/prisma.service';
import { TokensService } from '../auth/services/tokens.service';
import { AuditService } from '../audit/audit.service';
import { planHasFeature } from '../billing/plan-limits.util';
import { assertSafeWebhookUrl } from '../../common/security/ssrf.util';
import {
  resolveSigningSecret,
  signScopedToken,
  verifyScopedToken,
} from '../../common/security/signed-token.util';
import { UpsertSsoConnectionDto } from './dto/sso.dto';

interface OidcDiscoveryDoc {
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint?: string;
}

@Injectable()
export class SsoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly tokensService: TokensService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  private getEncryptionKey(): string {
    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production';
    const configured =
      this.configService.get<string>('ENCRYPTION_KEY') ||
      this.configService.get<string>('MFA_ENCRYPTION_KEY');

    if (configured) {
      if (isProduction && configured.length < 32) {
        throw new InternalServerErrorException(
          'ENCRYPTION_KEY must be at least 32 characters in production.',
        );
      }
      return configured;
    }

    if (isProduction) {
      throw new InternalServerErrorException(
        'ENCRYPTION_KEY must be configured in production.',
      );
    }

    const devFallback = this.configService.get<string>('TOKEN_HASH_SECRET');
    if (devFallback && devFallback.length >= 16) {
      return devFallback;
    }
    throw new InternalServerErrorException('ENCRYPTION_KEY is required for SSO.');
  }

  private async assertSsoPlan(orgId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, plan: true, status: true },
    });
    if (!org) {
      throw new NotFoundException('Organization not found.');
    }
    if (!planHasFeature(org.plan, 'sso')) {
      throw new ForbiddenException(
        'Enterprise SSO requires the Enterprise plan.',
      );
    }
    return org;
  }

  async getConnection(orgId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, plan: true },
    });
    if (!org) {
      throw new NotFoundException('Organization not found.');
    }

    const conn = await (this.prisma as any).ssoConnection.findUnique({
      where: { organizationId: orgId },
    });

    if (!conn) {
      return {
        configured: false,
        ssoAvailable: planHasFeature(org.plan, 'sso'),
      };
    }

    return {
      configured: true,
      ssoAvailable: planHasFeature(org.plan, 'sso'),
      provider: conn.provider,
      issuerUrl: conn.issuerUrl,
      clientId: conn.clientId,
      hasClientSecret: Boolean(conn.clientSecretEncrypted),
      emailDomain: conn.emailDomain,
      enabled: conn.enabled,
      updatedAt: conn.updatedAt,
    };
  }

  async upsertConnection(
    orgId: string,
    dto: UpsertSsoConnectionDto,
    actorUserId?: string,
  ) {
    await this.assertSsoPlan(orgId);
    const normalizedIssuer = dto.issuerUrl.trim().replace(/\/$/, '');
    await assertSafeWebhookUrl(normalizedIssuer, { allowHttpInDev: true });

    const existing = await (this.prisma as any).ssoConnection.findUnique({
      where: { organizationId: orgId },
    });

    let clientSecretEncrypted = existing?.clientSecretEncrypted;
    if (dto.clientSecret && dto.clientSecret.trim()) {
      clientSecretEncrypted = await encrypt(
        dto.clientSecret.trim(),
        this.getEncryptionKey(),
      );
    }
    if (!clientSecretEncrypted) {
      throw new BadRequestException('clientSecret is required when configuring SSO.');
    }

    const emailDomain = dto.emailDomain?.trim().toLowerCase() || null;

    const saved = await (this.prisma as any).ssoConnection.upsert({
      where: { organizationId: orgId },
      update: {
        issuerUrl: normalizedIssuer,
        clientId: dto.clientId.trim(),
        clientSecretEncrypted,
        emailDomain,
        enabled: dto.enabled ?? true,
      },
      create: {
        organizationId: orgId,
        provider: 'oidc',
        issuerUrl: normalizedIssuer,
        clientId: dto.clientId.trim(),
        clientSecretEncrypted,
        emailDomain,
        enabled: dto.enabled ?? true,
      },
    });

    await this.auditService?.record({
      organizationId: orgId,
      actorUserId,
      action: 'sso.updated',
      targetType: 'SsoConnection',
      targetId: saved.id,
      metadata: {
        issuerUrl: normalizedIssuer,
        emailDomain,
        enabled: saved.enabled,
      },
    });

    return {
      configured: true,
      ssoAvailable: true,
      provider: saved.provider,
      issuerUrl: saved.issuerUrl,
      clientId: saved.clientId,
      hasClientSecret: true,
      emailDomain: saved.emailDomain,
      enabled: saved.enabled,
      updatedAt: saved.updatedAt,
    };
  }

  async discoverByEmail(email?: string) {
    const trimmed = email?.trim().toLowerCase() || '';
    const atIndex = trimmed.indexOf('@');
    if (atIndex < 1 || atIndex === trimmed.length - 1) {
      return { enabled: false };
    }
    const domain = trimmed.slice(atIndex + 1);

    const conn = await (this.prisma as any).ssoConnection.findFirst({
      where: {
        emailDomain: domain,
        enabled: true,
        organization: {
          status: {
            notIn: [OrganizationStatus.SUSPENDED, OrganizationStatus.ARCHIVED],
          },
        },
      },
      include: {
        organization: { select: { id: true, name: true, plan: true } },
      },
    });

    if (!conn || !planHasFeature(conn.organization?.plan, 'sso')) {
      return { enabled: false };
    }

    return {
      enabled: true,
      organizationId: conn.organizationId,
      organizationName: conn.organization.name,
      authorizeUrl: `/api/auth/sso/${encodeURIComponent(conn.organizationId)}/login`,
    };
  }

  private getCallbackUrl(orgId: string): string {
    const publicApi = (
      this.configService.get<string>('PUBLIC_API_URL') || 'http://localhost:4000'
    ).replace(/\/$/, '');
    return `${publicApi}/v1/auth/sso/${encodeURIComponent(orgId)}/callback`;
  }

  private async fetchDiscovery(issuerUrl: string): Promise<OidcDiscoveryDoc> {
    const res = await fetch(`${issuerUrl.replace(/\/$/, '')}/.well-known/openid-configuration`);
    if (!res.ok) {
      throw new BadRequestException('Failed to fetch OIDC discovery metadata.');
    }
    const doc = (await res.json()) as OidcDiscoveryDoc;
    if (!doc.authorization_endpoint || !doc.token_endpoint) {
      throw new BadRequestException('OIDC provider discovery metadata is incomplete.');
    }
    return doc;
  }

  async buildAuthorizeRedirectUrl(orgId: string): Promise<string> {
    const conn = await (this.prisma as any).ssoConnection.findUnique({
      where: { organizationId: orgId },
      include: {
        organization: { select: { id: true, plan: true, status: true } },
      },
    });

    if (
      !conn ||
      !conn.enabled ||
      conn.organization?.status === OrganizationStatus.SUSPENDED ||
      conn.organization?.status === OrganizationStatus.ARCHIVED ||
      !planHasFeature(conn.organization?.plan, 'sso')
    ) {
      throw new NotFoundException('Enabled Enterprise SSO connection not found.');
    }

    const discovery = await this.fetchDiscovery(conn.issuerUrl);
    const state = signScopedToken(
      'sso-state',
      orgId,
      orgId,
      300,
      resolveSigningSecret(this.configService),
    );

    const url = new URL(discovery.authorization_endpoint);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', conn.clientId);
    url.searchParams.set('redirect_uri', this.getCallbackUrl(orgId));
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    return url.toString();
  }

  async handleCallback(
    orgId: string,
    code?: string,
    state?: string,
    ip?: string,
    userAgent?: string,
  ): Promise<{ refreshToken: string; redirectUrl: string }> {
    if (!code || !state) {
      throw new UnauthorizedException('Missing SSO authorization code or state.');
    }

    const validState = verifyScopedToken(
      state,
      'sso-state',
      orgId,
      orgId,
      resolveSigningSecret(this.configService),
    );
    if (!validState) {
      throw new UnauthorizedException('Invalid or expired SSO state.');
    }

    const conn = await (this.prisma as any).ssoConnection.findUnique({
      where: { organizationId: orgId },
      include: {
        organization: { select: { id: true, plan: true, status: true } },
      },
    });
    if (
      !conn ||
      !conn.enabled ||
      conn.organization?.status === OrganizationStatus.SUSPENDED ||
      conn.organization?.status === OrganizationStatus.ARCHIVED ||
      !planHasFeature(conn.organization?.plan, 'sso')
    ) {
      throw new NotFoundException('Enabled Enterprise SSO connection not found.');
    }

    const discovery = await this.fetchDiscovery(conn.issuerUrl);
    const clientSecret = await decrypt(
      conn.clientSecretEncrypted,
      this.getEncryptionKey(),
    );

    const tokenParams = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.getCallbackUrl(orgId),
      client_id: conn.clientId,
      client_secret: clientSecret,
    });

    const tokenRes = await fetch(discovery.token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenParams.toString(),
    });
    if (!tokenRes.ok) {
      throw new UnauthorizedException('Failed to exchange SSO authorization code.');
    }
    const tokenPayload = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      token_type?: string;
      id_token?: string;
    };

    if (!tokenPayload.access_token || !discovery.userinfo_endpoint) {
      throw new UnauthorizedException('SSO provider did not return an access token or userinfo endpoint.');
    }

    const userInfoRes = await fetch(discovery.userinfo_endpoint, {
      headers: { Authorization: `Bearer ${tokenPayload.access_token}` },
    });
    if (!userInfoRes.ok) {
      throw new UnauthorizedException('Failed to fetch user profile from SSO provider.');
    }
    const profile = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      given_name?: string;
      family_name?: string;
    };

    const email = profile.email?.trim().toLowerCase();
    const providerAccountId = profile.sub ? String(profile.sub) : '';
    if (!email || !providerAccountId) {
      throw new UnauthorizedException('SSO profile missing required email or sub claim.');
    }

    const providerKey = `oidc:${orgId}`;

    const user = await this.prisma.$transaction(async (tx) => {
      const existingAccount = await tx.account.findUnique({
        where: {
          provider_providerAccountId: {
            provider: providerKey,
            providerAccountId,
          },
        },
        include: { user: true },
      });

      let resolvedUser = existingAccount?.user || null;
      if (!resolvedUser) {
        resolvedUser = await tx.user.findUnique({ where: { email } });
      }

      if (!resolvedUser) {
        resolvedUser = await tx.user.create({
          data: {
            email,
            emailVerified: new Date(),
            firstName: profile.given_name || null,
            lastName: profile.family_name || null,
          },
        });
      } else if (!resolvedUser.emailVerified) {
        resolvedUser = await tx.user.update({
          where: { id: resolvedUser.id },
          data: { emailVerified: new Date() },
        });
      }

      if (resolvedUser.isSuspended) {
        throw new UnauthorizedException('Account is suspended.');
      }

      if (!existingAccount) {
        await tx.account.create({
          data: {
            provider: providerKey,
            providerAccountId,
            userId: resolvedUser.id,
            access_token: tokenPayload.access_token,
            refresh_token: tokenPayload.refresh_token,
            token_type: tokenPayload.token_type,
            id_token: tokenPayload.id_token,
          },
        });
      }

      const existingMembership = await tx.organizationMembership.findUnique({
        where: {
          userId_organizationId: {
            userId: resolvedUser.id,
            organizationId: orgId,
          },
        },
      });
      if (!existingMembership) {
        await tx.organizationMembership.create({
          data: {
            userId: resolvedUser.id,
            organizationId: orgId,
            role: OrganizationRole.MEMBER,
          },
        });
      }

      return resolvedUser;
    });

    const session = await this.prisma.session.create({
      data: { userId: user.id, ip, userAgent },
    });
    const { rawToken: refreshToken } = await this.tokensService.createRefreshToken(
      user.id,
      session.id,
      ip,
    );

    const adminUiHost = (
      this.configService.get<string>('ADMIN_UI_HOST') || 'http://localhost:3000'
    ).replace(/\/$/, '');

    await this.auditService?.record({
      organizationId: orgId,
      actorUserId: user.id,
      action: 'sso.login',
      targetType: 'User',
      targetId: user.id,
      ip,
    });

    return {
      refreshToken,
      redirectUrl: `${adminUiHost}/dashboard`,
    };
  }
}
