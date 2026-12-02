import { AccessLevel } from '@prisma/client';

export const ResourceType = {
  PROJECT: 'PROJECT',
  VULNERABILITY: 'VULNERABILITY',
  DOCUMENT: 'DOCUMENT',
  FOLDER: 'FOLDER',
  CANDIDATE: 'CANDIDATE',
  JOB: 'JOB',
  FILE: 'FILE',
} as const;

export type ResourceTypeValue = (typeof ResourceType)[keyof typeof ResourceType] | string;

export const ACCESS_LEVEL_RANK: Record<AccessLevel, number> = {
  [AccessLevel.READ]: 1,
  [AccessLevel.WRITE]: 2,
  [AccessLevel.ADMIN]: 3,
};
