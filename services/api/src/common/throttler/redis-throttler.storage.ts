import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import Redis from 'ioredis';

const LUA_INCREMENT = `
local hitKey = KEYS[1]
local blockKey = KEYS[2]
local ttlMs = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local blockDurationMs = tonumber(ARGV[3])

local blockTtl = redis.call('PTTL', blockKey)
if blockTtl and blockTtl > 0 then
  local current = tonumber(redis.call('GET', hitKey) or limit)
  return { current, 0, 1, blockTtl }
end

local hits = redis.call('INCR', hitKey)
if hits == 1 then
  redis.call('PEXPIRE', hitKey, ttlMs)
end
local ttl = redis.call('PTTL', hitKey)
if ttl < 0 then
  ttl = ttlMs
  redis.call('PEXPIRE', hitKey, ttlMs)
end

if limit > 0 and hits > limit and blockDurationMs > 0 then
  redis.call('SET', blockKey, '1', 'PX', blockDurationMs)
  return { hits, ttl, 1, blockDurationMs }
end

return { hits, ttl, 0, 0 }
`;

interface MemoryRecord {
  hits: number;
  expiresAt: number;
  blockExpiresAt: number;
}

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage, OnModuleDestroy {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly redis: Redis | null = null;
  private readonly memoryFallback = new Map<string, MemoryRecord>();

  constructor(@Optional() private readonly configService?: ConfigService) {
    const isTest =
      process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID);
    const storeMode =
      this.configService?.get<string>('THROTTLE_STORE') ||
      process.env.THROTTLE_STORE;

    if (!isTest && storeMode !== 'memory') {
      const host =
        this.configService?.get<string>('REDIS_HOST') ||
        process.env.REDIS_HOST ||
        'localhost';
      const port = parseInt(
        this.configService?.get<string>('REDIS_PORT') ||
          process.env.REDIS_PORT ||
          '6379',
        10,
      );
      const password =
        this.configService?.get<string>('REDIS_PASSWORD') ||
        process.env.REDIS_PASSWORD;
      const useTls =
        (this.configService?.get<string>('REDIS_TLS') ||
          process.env.REDIS_TLS) === 'true';

      this.redis = new Redis({
        host,
        port,
        ...(password ? { password } : {}),
        ...(useTls ? { tls: {} } : {}),
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        connectTimeout: 2000,
        enableOfflineQueue: false,
      });

      this.redis.on('error', (err) => {
        this.logger.warn(`Redis throttler connection warning: ${err.message}`);
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      try {
        await this.redis.quit();
      } catch {
        this.redis.disconnect();
      }
    }
  }

  async ping(): Promise<boolean> {
    if (!this.redis) {
      return (
        process.env.NODE_ENV === 'test' ||
        process.env.THROTTLE_STORE === 'memory'
      );
    }
    try {
      if (this.redis.status === 'wait') {
        await this.redis.connect();
      }
      const res = await this.redis.ping();
      return res === 'PONG';
    } catch {
      return false;
    }
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const ttlMs = Math.max(1000, ttl);
    const blockMs = Math.max(0, blockDuration);

    if (this.redis) {
      try {
        if (this.redis.status === 'wait') {
          await this.redis.connect();
        }
        const hitKey = `throttle:${throttlerName}:${key}`;
        const blockKey = `throttle:block:${throttlerName}:${key}`;
        const res = (await this.redis.eval(
          LUA_INCREMENT,
          2,
          hitKey,
          blockKey,
          String(ttlMs),
          String(limit),
          String(blockMs),
        )) as [number, number, number, number];

        return {
          totalHits: Number(res[0]),
          timeToExpire: Math.max(1, Math.ceil(Number(res[1]) / 1000)),
          isBlocked: Number(res[2]) === 1,
          timeToBlockExpire:
            Number(res[3]) > 0 ? Math.ceil(Number(res[3]) / 1000) : 0,
        };
      } catch {
        // Fallback to in-memory counter if Redis is temporarily unavailable
      }
    }

    return this.incrementMemory(`${throttlerName}:${key}`, ttlMs, limit, blockMs);
  }

  private incrementMemory(
    compositeKey: string,
    ttlMs: number,
    limit: number,
    blockMs: number,
  ): ThrottlerStorageRecord {
    const now = Date.now();
    if (this.memoryFallback.size > 5000) {
      for (const [k, v] of this.memoryFallback.entries()) {
        if (v.expiresAt <= now && v.blockExpiresAt <= now) {
          this.memoryFallback.delete(k);
        }
      }
    }

    let entry = this.memoryFallback.get(compositeKey);
    if (!entry || (entry.expiresAt <= now && entry.blockExpiresAt <= now)) {
      entry = { hits: 0, expiresAt: now + ttlMs, blockExpiresAt: 0 };
    }

    if (entry.blockExpiresAt > now) {
      this.memoryFallback.set(compositeKey, entry);
      return {
        totalHits: entry.hits,
        timeToExpire: Math.max(0, Math.ceil((entry.expiresAt - now) / 1000)),
        isBlocked: true,
        timeToBlockExpire: Math.ceil((entry.blockExpiresAt - now) / 1000),
      };
    }

    entry.hits += 1;
    let isBlocked = false;
    let timeToBlockExpire = 0;

    if (limit > 0 && entry.hits > limit && blockMs > 0) {
      entry.blockExpiresAt = now + blockMs;
      isBlocked = true;
      timeToBlockExpire = Math.ceil(blockMs / 1000);
    }

    this.memoryFallback.set(compositeKey, entry);
    return {
      totalHits: entry.hits,
      timeToExpire: Math.max(1, Math.ceil((entry.expiresAt - now) / 1000)),
      isBlocked,
      timeToBlockExpire,
    };
  }
}
