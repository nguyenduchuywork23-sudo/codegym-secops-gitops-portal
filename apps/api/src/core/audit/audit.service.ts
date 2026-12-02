import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

export interface CreateAuditLogInput {
  actorId?: string | null;
  departmentId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  method?: string | null;
  path?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  statusCode?: number | null;
  oldValue?: any;
  newValue?: any;
}

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'refreshtoken',
  'refresh_token',
  'refresh_token_hash',
  'refreshtokenhash',
  'accesstoken',
  'access_token',
  'temptoken',
  'temp_token',
  'totpsecret',
  'totp_secret',
  'secret',
  'totpbackupcodes',
  'totp_backup_codes',
  'backupcodes',
]);

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  sanitizePayload(value: unknown, depth = 0): any {
    if (value === null || value === undefined) return null;
    if (depth > 5) return '[Truncated]';
    if (value instanceof Date) return value.toISOString();
    if (Buffer.isBuffer(value)) return `[Buffer:${value.length}]`;
    if (Array.isArray(value)) {
      return value.slice(0, 50).map((item) => this.sanitizePayload(item, depth + 1));
    }
    if (typeof value === 'object') {
      const sanitized: Record<string, any> = {};
      for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
        if (SENSITIVE_KEYS.has(key.toLowerCase())) {
          sanitized[key] = '[REDACTED]';
        } else {
          sanitized[key] = this.sanitizePayload(val, depth + 1);
        }
      }
      return sanitized;
    }
    return value;
  }

  async log(input: CreateAuditLogInput) {
    try {
      return await this.prisma.auditLog.create({
        data: {
          actorId: input.actorId ?? null,
          ...(input.departmentId ? { departmentId: input.departmentId } : {}),
          ip: input.ip ?? null,
          userAgent: input.userAgent ?? null,
          method: input.method ?? null,
          path: input.path ?? null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId ?? null,
          statusCode: input.statusCode ?? null,
          oldValue: this.sanitizePayload(input.oldValue),
          newValue: this.sanitizePayload(input.newValue),
        },
      });
    } catch (error) {
      this.logger.warn(`Failed to persist audit log: ${(error as Error).message}`);
      return null;
    }
  }

  async listAuditLogs(params: {
    entityType?: string;
    actorId?: string;
    action?: string;
    limit?: number;
    offset?: number;
  }) {
    const parsedLimit = Number(params.limit);
    const parsedOffset = Number(params.offset);
    const take = Math.min(Math.max(Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.trunc(parsedLimit) : 50, 1), 200);
    const skip = Math.max(Number.isFinite(parsedOffset) && parsedOffset >= 0 ? Math.trunc(parsedOffset) : 0, 0);

    const where = {
      deletedAt: null,
      ...(params.entityType ? { entityType: params.entityType.toUpperCase() } : {}),
      ...(params.actorId ? { actorId: params.actorId } : {}),
      ...(params.action ? { action: { contains: params.action, mode: 'insensitive' as const } } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: {
          actor: {
            select: { id: true, email: true, fullName: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { items, total, limit: take, offset: skip };
  }
}
