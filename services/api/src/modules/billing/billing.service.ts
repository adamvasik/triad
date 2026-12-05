import {
  Injectable,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
  ServiceUnavailableException,
  Optional,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PlanType, OrganizationStatus } from '@prisma/client';
import Stripe from 'stripe';
import { PrismaService } from '../../prisma/prisma.service';
import { PLAN_CATALOG } from './plan-limits.util';
import { AuditService } from '../audit/audit.service';

export { PLAN_CATALOG };

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private readonly stripe: Stripe | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Optional() private readonly auditService?: AuditService,
  ) {
    const stripeKey = this.configService.get<string>('STRIPE_SECRET_KEY');
    this.stripe = stripeKey ? new Stripe(stripeKey) : null;
  }

  async getBillingOverview(orgId: string) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      throw new NotFoundException('Organization not found.');
    }

    const [configs, assets, domains, leads, quotes, assetAgg] = await Promise.all([
      this.prisma.config.count({ where: { organizationId: orgId } }),
      this.prisma.asset.count({ where: { organizationId: orgId } }),
      this.prisma.domain.count({ where: { organizationId: orgId } }),
      this.prisma.lead.count({ where: { organizationId: orgId } }),
      this.prisma.quote.count({ where: { organizationId: orgId } }),
      typeof this.prisma.asset.aggregate === 'function'
        ? this.prisma.asset.aggregate({
            where: { organizationId: orgId },
            _sum: { sizeBytes: true },
          })
        : Promise.resolve({ _sum: { sizeBytes: 0 } }),
    ]);

    const totalAssetBytes = Number(assetAgg?._sum?.sizeBytes || 0);
    const assetsMb = Number((totalAssetBytes / (1024 * 1024)).toFixed(2));

    return {
      organization: {
        id: org.id,
        name: org.name,
        plan: org.plan,
        status: org.status,
        stripeCustomerId: org.stripeCustomerId,
        stripeSubscriptionId: org.stripeSubscriptionId,
      },
      mode: this.stripe ? 'stripe' : 'local',
      usage: { configs, assets, assetsMb, domains, leads, quotes },
      plans: PLAN_CATALOG,
    };
  }

  async createCheckout(orgId: string, plan: PlanType, actorUserId?: string) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      throw new NotFoundException('Organization not found.');
    }

    const catalogItem = PLAN_CATALOG.find((p) => p.id === plan);
    if (!catalogItem) {
      throw new BadRequestException(`Unknown plan: ${String(plan)}`);
    }

    if (
      this.stripe &&
      org.stripeSubscriptionId &&
      org.status !== OrganizationStatus.SUSPENDED
    ) {
      if (plan === PlanType.TRIAL) {
        throw new BadRequestException(
          'Cancel your active subscription before downgrading to Trial.',
        );
      }
      throw new BadRequestException(
        'An active subscription already exists. Use the billing portal to change or cancel your plan.',
      );
    }

    if (this.stripe && plan !== PlanType.TRIAL) {
      const adminHost = this.configService.get<string>(
        'ADMIN_UI_HOST',
        'http://localhost:3000',
      );

      let customerId = org.stripeCustomerId;
      if (!customerId) {
        const customer = await this.stripe.customers.create({
          name: org.name,
          metadata: { orgId: org.id },
        });
        customerId = customer.id;
        await this.prisma.organization.update({
          where: { id: org.id },
          data: { stripeCustomerId: customerId },
        });
      }

      const session = await this.stripe.checkout.sessions.create({
        mode: 'subscription',
        customer: customerId,
        line_items: [
          {
            price_data: {
              currency: catalogItem.currency.toLowerCase(),
              product_data: { name: `Triad ${catalogItem.name} Plan` },
              unit_amount: catalogItem.priceMonthlyCents,
              recurring: { interval: 'month' },
            },
            quantity: 1,
          },
        ],
        metadata: { orgId: org.id, plan },
        subscription_data: {
          metadata: { orgId: org.id, plan },
        },
        success_url: `${adminHost}/billing?checkout=success&plan=${plan}`,
        cancel_url: `${adminHost}/billing?checkout=canceled`,
      });

      await this.auditService?.record({
        organizationId: org.id,
        actorUserId,
        action: 'billing.checkout_started',
        targetType: 'Organization',
        targetId: org.id,
        metadata: { plan, mode: 'stripe', sessionId: session.id },
      });

      return {
        mode: 'stripe',
        checkoutUrl: session.url,
        sessionId: session.id,
      };
    }

    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production';
    const allowLocalBilling =
      !isProduction &&
      (this.configService.get<string>('ALLOW_LOCAL_BILLING') ?? 'true') === 'true';

    if (!allowLocalBilling) {
      throw new ServiceUnavailableException(
        'Billing provider is not configured for production.',
      );
    }

    const nextStatus =
      plan === PlanType.TRIAL ? OrganizationStatus.IN_TRIAL : OrganizationStatus.ACTIVE;

    const updated = await this.prisma.organization.update({
      where: { id: org.id },
      data: {
        plan,
        status: nextStatus,
      },
    });

    await this.auditService?.record({
      organizationId: org.id,
      actorUserId,
      action: 'billing.checkout_started',
      targetType: 'Organization',
      targetId: org.id,
      metadata: { plan, mode: 'local' },
    });

    return {
      mode: 'local',
      plan: updated.plan,
      status: updated.status,
      organization: updated,
    };
  }

  async createPortalSession(orgId: string, actorUserId?: string) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      throw new NotFoundException('Organization not found.');
    }

    if (!this.stripe) {
      throw new ServiceUnavailableException('Stripe billing portal is not configured.');
    }

    if (!org.stripeCustomerId) {
      throw new BadRequestException(
        'No Stripe customer profile exists for this organization yet.',
      );
    }

    const adminHost = this.configService.get<string>(
      'ADMIN_UI_HOST',
      'http://localhost:3000',
    );
    const session = await this.stripe.billingPortal.sessions.create({
      customer: org.stripeCustomerId,
      return_url: `${adminHost.replace(/\/$/, '')}/billing`,
    });

    await this.auditService?.record({
      organizationId: org.id,
      actorUserId,
      action: 'billing.portal_opened',
      targetType: 'Organization',
      targetId: org.id,
    });

    return { url: session.url };
  }

  private mapStripeSubscriptionStatus(
    stripeStatus: string,
  ): OrganizationStatus | undefined {
    switch (stripeStatus) {
      case 'active':
      case 'trialing':
        return OrganizationStatus.ACTIVE;
      case 'past_due':
      case 'unpaid':
        return OrganizationStatus.PAST_DUE;
      case 'canceled':
      case 'incomplete_expired':
        return OrganizationStatus.SUSPENDED;
      default:
        return undefined;
    }
  }

  async handleStripeWebhook(rawBody: Buffer, signature?: string) {
    if (!this.stripe) {
      throw new BadRequestException('Stripe billing is not configured.');
    }

    const webhookSecret = this.configService.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!webhookSecret) {
      this.logger.error('STRIPE_WEBHOOK_SECRET is not configured.');
      throw new InternalServerErrorException('Stripe webhook secret is not configured.');
    }

    if (!signature) {
      throw new BadRequestException('Missing stripe-signature header.');
    }

    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch {
      throw new BadRequestException('Invalid Stripe webhook signature.');
    }

    try {
      const outcome = await this.prisma.$transaction(async (tx) => {
        if (tx.stripeWebhookEvent?.create) {
          await tx.stripeWebhookEvent.create({
            data: { id: event.id, type: event.type },
          });
        }

        if (event.type === 'checkout.session.completed') {
          const session = event.data.object as Stripe.Checkout.Session;
          const orgId = session.metadata?.orgId;
          const plan = session.metadata?.plan as PlanType | undefined;
          if (orgId && plan && Object.values(PlanType).includes(plan)) {
            await tx.organization.update({
              where: { id: orgId },
              data: {
                plan,
                status: OrganizationStatus.ACTIVE,
                stripeSubscriptionId:
                  typeof session.subscription === 'string' ? session.subscription : undefined,
              },
            });
          }
        } else if (event.type === 'customer.subscription.updated') {
          const subscription = event.data.object as Stripe.Subscription;
          const mappedStatus = this.mapStripeSubscriptionStatus(subscription.status);
          const rawPlan = subscription.metadata?.plan as PlanType | undefined;
          const validPlan =
            rawPlan && Object.values(PlanType).includes(rawPlan) ? rawPlan : undefined;

          if (mappedStatus || validPlan) {
            await tx.organization.updateMany({
              where: { stripeSubscriptionId: subscription.id },
              data: {
                ...(mappedStatus ? { status: mappedStatus } : {}),
                ...(validPlan ? { plan: validPlan } : {}),
              },
            });
          }
        } else if (
          event.type === 'invoice.paid' ||
          event.type === 'invoice.payment_succeeded'
        ) {
          const invoice = event.data.object as Stripe.Invoice;
          const subId =
            typeof (invoice as any).subscription === 'string'
              ? (invoice as any).subscription
              : undefined;
          const custId =
            typeof invoice.customer === 'string' ? invoice.customer : undefined;

          if (subId) {
            await tx.organization.updateMany({
              where: {
                stripeSubscriptionId: subId,
                status: OrganizationStatus.PAST_DUE,
              },
              data: { status: OrganizationStatus.ACTIVE },
            });
          } else if (custId) {
            await tx.organization.updateMany({
              where: {
                stripeCustomerId: custId,
                status: OrganizationStatus.PAST_DUE,
              },
              data: { status: OrganizationStatus.ACTIVE },
            });
          }
        } else if (event.type === 'invoice.payment_failed') {
          const invoice = event.data.object as Stripe.Invoice;
          const subId =
            typeof (invoice as any).subscription === 'string'
              ? (invoice as any).subscription
              : undefined;
          const custId =
            typeof invoice.customer === 'string' ? invoice.customer : undefined;

          if (subId) {
            await tx.organization.updateMany({
              where: { stripeSubscriptionId: subId },
              data: { status: OrganizationStatus.PAST_DUE },
            });
          } else if (custId) {
            await tx.organization.updateMany({
              where: { stripeCustomerId: custId },
              data: { status: OrganizationStatus.PAST_DUE },
            });
          }
        } else if (event.type === 'customer.subscription.deleted') {
          const subscription = event.data.object as Stripe.Subscription;
          await tx.organization.updateMany({
            where: { stripeSubscriptionId: subscription.id },
            data: {
              status: OrganizationStatus.SUSPENDED,
              stripeSubscriptionId: null,
            },
          });
        } else {
          this.logger.debug(`Unhandled Stripe event type: ${event.type}`);
        }

        return { received: true };
      });

      return outcome;
    } catch (err: any) {
      if (err?.code === 'P2002') {
        return { received: true, duplicate: true };
      }
      throw err;
    }
  }
}
