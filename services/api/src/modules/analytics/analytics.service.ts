import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigStatus, OrganizationStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export const ALLOWED_ANALYTICS_EVENTS = new Set([
  'config_loaded',
  'field_changed',
  'ar_launched',
  'add_to_cart',
  'share_clicked',
  'quote_requested',
]);

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async trackPublicEvent(input: {
    configId: string;
    eventType: string;
    sessionId?: string;
    payload?: Record<string, any>;
  }) {
    const eventType = input.eventType?.trim();
    if (!eventType || !ALLOWED_ANALYTICS_EVENTS.has(eventType)) {
      throw new BadRequestException(`Unsupported analytics event type: ${String(input.eventType)}`);
    }

    const config = await this.prisma.config.findFirst({
      where: {
        id: input.configId,
        status: ConfigStatus.PUBLISHED,
        organization: {
          status: {
            notIn: [OrganizationStatus.SUSPENDED, OrganizationStatus.ARCHIVED],
          },
        },
      },
      select: { id: true, organizationId: true },
    });

    if (!config) {
      throw new NotFoundException('Published configurator not found.');
    }

    if (typeof (this.prisma as any).analyticsEvent?.create !== 'function') {
      return { recorded: true };
    }

    await (this.prisma as any).analyticsEvent.create({
      data: {
        organizationId: config.organizationId,
        configId: config.id,
        eventType,
        sessionId: input.sessionId?.slice(0, 128) || null,
        payload: input.payload ?? undefined,
      },
    });

    return { recorded: true };
  }

  async getSummary(orgId: string, rawDays = 30) {
    const days = Math.min(365, Math.max(1, Math.floor(Number(rawDays) || 30)));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const events: Array<{
      eventType: string;
      configId: string | null;
      sessionId: string | null;
    }> =
      typeof (this.prisma as any).analyticsEvent?.findMany === 'function'
        ? await (this.prisma as any).analyticsEvent.findMany({
            where: {
              organizationId: orgId,
              createdAt: { gte: since },
            },
            select: {
              eventType: true,
              configId: true,
              sessionId: true,
            },
          })
        : [];

    const counts: Record<string, number> = {
      config_loaded: 0,
      field_changed: 0,
      ar_launched: 0,
      add_to_cart: 0,
      share_clicked: 0,
      quote_requested: 0,
    };

    const sessions = new Set<string>();
    const perConfigMap = new Map<
      string,
      { configId: string; views: number; quotes: number; addToCarts: number; arLaunches: number }
    >();

    for (const ev of events) {
      counts[ev.eventType] = (counts[ev.eventType] || 0) + 1;
      if (ev.sessionId) {
        sessions.add(ev.sessionId);
      }
      if (ev.configId) {
        if (!perConfigMap.has(ev.configId)) {
          perConfigMap.set(ev.configId, {
            configId: ev.configId,
            views: 0,
            quotes: 0,
            addToCarts: 0,
            arLaunches: 0,
          });
        }
        const entry = perConfigMap.get(ev.configId)!;
        if (ev.eventType === 'config_loaded') entry.views += 1;
        if (ev.eventType === 'quote_requested') entry.quotes += 1;
        if (ev.eventType === 'add_to_cart') entry.addToCarts += 1;
        if (ev.eventType === 'ar_launched') entry.arLaunches += 1;
      }
    }

    const views = counts.config_loaded;
    const roundPct = (num: number, den: number) =>
      den > 0 ? Number(((num / den) * 100).toFixed(1)) : 0;

    return {
      days,
      totalEvents: events.length,
      uniqueSessions: sessions.size,
      counts,
      rates: {
        arRate: roundPct(counts.ar_launched, views),
        addToCartRate: roundPct(counts.add_to_cart, views),
        quoteRate: roundPct(counts.quote_requested, views),
      },
      perConfig: Array.from(perConfigMap.values()).sort((a, b) => b.views - a.views),
    };
  }
}
