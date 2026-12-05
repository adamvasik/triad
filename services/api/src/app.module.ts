import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { OrganizationModule } from './modules/organization/organization.module';
import { StorageModule } from './modules/storage/storage.module';
import { QueuesModule } from './modules/queues/queues.module';
import { ConfigsModule } from './modules/configs/configs.module';
import { AssetsModule } from './modules/assets/assets.module';
import { DomainsModule } from './modules/domains/domains.module';
import { LeadsModule } from './modules/leads/leads.module';
import { QuotesModule } from './modules/quotes/quotes.module';
import { BillingModule } from './modules/billing/billing.module';
import { PublicModule } from './modules/public/public.module';
import { MailModule } from './modules/mail/mail.module';
import { AuditModule } from './modules/audit/audit.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { SsoModule } from './modules/sso/sso.module';
import { HostTenantMiddleware } from './common/middleware/host-tenant.middleware';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ThrottlerStorageModule } from './common/throttler/throttler-storage.module';
import { RedisThrottlerStorage } from './common/throttler/redis-throttler.storage';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    ThrottlerStorageModule,
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule, ThrottlerStorageModule],
      inject: [ConfigService, RedisThrottlerStorage],
      useFactory: (
        configService: ConfigService,
        storage: RedisThrottlerStorage,
      ) => ({
        throttlers: [
          {
            name: 'default',
            ttl: parseInt(
              configService.get<string>('THROTTLE_TTL_MS', '60000'),
              10,
            ),
            limit: parseInt(
              configService.get<string>('THROTTLE_LIMIT', '200'),
              10,
            ),
          },
        ],
        storage,
      }),
    }),
    PrismaModule,
    MailModule,
    StorageModule,
    QueuesModule,
    AuthModule,
    OrganizationModule,
    ConfigsModule,
    AssetsModule,
    DomainsModule,
    LeadsModule,
    QuotesModule,
    BillingModule,
    PublicModule,
    AuditModule,
    AnalyticsModule,
    SsoModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware, HostTenantMiddleware).forRoutes('*');
  }
}
