import {
  Controller,
  Get,
  Optional,
  ServiceUnavailableException,
  Version,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AppService } from './app.service';
import { PrismaService } from './prisma/prisma.service';
import { StorageService } from './modules/storage/storage.service';
import { RedisThrottlerStorage } from './common/throttler/redis-throttler.storage';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly storageService?: StorageService,
    @Optional() private readonly throttlerStorage?: RedisThrottlerStorage,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  @SkipThrottle()
  @Version([VERSION_NEUTRAL, '1'])
  getHealth() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('health/ready')
  @SkipThrottle()
  @Version([VERSION_NEUTRAL, '1'])
  async getReadiness() {
    let dbOk = true;
    if (this.prisma && typeof this.prisma.$queryRaw === 'function') {
      try {
        await this.prisma.$queryRaw`SELECT 1`;
      } catch {
        dbOk = false;
      }
    }

    let redisOk = true;
    if (this.throttlerStorage) {
      redisOk = await this.throttlerStorage.ping();
    }

    let storageOk = true;
    if (this.storageService && typeof this.storageService.checkHealth === 'function') {
      storageOk = await this.storageService.checkHealth();
    }

    const checks = {
      database: dbOk ? 'up' : 'down',
      redis: redisOk ? 'up' : 'down',
      storage: storageOk ? 'up' : 'down',
    };

    const payload = {
      status: dbOk && redisOk && storageOk ? 'ready' : 'degraded',
      checks,
      timestamp: new Date().toISOString(),
    };

    if (!dbOk || !redisOk || !storageOk) {
      throw new ServiceUnavailableException(payload);
    }

    return payload;
  }
}
