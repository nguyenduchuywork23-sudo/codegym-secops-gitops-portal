import { Reflector } from '@nestjs/core';
import { of } from 'rxjs';
import { lastValueFrom } from 'rxjs';
import { AuditLogInterceptor } from './audit.interceptor';
import { AuditService } from './audit.service';

describe('AuditLogInterceptor & AuditService (Global Mutation Logging & Redaction)', () => {
  it('logs POST/PATCH/DELETE mutations and redacts sensitive fields', async () => {
    const createdLogs: any[] = [];
    const mockPrisma = {
      auditLog: {
        create: jest.fn(async ({ data }) => {
          createdLogs.push(data);
          return data;
        }),
      },
      vulnerability: {
        findUnique: jest.fn(async () => ({ id: 'vuln-1', status: 'OPEN' })),
      },
    };

    const auditService = new AuditService(mockPrisma as any);
    const interceptor = new AuditLogInterceptor(
      new Reflector(),
      auditService,
      mockPrisma as any,
    );

    const ctx: any = {
      getType: () => 'http',
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'PATCH',
          url: '/api/vulns/vuln-1',
          path: '/api/vulns/vuln-1',
          params: { id: 'vuln-1' },
          ip: '127.0.0.1',
          headers: { 'user-agent': 'JestTest/1.0' },
          user: { id: 'u-seclead' },
          body: { status: 'CLOSED', password: 'should-be-redacted' },
        }),
        getResponse: () => ({ statusCode: 200 }),
      }),
    };

    const obs = await interceptor.intercept(ctx, {
      handle: () =>
        of({
          id: 'vuln-1',
          status: 'CLOSED',
          accessToken: 'secret-jwt-should-be-redacted',
        }),
    });

    await lastValueFrom(obs);
    // Wait microtask for async audit persistence
    await new Promise((r) => setImmediate(r));

    expect(createdLogs).toHaveLength(1);
    expect(createdLogs[0].actorId).toBe('u-seclead');
    expect(createdLogs[0].entityType).toBe('VULNS');
    expect(createdLogs[0].entityId).toBe('vuln-1');
    expect(createdLogs[0].oldValue).toEqual({ id: 'vuln-1', status: 'OPEN' });
    expect(createdLogs[0].newValue.accessToken).toBe('[REDACTED]');
  });
});
