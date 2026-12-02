import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private readonly memoryFallback = new Map<string, { value: string; expiresAt?: number }>();

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_REDIS_CONNECT === 'true') {
      this.logger.warn('Skipping Redis connection (SKIP_REDIS_CONNECT=true), using in-memory store.');
      return;
    }

    const redisUrl = this.configService.get<string>('REDIS_URL');
    const host = this.configService.get<string>('REDIS_HOST', 'localhost');
    const port = Number(this.configService.get<string>('REDIS_PORT', '6379'));

    try {
      this.client = redisUrl
        ? new Redis(redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true })
        : new Redis({ host, port, maxRetriesPerRequest: 2, lazyConnect: true });

      this.client.on('error', (err) => {
        this.logger.warn(`Redis client warning: ${err.message}`);
      });

      await this.client.connect();
      this.logger.log(`Connected to Redis (${host}:${port})`);
    } catch (error) {
      this.logger.warn(
        `Redis unavailable (${(error as Error).message}), falling back to in-memory cache.`,
      );
      if (this.client) {
        this.client.disconnect();
        this.client = null;
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => this.client?.disconnect());
      this.client = null;
    }
  }

  getClient(): Redis | null {
    return this.client;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.client && this.client.status === 'ready') {
      if (ttlSeconds && ttlSeconds > 0) {
        await this.client.set(key, value, 'EX', ttlSeconds);
      } else {
        await this.client.set(key, value);
      }
      return;
    }

    this.memoryFallback.set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined,
    });
  }

  async get(key: string): Promise<string | null> {
    if (this.client && this.client.status === 'ready') {
      return this.client.get(key);
    }

    const entry = this.memoryFallback.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt <= Date.now()) {
      this.memoryFallback.delete(key);
      return null;
    }
    return entry.value;
  }

  async del(key: string): Promise<void> {
    if (this.client && this.client.status === 'ready') {
      await this.client.del(key);
      return;
    }
    this.memoryFallback.delete(key);
  }

  async ping(): Promise<string> {
    if (this.client && this.client.status === 'ready') {
      return this.client.ping();
    }
    return 'PONG (in-memory)';
  }
}
