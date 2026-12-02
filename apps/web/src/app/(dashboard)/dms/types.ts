export type DocumentCategory =
  | 'POLICY'
  | 'REPORT'
  | 'CONTRACT'
  | 'NDA'
  | 'CV'
  | 'SOP'
  | 'OTHER';

export type DocumentStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'ARCHIVED';

export type AccessLevel = 'READ' | 'WRITE' | 'ADMIN';

export interface DmsFolderNode {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  path: string;
  department: string | null;
  isSystem: boolean;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  documentCount: number;
  children: DmsFolderNode[];
}

export interface DmsFolderFlat {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  path: string;
  department: string | null;
  isSystem: boolean;
  createdById: string;
  documentCount: number;
}

export interface DmsFoldersResponse {
  tree: DmsFolderNode[];
  folders: DmsFolderFlat[];
}

export interface DmsVersionSummary {
  id: string;
  versionNumber: number;
  versionLabel: string;
  changeLog?: string | null;
  contentMarkdown?: string | null;
  status: DocumentStatus;
  isOfficial: boolean;
  approvalRequestId?: string | null;
  publishedAt?: string | null;
  createdAt: string;
  uploadedBy?: {
    id: string;
    email: string;
    fullName: string;
  };
  fileVersion?: {
    id: string;
    versionNumber: number;
    sizeBytes: number;
    checksum: string;
    mimeType: string;
  } | null;
  approvalRequest?: {
    id: string;
    status: string;
    currentStep: number;
    totalSteps: number;
    logs?: Array<{
      id: string;
      step: number;
      action: string;
      comment?: string | null;
      createdAt: string;
      actor?: { id: string; email: string; fullName: string };
    }>;
  } | null;
}

export interface DmsDocumentItem {
  id: string;
  folderId: string | null;
  code: string;
  title: string;
  description: string | null;
  category: DocumentCategory;
  mimeType: string;
  status: DocumentStatus;
  currentVersionLabel: string;
  currentFileId: string | null;
  tags: string[];
  ownerId: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  folder?: {
    id: string;
    name: string;
    slug: string;
    path: string;
  } | null;
  owner?: {
    id: string;
    email: string;
    fullName: string;
    department?: string | null;
  } | null;
  versions?: DmsVersionSummary[];
}

export interface DmsAclEntry {
  id: string;
  resourceType: string;
  resourceId: string;
  userId: string;
  accessLevel: AccessLevel;
  expiresAt?: string | null;
  createdAt: string;
  user?: {
    id: string;
    email: string;
    fullName: string;
    department?: string | null;
  };
}

export interface DmsDocumentDetail extends DmsDocumentItem {
  downloadUrl: string | null;
  downloadMeta?: {
    fileId: string;
    fileName: string;
    mimeType: string;
    versionNumber: number;
    versionLabel: string;
    checksum: string;
    sizeBytes: number;
    downloadUrl: string;
  } | null;
  versions: DmsVersionSummary[];
  acls: DmsAclEntry[];
}

export interface DmsVersionDownloadPayload {
  fileId: string;
  fileName: string;
  mimeType: string;
  versionNumber: number;
  versionLabel: string;
  checksum: string;
  sizeBytes: number;
  downloadUrl: string;
  documentId: string;
  documentCode?: string;
  documentTitle: string;
  versionId: string;
  status: DocumentStatus;
  isOfficial: boolean;
  changeLog?: string | null;
  contentMarkdown?: string | null;
  createdAt: string;
  publishedAt?: string | null;
}

export interface DirectoryUserItem {
  id: string;
  email: string;
  fullName: string;
  department?: string | null;
  jobTitle?: string | null;
  roles?: string[];
}

export const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  'POLICY',
  'REPORT',
  'CONTRACT',
  'NDA',
  'CV',
  'SOP',
  'OTHER',
];

export const DOCUMENT_STATUSES: DocumentStatus[] = [
  'DRAFT',
  'PENDING_APPROVAL',
  'PUBLISHED',
  'REJECTED',
  'ARCHIVED',
];
