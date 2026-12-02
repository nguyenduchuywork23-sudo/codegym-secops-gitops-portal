'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Edit3,
  FileCode2,
  Folder,
  FolderOpen,
  GitBranch,
  GitCommit,
  GitPullRequest,
  History,
  Loader2,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  buildNestedFileTree,
  CommitDiffResponse,
  FileTreeNode,
  GiteaCommitItem,
  pipelineBadgeVariant,
  RepoBlobResponse,
  RepoOverviewResponse,
  shortSha,
} from '../../../eng-types';

const CODE_KEYWORDS = new Set([
  'import',
  'from',
  'export',
  'default',
  'class',
  'interface',
  'type',
  'enum',
  'function',
  'async',
  'await',
  'return',
  'const',
  'let',
  'var',
  'if',
  'else',
  'for',
  'while',
  'try',
  'catch',
  'throw',
  'new',
  'private',
  'public',
  'readonly',
  'true',
  'false',
  'null',
  'undefined',
]);

function renderSyntaxHighlightedLine(line: string): React.ReactNode {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//') || trimmed.startsWith('#')) {
    return <span className="text-slate-400 italic">{line}</span>;
  }
  if (trimmed.startsWith('@')) {
    return <span className="text-amber-300 font-medium">{line}</span>;
  }

  const tokens = line.split(/(\s+|[(){}[\].,;:<>=+*/'"`-])/g);
  let inSingle = false;
  let inDouble = false;

  return tokens.map((tok, idx) => {
    if (!tok) return null;
    if (tok === "'" && !inDouble) {
      inSingle = !inSingle;
      return (
        <span key={idx} className="text-emerald-300">
          {tok}
        </span>
      );
    }
    if (tok === '"' && !inSingle) {
      inDouble = !inDouble;
      return (
        <span key={idx} className="text-emerald-300">
          {tok}
        </span>
      );
    }
    if (inSingle || inDouble) {
      return (
        <span key={idx} className="text-emerald-300">
          {tok}
        </span>
      );
    }
    if (CODE_KEYWORDS.has(tok)) {
      return (
        <span key={idx} className="text-sky-400 font-semibold">
          {tok}
        </span>
      );
    }
    if (/^\d+$/.test(tok)) {
      return (
        <span key={idx} className="text-purple-300">
          {tok}
        </span>
      );
    }
    return <span key={idx}>{tok}</span>;
  });
}

function FileTreeBranch({
  nodes,
  depth,
  selectedPath,
  expandedDirs,
  onToggleDir,
  onSelectFile,
}: {
  nodes: FileTreeNode[];
  depth: number;
  selectedPath: string | null;
  expandedDirs: Set<string>;
  onToggleDir: (dirPath: string) => void;
  onSelectFile: (filePath: string) => void;
}) {
  return (
    <ul className="space-y-0.5">
      {nodes.map((node) => {
        const isDir = node.type === 'tree';
        const isExpanded = expandedDirs.has(node.path);
        const isSelected = !isDir && selectedPath === node.path;

        return (
          <li key={node.path}>
            <button
              type="button"
              onClick={() =>
                isDir ? onToggleDir(node.path) : onSelectFile(node.path)
              }
              style={{ paddingLeft: `${depth * 14 + 8}px` }}
              className={cn(
                'flex w-full items-center gap-1.5 rounded-md py-1.5 pr-2 text-left text-xs transition-colors',
                isSelected
                  ? 'bg-primary/15 font-semibold text-primary'
                  : 'text-foreground/85 hover:bg-muted',
              )}
            >
              {isDir ? (
                <>
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  )}
                  {isExpanded ? (
                    <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  ) : (
                    <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  )}
                </>
              ) : (
                <>
                  <span className="w-3.5 shrink-0" />
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                </>
              )}
              <span className="truncate">{node.name}</span>
            </button>
            {isDir && isExpanded && node.children.length > 0 && (
              <FileTreeBranch
                nodes={node.children}
                depth={depth + 1}
                selectedPath={selectedPath}
                expandedDirs={expandedDirs}
                onToggleDir={onToggleDir}
                onSelectFile={onSelectFile}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function EngRepoCodeBrowserPage({
  params,
}: {
  params: { repo: string };
}) {
  const repoSlug = decodeURIComponent(params.repo);
  const { hasPermission } = useAuth();
  const canWriteGit = hasPermission('git:write');

  const [overview, setOverview] = useState<RepoOverviewResponse | null>(null);
  const [activeRef, setActiveRef] = useState<string>('main');
  const [activeTab, setActiveTab] = useState<'files' | 'commits'>('files');

  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [blob, setBlob] = useState<RepoBlobResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set());
  const [copiedCode, setCopiedCode] = useState(false);

  // Commits tab & Unified Diff modal
  const [commits, setCommits] = useState<GiteaCommitItem[]>([]);
  const [loadingCommits, setLoadingCommits] = useState(false);
  const [diffModalCommit, setDiffModalCommit] = useState<CommitDiffResponse | null>(null);
  const [loadingCommitDiff, setLoadingCommitDiff] = useState(false);

  // Commit File / New Branch modal
  const [commitModalOpen, setCommitModalOpen] = useState(false);
  const [commitFilePath, setCommitFilePath] = useState('');
  const [commitContent, setCommitContent] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [commitNewBranch, setCommitNewBranch] = useState('');
  const [submittingCommit, setSubmittingCommit] = useState(false);
  const [commitError, setCommitError] = useState<string | null>(null);

  const loadBlob = useCallback(
    async (filePath: string, ref: string) => {
      setLoadingBlob(true);
      try {
        const q = new URLSearchParams({ path: filePath, ref });
        const data = await apiFetch<RepoBlobResponse>(
          `/eng/repos/${encodeURIComponent(repoSlug)}/blob?${q.toString()}`,
        );
        setBlob(data);
        setSelectedPath(filePath);
      } catch (err: any) {
        setError(err?.message || `Failed to load file "${filePath}".`);
      } finally {
        setLoadingBlob(false);
      }
    },
    [repoSlug],
  );

  const loadOverview = useCallback(
    async (refOverride?: string) => {
      setLoadingOverview(true);
      setError(null);
      try {
        const q = refOverride ? `?ref=${encodeURIComponent(refOverride)}` : '';
        const data = await apiFetch<RepoOverviewResponse>(
          `/eng/repos/${encodeURIComponent(repoSlug)}/overview${q}`,
        );
        setOverview(data);
        setActiveRef(data.activeRef);
        setCommits(data.recentCommits || []);

        // Auto-expand all top-level and 2nd-level directories
        const dirs = new Set<string>();
        for (const entry of data.tree.entries) {
          if (entry.type === 'tree') {
            dirs.add(entry.path);
          }
        }
        setExpandedDirs(dirs);

        const blobs = data.tree.entries.filter((e) => e.type === 'blob');
        if (blobs.length > 0) {
          const preferred =
            blobs.find((b) => b.path.endsWith('.ts') || b.path.endsWith('.tsx')) ||
            blobs.find((b) => /^readme\.md$/i.test(b.path)) ||
            blobs[0]!;
          await loadBlob(preferred.path, data.activeRef);
        } else {
          setBlob(null);
          setSelectedPath(null);
        }
      } catch (err: any) {
        setError(err?.message || 'Failed to load repository overview from Gitea.');
      } finally {
        setLoadingOverview(false);
      }
    },
    [repoSlug, loadBlob],
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const loadFullCommits = useCallback(async () => {
    setLoadingCommits(true);
    try {
      const res = await apiFetch<{ commits: GiteaCommitItem[] }>(
        `/eng/repos/${encodeURIComponent(repoSlug)}/commits?sha=${encodeURIComponent(activeRef)}&limit=30`,
      );
      setCommits(res.commits || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load commit history.');
    } finally {
      setLoadingCommits(false);
    }
  }, [repoSlug, activeRef]);

  const handleOpenCommitDiff = async (sha: string) => {
    setLoadingCommitDiff(true);
    try {
      const data = await apiFetch<CommitDiffResponse>(
        `/eng/repos/${encodeURIComponent(repoSlug)}/commits/${encodeURIComponent(sha)}/diff`,
      );
      setDiffModalCommit(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load commit diff.');
    } finally {
      setLoadingCommitDiff(false);
    }
  };

  const nestedTree = useMemo(
    () => buildNestedFileTree(overview?.tree.entries || []),
    [overview],
  );

  const toggleDir = (dirPath: string) => {
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) next.delete(dirPath);
      else next.add(dirPath);
      return next;
    });
  };

  const openCommitEditor = (mode: 'edit' | 'new') => {
    setCommitError(null);
    if (mode === 'edit' && blob) {
      setCommitFilePath(blob.path);
      setCommitContent(blob.content);
      setCommitMessage(`feat(${repoSlug}): update ${blob.name}`);
    } else {
      setCommitFilePath('src/security-policy.check.ts');
      setCommitContent(
        `// Security verification module\nexport function verifyTenantScope(actorTenantId: string, resourceTenantId: string): boolean {\n  return actorTenantId === resourceTenantId;\n}\n`,
      );
      setCommitMessage(`feat(${repoSlug}): add tenant scope guard helper`);
    }
    setCommitNewBranch('');
    setCommitModalOpen(true);
  };

  const handleCommitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitFilePath.trim() || !commitMessage.trim()) return;
    setSubmittingCommit(true);
    setCommitError(null);
    try {
      const res = await apiFetch<{ commitSha: string | null; branch: string }>(
        `/eng/repos/${encodeURIComponent(repoSlug)}/commits`,
        {
          method: 'POST',
          body: JSON.stringify({
            branch: activeRef,
            newBranch: commitNewBranch.trim() || undefined,
            message: commitMessage.trim(),
            files: [
              {
                path: commitFilePath.trim(),
                content: commitContent,
              },
            ],
          }),
        },
      );
      setCommitModalOpen(false);
      await loadOverview(res.branch || activeRef);
      await loadBlob(commitFilePath.trim(), res.branch || activeRef);
    } catch (err: any) {
      setCommitError(err?.message || 'Failed to commit file to Gitea.');
    } finally {
      setSubmittingCommit(false);
    }
  };

  const codeLines = useMemo(
    () => (blob ? blob.content.split(/\r?\n/) : []),
    [blob],
  );

  return (
    <div className="space-y-5">
      {/* Breadcrumb & Sub-Navigation */}
      <div className="flex flex-col gap-3 border-b pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Link href="/ws/eng/repos" className="font-medium text-primary hover:underline">
              ENG-PROD Repositories
            </Link>
            <span>/</span>
            <span className="font-mono font-semibold text-foreground">
              {overview?.repository.fullName || `eng-prod/${repoSlug}`}
            </span>
            {overview?.repository.latestBuildStatus && (
              <Badge variant={pipelineBadgeVariant(overview.repository.latestBuildStatus)}>
                CI: {overview.repository.latestBuildStatus}
              </Badge>
            )}
            {overview?.securityGate && (
              <Badge variant={overview.securityGate.blocked ? 'destructive' : 'success'}>
                {overview.securityGate.blocked ? (
                  <>
                    <ShieldAlert className="mr-1 h-3 w-3" />
                    Gate Blocked
                  </>
                ) : (
                  <>
                    <ShieldCheck className="mr-1 h-3 w-3" />
                    Gate Passed
                  </>
                )}
              </Badge>
            )}
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            {overview?.repository.name || repoSlug}
          </h1>
          <p className="text-xs text-muted-foreground">
            {overview?.repository.description ||
              'Live Gitea source tree, syntax-highlighted code viewer, and branch/commit inspector.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="default" size="sm" asChild>
            <Link href={`/ws/eng/repos/${encodeURIComponent(repoSlug)}/code`}>
              <Code2 className="h-4 w-4" />
              Code
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/ws/eng/repos/${encodeURIComponent(repoSlug)}/pulls`}>
              <GitPullRequest className="h-4 w-4" />
              Pull Requests ({overview?.repository.openPrCount ?? 0})
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/ws/eng/pipelines">
              <PlayCircle className="h-4 w-4" />
              Pipelines
            </Link>
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Gitea Source Browser Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Branch Selector + Files/Commits Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-xs">
            <GitBranch className="h-3.5 w-3.5 text-primary" />
            <span className="text-muted-foreground">Branch:</span>
            <select
              aria-label="Select Git branch"
              value={activeRef}
              onChange={(e) => {
                const nextRef = e.target.value;
                setActiveRef(nextRef);
                loadOverview(nextRef);
              }}
              className="bg-transparent font-mono font-semibold focus:outline-none"
            >
              {(overview?.branches && overview.branches.length > 0
                ? overview.branches
                : [{ name: activeRef, commitSha: null, commitMessage: null, timestamp: null, protected: false }]
              ).map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex rounded-md border p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('files')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded px-3 py-1 font-medium',
                activeTab === 'files'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Code2 className="h-3.5 w-3.5" />
              Source Tree ({overview?.tree.entries.filter((e) => e.type === 'blob').length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('commits');
                loadFullCommits();
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded px-3 py-1 font-medium',
                activeTab === 'commits'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <History className="h-3.5 w-3.5" />
              Commits ({commits.length})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadOverview(activeRef)}
            disabled={loadingOverview}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loadingOverview && 'animate-spin')} />
            Sync Ref
          </Button>
          {canWriteGit && (
            <>
              {blob && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openCommitEditor('edit')}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit File
                </Button>
              )}
              <Button size="sm" onClick={() => openCommitEditor('new')}>
                <Plus className="h-3.5 w-3.5" />
                Commit File / New Branch
              </Button>
            </>
          )}
        </div>
      </div>

      {loadingOverview ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Fetching live Git tree from Gitea...
        </div>
      ) : activeTab === 'files' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Recursive Directory Tree Sidebar */}
          <Card className="lg:col-span-4 xl:col-span-3">
            <CardHeader className="border-b px-4 py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold">
                  Files ({activeRef})
                </CardTitle>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {shortSha(overview?.tree.commitSha)}
                </span>
              </div>
            </CardHeader>
            <CardContent className="max-h-[620px] overflow-y-auto p-2">
              {nestedTree.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">
                  Repository branch is empty.
                </p>
              ) : (
                <FileTreeBranch
                  nodes={nestedTree}
                  depth={0}
                  selectedPath={selectedPath}
                  expandedDirs={expandedDirs}
                  onToggleDir={toggleDir}
                  onSelectFile={(path) => loadBlob(path, activeRef)}
                />
              )}
            </CardContent>
          </Card>

          {/* Syntax-Highlighted Line-Numbered Code Viewer */}
          <div className="space-y-4 lg:col-span-8 xl:col-span-9">
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/30 px-4 py-2.5 space-y-0">
                <div className="flex items-center gap-2 min-w-0">
                  <FileCode2 className="h-4 w-4 shrink-0 text-primary" />
                  <span className="truncate font-mono text-xs font-semibold">
                    {blob?.path || selectedPath || 'Select a file'}
                  </span>
                  {blob && (
                    <span className="text-[11px] text-muted-foreground">
                      ({codeLines.length} lines · {blob.size} B · {shortSha(blob.sha)})
                    </span>
                  )}
                </div>

                {blob && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={async () => {
                      await navigator.clipboard.writeText(blob.content).catch(() => {});
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1500);
                    }}
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Raw
                      </>
                    )}
                  </Button>
                )}
              </CardHeader>

              <CardContent className="p-0">
                {loadingBlob ? (
                  <div className="flex items-center justify-center py-16 text-muted-foreground">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading file contents...
                  </div>
                ) : !blob ? (
                  <div className="py-14 text-center text-xs text-muted-foreground">
                    Select any file from the left tree to inspect source code.
                  </div>
                ) : (
                  <div className="max-h-[560px] overflow-auto bg-slate-950 text-slate-100 font-mono text-xs leading-5">
                    <table className="w-full border-collapse">
                      <tbody>
                        {codeLines.map((line, index) => (
                          <tr
                            key={index}
                            className="hover:bg-slate-900/90 transition-colors"
                          >
                            <td className="w-12 select-none border-r border-slate-800 px-3 py-0.5 text-right text-[11px] text-slate-500">
                              {index + 1}
                            </td>
                            <td className="whitespace-pre px-4 py-0.5">
                              {renderSyntaxHighlightedLine(line)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {overview?.readmeContent && (
              <Card>
                <CardHeader className="border-b px-4 py-2.5">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    README.md
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground/90">
                    {overview.readmeContent}
                  </pre>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      ) : (
        /* Commit History Tab */
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Commit History on <code className="font-mono">{activeRef}</code>
            </CardTitle>
            <CardDescription>
              Click any commit to inspect its live unified Git diff from Gitea.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingCommits ? (
              <div className="flex items-center justify-center py-12 text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading commit log...
              </div>
            ) : commits.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No commits found on this ref.
              </p>
            ) : (
              <div className="divide-y rounded-lg border">
                {commits.map((c) => {
                  const msg = c.commit?.message?.split('\n')[0] || 'Commit';
                  const authorName = c.commit?.author?.name || 'Engineer';
                  const commitDate = c.commit?.author?.date
                    ? new Date(c.commit.author.date).toLocaleString()
                    : '';

                  return (
                    <div
                      key={c.sha}
                      className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-muted/30"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{msg}</p>
                        <p className="text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">{authorName}</span>{' '}
                          committed {commitDate}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <code className="rounded border bg-muted px-2 py-1 font-mono text-xs font-semibold">
                          {shortSha(c.sha)}
                        </code>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={loadingCommitDiff}
                          onClick={() => handleOpenCommitDiff(c.sha)}
                        >
                          <GitCommit className="h-3.5 w-3.5" />
                          Unified Diff
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Commit Unified Diff Modal */}
      {diffModalCommit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded-xl border bg-background shadow-2xl">
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono">
                    {shortSha(diffModalCommit.sha)}
                  </Badge>
                  <h3 className="truncate text-sm font-semibold">
                    {diffModalCommit.message.split('\n')[0]}
                  </h3>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {diffModalCommit.author?.name} ({diffModalCommit.author?.email}) ·{' '}
                  {diffModalCommit.parsedFiles.length} file(s) changed
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDiffModalCommit(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {diffModalCommit.parsedFiles.length > 0 ? (
                diffModalCommit.parsedFiles.map((file) => (
                  <div key={file.filePath} className="overflow-hidden rounded-lg border">
                    <div className="flex items-center justify-between border-b bg-muted/50 px-3 py-2 text-xs font-mono">
                      <span className="font-semibold">{file.filePath}</span>
                      <span className="space-x-2">
                        <span className="text-emerald-600 font-semibold">
                          +{file.additions}
                        </span>
                        <span className="text-rose-600 font-semibold">
                          -{file.deletions}
                        </span>
                      </span>
                    </div>
                    <div className="overflow-x-auto bg-slate-950 font-mono text-xs text-slate-100">
                      <table className="w-full border-collapse">
                        <tbody>
                          {file.unifiedLines.map((ln, idx) => (
                            <tr
                              key={idx}
                              className={cn(
                                ln.type === 'hunk' && 'bg-sky-950/60 text-sky-300',
                                ln.type === 'add' && 'bg-emerald-950/60 text-emerald-200',
                                ln.type === 'del' && 'bg-rose-950/60 text-rose-200',
                              )}
                            >
                              <td className="w-10 select-none border-r border-slate-800 px-2 py-0.5 text-right text-[10px] text-slate-500">
                                {ln.oldLine ?? ''}
                              </td>
                              <td className="w-10 select-none border-r border-slate-800 px-2 py-0.5 text-right text-[10px] text-slate-500">
                                {ln.newLine ?? ''}
                              </td>
                              <td className="whitespace-pre px-3 py-0.5">
                                {ln.type === 'add'
                                  ? `+${ln.content}`
                                  : ln.type === 'del'
                                    ? `-${ln.content}`
                                    : ln.type === 'hunk'
                                      ? ln.content
                                      : ` ${ln.content}`}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))
              ) : (
                <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs text-slate-100">
                  {diffModalCommit.diff || 'No textual diff for this commit.'}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Commit File / New Branch Modal */}
      {commitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-2xl rounded-xl border bg-background p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">
                  Commit File to Gitea ({overview?.repository.fullName || repoSlug})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Writes directly to live Gitea and triggers CI pipeline + Security Gate evaluation.
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setCommitModalOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleCommitSubmit} className="mt-4 space-y-4">
              {commitError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{commitError}</AlertDescription>
                </Alert>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="commit-path">File Path *</Label>
                  <Input
                    id="commit-path"
                    required
                    value={commitFilePath}
                    onChange={(e) => setCommitFilePath(e.target.value)}
                    placeholder="src/invoices/invoices.controller.ts"
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="commit-new-branch">
                    Target New Branch (optional, base: <code className="font-mono">{activeRef}</code>)
                  </Label>
                  <Input
                    id="commit-new-branch"
                    value={commitNewBranch}
                    onChange={(e) => setCommitNewBranch(e.target.value)}
                    placeholder={`Leave blank to commit directly to ${activeRef}`}
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="commit-content">File Content</Label>
                <textarea
                  id="commit-content"
                  rows={10}
                  value={commitContent}
                  onChange={(e) => setCommitContent(e.target.value)}
                  className="w-full rounded-md border border-input bg-slate-950 p-3 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="commit-msg">Commit Message *</Label>
                <Input
                  id="commit-msg"
                  required
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  placeholder="feat(security): enforce strict input validation"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCommitModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submittingCommit}>
                  {submittingCommit && <Loader2 className="h-4 w-4 animate-spin" />}
                  Commit Changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
