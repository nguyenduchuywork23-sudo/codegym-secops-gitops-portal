import { Global, Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ApprovalModule } from './approval/approval.module';
import { AuditLogInterceptor } from './audit/audit.interceptor';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { PrismaModule } from './database/prisma.module';
import { GiteaModule } from './gitea/gitea.module';
import { RbacModule } from './rbac/rbac.module';
import { RedisModule } from './redis/redis.module';
import { StorageModule } from './storage/storage.module';

@Global()
@Module({
  imports: [
    EventEmitterModule.forRoot({
      wildcard: true,
      delimiter: '.',
    }),
    PrismaModule,
    RedisModule,
    RbacModule,
    AuditModule,
    AuthModule,
    StorageModule,
    ApprovalModule,
    GiteaModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditLogInterceptor,
    },
  ],
  exports: [
    PrismaModule,
    RedisModule,
    RbacModule,
    AuditModule,
    AuthModule,
    StorageModule,
    ApprovalModule,
    GiteaModule,
  ],
})
export class CoreModule {}
