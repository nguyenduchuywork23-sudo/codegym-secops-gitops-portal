import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      log:
        process.env.PRISMA_LOG_QUERIES === 'true'
          ? ['query', 'warn', 'error']
          : ['warn', 'error'],
    });
  }

  /**
   * Alias helper so modules referencing either `prisma.candidate` or `prisma.atsCandidate` work seamlessly.
   */
  get candidate() {
    return this.atsCandidate;
  }

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_DB_CONNECT === 'true') {
      this.logger.warn('Skipping Prisma database connection (SKIP_DB_CONNECT=true)');
      return;
    }
    await this.prismaConnectSafe();
  }

  private async prismaConnectSafe(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
