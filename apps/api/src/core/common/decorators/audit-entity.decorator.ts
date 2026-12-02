import { SetMetadata } from '@nestjs/common';

export const AUDIT_ENTITY_KEY = 'auditEntityType';
export const AUDIT_ACTION_KEY = 'auditActionName';

export const AuditEntity = (entityType: string) => SetMetadata(AUDIT_ENTITY_KEY, entityType);
export const AuditAction = (action: string) => SetMetadata(AUDIT_ACTION_KEY, action);
