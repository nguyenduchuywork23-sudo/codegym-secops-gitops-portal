export * from './eng-types';

import {
  GiteaBranchItem,
  GiteaCommitItem,
  GiteaTreeEntry,
  languageColorDot,
} from './eng-types';

export type RepoBranchItem = GiteaBranchItem;
export type RepoCommitItem = GiteaCommitItem;
export type RepoTreeEntry = GiteaTreeEntry;

export function languageColorClass(lang: string): string {
  return languageColorDot(lang);
}
