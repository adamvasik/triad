import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AnalyticsService } from '../analytics.service';

describe('AnalyticsService', () => {
  it('validates event types, tracks published config events, and aggregates summary rates', async () => {
    const mockPrisma: any = {
      config: {
        findFirst: jest.fn(),
      },
      analyticsEvent: {
        create: jest.fn().mockResolvedValue({ id: 'ev-1' }),
        findMany: jest.fn(),
      },
    };

    const service = new AnalyticsService(mockPrisma);

    await expect(
      service.trackPublicEvent({ configId: 'cfg-1', eventType: 'invalid_event' }),
    ).rejects.toThrow(BadRequestException);

    mockPrisma.config.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.trackPublicEvent({ configId: 'cfg-draft', eventType: 'config_loaded' }),
    ).rejects.toThrow(NotFoundException);

    mockPrisma.config.findFirst.mockResolvedValueOnce({
      id: 'cfg-1',
      organizationId: 'org-1',
    });
    const tracked = await service.trackPublicEvent({
      configId: 'cfg-1',
      eventType: 'config_loaded',
      sessionId: 'sess-1',
    });
    expect(tracked).toEqual({ recorded: true });
    expect(mockPrisma.analyticsEvent.create).toHaveBeenCalledTimes(1);

    mockPrisma.analyticsEvent.findMany.mockResolvedValueOnce([
      { eventType: 'config_loaded', configId: 'cfg-1', sessionId: 's1' },
      { eventType: 'config_loaded', configId: 'cfg-1', sessionId: 's2' },
      { eventType: 'ar_launched', configId: 'cfg-1', sessionId: 's1' },
      { eventType: 'add_to_cart', configId: 'cfg-1', sessionId: 's1' },
      { eventType: 'quote_requested', configId: 'cfg-1', sessionId: 's2' },
    ]);

    const summary = await service.getSummary('org-1', 30);
    expect(summary.uniqueSessions).toBe(2);
    expect(summary.counts.config_loaded).toBe(2);
    expect(summary.rates.arRate).toBe(50);
    expect(summary.rates.addToCartRate).toBe(50);
    expect(summary.rates.quoteRate).toBe(50);
    expect(summary.perConfig[0]).toEqual({
      configId: 'cfg-1',
      views: 2,
      quotes: 1,
      addToCarts: 1,
      arLaunches: 1,
    });
  });
});
