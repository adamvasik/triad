import { Module } from '@nestjs/common';
import { PublicController } from './public.controller';
import { PrismaModule } from '../../prisma/prisma.module';
import { QuotesModule } from '../quotes/quotes.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { TurnstileService } from '../../common/security/turnstile.service';

@Module({
  imports: [PrismaModule, QuotesModule, AnalyticsModule],
  controllers: [PublicController],
  providers: [TurnstileService],
})
export class PublicModule {}
