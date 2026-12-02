'use client';

import React, { useState } from 'react';
import { Columns2, FileDiff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ParsedFileDiff } from '../eng-types';

interface DiffViewerProps {
  parsedFiles: ParsedFileDiff[];
  rawDiff: string;
  onSelectInlineComment?: (filePath: string, lineNumber: number) => void;
}

export function DiffViewer({
  parsedFiles,
  rawDiff,
  onSelectInlineComment,
}: DiffViewerProps) {
  const [mode, setMode] = useState<'unified' | 'split'>('split');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">
            {parsedFiles.length} changed file(s)
          </span>
          {onSelectInlineComment && (
            <span className="ml-2">
              · Click any diff line to attach an inline file:line review comment
            </span>
          )}
        </div>

        <div className="inline-flex rounded-md border p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('unified')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors',
              mode === 'unified'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <FileDiff className="h-3.5 w-3.5" />
            Unified Diff
          </button>
          <button
            type="button"
            onClick={() => setMode('split')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors',
              mode === 'split'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Columns2 className="h-3.5 w-3.5" />
            Split Side-by-Side
          </button>
        </div>
      </div>

      {parsedFiles.length === 0 ? (
        <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs text-slate-200">
          {rawDiff || 'No file diff hunks returned from Gitea.'}
        </pre>
      ) : (
        parsedFiles.map((file) => (
          <div key={file.filePath} className="overflow-hidden rounded-lg border">
            <div className="flex items-center justify-between border-b bg-muted/50 px-3 py-2 font-mono text-xs">
              <span className="font-semibold">{file.filePath}</span>
              <span className="space-x-2">
                <span className="font-semibold text-emerald-600">
                  +{file.additions}
                </span>
                <span className="font-semibold text-rose-600">
                  -{file.deletions}
                </span>
              </span>
            </div>

            {mode === 'unified' ? (
              <div className="overflow-x-auto bg-slate-950 font-mono text-xs text-slate-100">
                <table className="w-full border-collapse">
                  <tbody>
                    {file.unifiedLines.map((ln, idx) => (
                      <tr
                        key={idx}
                        onClick={() => {
                          const targetLine = ln.newLine ?? ln.oldLine;
                          if (targetLine && onSelectInlineComment) {
                            onSelectInlineComment(file.filePath, targetLine);
                          }
                        }}
                        className={cn(
                          onSelectInlineComment && 'cursor-pointer',
                          ln.type === 'hunk' && 'bg-sky-950/60 text-sky-300',
                          ln.type === 'add' &&
                            'bg-emerald-950/65 text-emerald-200',
                          ln.type === 'del' && 'bg-rose-950/65 text-rose-200',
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
            ) : (
              <div className="overflow-x-auto bg-slate-950 font-mono text-xs text-slate-100">
                <table className="w-full table-fixed border-collapse">
                  <tbody>
                    {file.splitRows.map((row, idx) =>
                      row.isHunkHeader ? (
                        <tr key={idx} className="bg-sky-950/60 text-sky-300">
                          <td colSpan={4} className="px-3 py-1 text-[11px]">
                            {row.hunkHeader}
                          </td>
                        </tr>
                      ) : (
                        <tr key={idx} className="border-b border-slate-900/70">
                          <td className="w-10 select-none border-r border-slate-800 px-2 py-0.5 text-right text-[10px] text-slate-500">
                            {row.leftLine ?? ''}
                          </td>
                          <td
                            onClick={() => {
                              if (row.leftLine && onSelectInlineComment) {
                                onSelectInlineComment(file.filePath, row.leftLine);
                              }
                            }}
                            className={cn(
                              'w-1/2 overflow-x-auto whitespace-pre border-r border-slate-800 px-2.5 py-0.5',
                              onSelectInlineComment && 'cursor-pointer',
                              row.leftType === 'del' &&
                                'bg-rose-950/65 text-rose-200',
                              row.leftType === 'empty' && 'bg-slate-900/50',
                            )}
                          >
                            {row.leftType === 'del'
                              ? `-${row.leftContent}`
                              : row.leftContent}
                          </td>
                          <td className="w-10 select-none border-r border-slate-800 px-2 py-0.5 text-right text-[10px] text-slate-500">
                            {row.rightLine ?? ''}
                          </td>
                          <td
                            onClick={() => {
                              if (row.rightLine && onSelectInlineComment) {
                                onSelectInlineComment(
                                  file.filePath,
                                  row.rightLine,
                                );
                              }
                            }}
                            className={cn(
                              'w-1/2 overflow-x-auto whitespace-pre px-2.5 py-0.5',
                              onSelectInlineComment && 'cursor-pointer',
                              row.rightType === 'add' &&
                                'bg-emerald-950/65 text-emerald-200',
                              row.rightType === 'empty' && 'bg-slate-900/50',
                            )}
                          >
                            {row.rightType === 'add'
                              ? `+${row.rightContent}`
                              : row.rightContent}
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
