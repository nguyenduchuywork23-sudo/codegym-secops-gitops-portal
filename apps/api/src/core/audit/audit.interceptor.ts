import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import {
  AUDIT_ACTION_KEY,
  AUDIT_ENTITY_KEY,
} from '../common/decorators/audit-entity.decorator';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from './audit.service';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
    private readonly prisma: PrismaService,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const method = (req.method ?? '').toUpperCase();

    if (!MUTATING_METHODS.has(method)) {
      return next.handle();
    }

    const entityType =
      this.reflector.getAllAndOverride<string | undefined>(AUDIT_ENTITY_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? this.inferEntityType(req.path ?? req.url ?? '');

    const explicitAction = this.reflector.getAllAndOverride<string | undefined>(
      AUDIT_ACTION_KEY,
      [context.getHandler(), context.getClass()],
    );

    const paramId = this.extractTargetId(req.params);
    let capturedOldValue = req.auditOldValue ?? null;

    if (!capturedOldValue && paramId && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      capturedOldValue = await this.tryFetchPreviousSnapshot(entityType, paramId);
    }

    const forwarded = req.headers?.['x-forwarded-for'];
    const ip =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]?.trim()) ||
      req.ip ||
      req.socket?.remoteAddress ||
      null;

    return next.handle().pipe(
      tap({
        next: (responseBody) => {
          const actorId = req.user?.id ?? responseBody?.user?.id ?? null;
          const entityId =
            req.auditEntityId ??
            paramId ??
            responseBody?.id ??
            responseBody?.file?.id ??
            responseBody?.request?.id ??
            null;

          const action =
            explicitAction ?? `${method} ${(req.route?.path || req.path || req.url || '').split('?')[0]}`;

          const oldValue = req.auditOldValue ?? capturedOldValue;
          const newValue =
            req.auditNewValue ??
            (method === 'DELETE' ? responseBody ?? { deleted: true } : responseBody ?? req.body);

          void this.auditService.log({
            actorId,
            departmentId: req.user?.primaryDepartmentId ?? null,
            ip,
            userAgent: req.headers?.['user-agent'] ?? null,
            method,
            path: (req.originalUrl || req.url || '').split('?')[0],
            action,
            entityType: entityType.toUpperCase(),
            entityId: entityId ? String(entityId) : null,
            statusCode: res?.statusCode ?? 200,
            oldValue,
            newValue,
          });
        },
      }),
    );
  }

  private extractTargetId(params?: Record<string, string>): string | null {
    if (!params) return null;
    const keys = [
      'id',
      'sessionId',
      'userId',
      'fileId',
      'requestId',
      'projectId',
      'documentId',
      'folderId',
      'candidateId',
      'jobId',
    ];
    for (const k of keys) {
      if (params[k]) return params[k];
    }
    return null;
  }

  private inferEntityType(path: string): string {
    const clean = path.replace(/^\/api\//, '').split('/')[0] || 'SYSTEM';
    return clean.replace(/[^a-zA-Z0-9_]/g, '_').toUpperCase();
  }

  private async tryFetchPreviousSnapshot(entityType: string, id: string): Promise<any> {
    try {
      switch (entityType.toUpperCase()) {
        case 'USER':
          return await this.prisma.user.findUnique({ where: { id } });
        case 'ROLE':
          return await this.prisma.role.findUnique({ where: { id } });
        case 'SESSION':
          return await this.prisma.session.findUnique({ where: { id } });
        case 'APPROVAL_REQUEST':
        case 'APPROVAL':
          return await this.prisma.approvalRequest.findUnique({ where: { id } });
        case 'FILE':
        case 'STORAGE':
          return await this.prisma.storedFile.findUnique({ where: { id } });
        case 'PROJECT':
        case 'VULN_PROJECT':
          return await this.prisma.vulnProject.findUnique({ where: { id } });
        case 'VULNERABILITY':
        case 'VULNS':
          return await this.prisma.vulnerability.findUnique({ where: { id } });
        case 'DOCUMENT':
          return await this.prisma.dmsDocument.findUnique({ where: { id } });
        case 'FOLDER':
          return await this.prisma.dmsFolder.findUnique({ where: { id } });
        case 'CANDIDATE':
          return await this.prisma.atsCandidate.findUnique({ where: { id } });
        case 'JOB':
          return await this.prisma.atsJob.findUnique({ where: { id } });
        default:
          return null;
      }
    } catch {
      return null;
    }
  }
}
