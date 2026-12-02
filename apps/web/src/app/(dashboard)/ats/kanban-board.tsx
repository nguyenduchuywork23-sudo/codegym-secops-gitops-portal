'use client';

import React, { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  FileText,
  GripVertical,
  Mail,
  Star,
  UserCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  AtsCandidateListItem,
  CandidateStage,
  OfferStatus,
  PIPELINE_STAGES,
} from './types';

interface KanbanBoardProps {
  candidates: AtsCandidateListItem[];
  canWrite: boolean;
  onSelectCandidate: (candidateId: string) => void;
  onMoveStage: (candidateId: string, nextStage: CandidateStage) => Promise<void>;
}

function renderOfferBadge(status: OfferStatus) {
  switch (status) {
    case 'APPROVED':
    case 'ACCEPTED':
      return <Badge variant="success">Offer: {status}</Badge>;
    case 'PENDING_APPROVAL':
      return <Badge variant="warning">Offer: PENDING</Badge>;
    case 'REJECTED':
    case 'DECLINED':
      return <Badge variant="destructive">Offer: {status}</Badge>;
    default:
      return <Badge variant="outline">Offer: {status}</Badge>;
  }
}

export function KanbanBoard({
  candidates,
  canWrite,
  onSelectCandidate,
  onMoveStage,
}: KanbanBoardProps) {
  const [draggedCandidateId, setDraggedCandidateId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<CandidateStage | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);

  const groupedByStage = React.useMemo(() => {
    const map: Record<CandidateStage, AtsCandidateListItem[]> = {
      APPLIED: [],
      SCREENING: [],
      INTERVIEW: [],
      OFFER_PENDING: [],
      OFFER: [],
      OFFERED: [],
      HIRED: [],
      REJECTED: [],
    };
    for (const c of candidates) {
      if (map[c.stage]) {
        map[c.stage].push(c);
      }
    }
    return map;
  }, [candidates]);

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, candidateId: string) => {
    if (!canWrite) return;
    setDraggedCandidateId(candidateId);
    e.dataTransfer.setData('text/plain', candidateId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEnd = () => {
    setDraggedCandidateId(null);
    setDragOverStage(null);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, stage: CandidateStage) => {
    if (!canWrite) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverStage !== stage) {
      setDragOverStage(stage);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>, targetStage: CandidateStage) => {
    e.preventDefault();
    setDragOverStage(null);
    if (!canWrite) return;

    const droppedId = e.dataTransfer.getData('text/plain') || draggedCandidateId;
    setDraggedCandidateId(null);
    if (!droppedId) return;

    const targetCandidate = candidates.find((c) => c.id === droppedId);
    if (!targetCandidate || targetCandidate.stage === targetStage) return;

    setMovingId(droppedId);
    try {
      await onMoveStage(droppedId, targetStage);
    } finally {
      setMovingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {PIPELINE_STAGES.map((stageMeta) => {
        const items = groupedByStage[stageMeta.key];
        const isOver = dragOverStage === stageMeta.key;

        return (
          <div
            key={stageMeta.key}
            data-testid={`kanban-column-${stageMeta.key}`}
            onDragOver={(e) => handleDragOver(e, stageMeta.key)}
            onDragLeave={() => {
              if (dragOverStage === stageMeta.key) setDragOverStage(null);
            }}
            onDrop={(e) => void handleDrop(e, stageMeta.key)}
            className={`flex min-h-[460px] flex-col rounded-xl border border-t-4 bg-muted/30 transition-all ${
              stageMeta.accentBorder
            } ${isOver ? 'ring-2 ring-primary bg-primary/5' : ''}`}
          >
            {/* Column Header */}
            <div
              data-testid={`kanban-header-${stageMeta.key}`}
              className="flex items-center justify-between border-b bg-card/70 px-3.5 py-3 rounded-t-lg"
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tracking-tight">{stageMeta.label}</span>
              </div>
              <span
                className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full border px-1.5 text-xs font-semibold ${stageMeta.badgeClass}`}
              >
                {items.length}
              </span>
            </div>

            {/* Cards Stack */}
            <div className="flex-1 space-y-2.5 p-2.5">
              {items.length === 0 ? (
                <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-border/70 px-3 text-center text-xs text-muted-foreground">
                  {canWrite ? 'Drop candidates here' : 'No candidates'}
                </div>
              ) : (
                items.map((cand) => {
                  const isDragging = draggedCandidateId === cand.id;
                  const isBusy = movingId === cand.id;

                  return (
                    <div
                      key={cand.id}
                      draggable={canWrite && !isBusy}
                      onDragStart={(e) => handleDragStart(e, cand.id)}
                      onDragEnd={handleDragEnd}
                      onClick={() => onSelectCandidate(cand.id)}
                      className={`group cursor-pointer rounded-lg border bg-card p-3 shadow-sm transition-all hover:border-primary/50 hover:shadow-md ${
                        isDragging ? 'opacity-40 scale-95' : ''
                      } ${isBusy ? 'opacity-60 pointer-events-none' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                              {cand.fullName}
                            </p>
                            {cand.onboardedUserId && (
                              <span title="Onboarded Internal User">
                                <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                            <Mail className="h-3 w-3 shrink-0" />
                            <span className="truncate">{cand.email}</span>
                          </p>
                        </div>

                        {canWrite && (
                          <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground/50 group-hover:text-muted-foreground" />
                        )}
                      </div>

                      {/* Job Code & Source */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-medium text-secondary-foreground">
                          {cand.job.code}
                        </span>
                        {cand.source && (
                          <span className="rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            {cand.source}
                          </span>
                        )}
                      </div>

                      {/* Metrics & File Indicators */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[11px] text-muted-foreground">
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex items-center gap-1" title="Interviews">
                            <Calendar className="h-3 w-3" />
                            {cand._count.interviews}
                          </span>

                          {cand.averageScore !== null && (
                            <span
                              className="inline-flex items-center gap-0.5 font-medium text-amber-600 dark:text-amber-400"
                              title="Average Scorecard Rating"
                            >
                              <Star className="h-3 w-3 fill-current" />
                              {cand.averageScore.toFixed(1)}
                            </span>
                          )}

                          {cand.resumeFileId && (
                            <span
                              className="inline-flex items-center gap-0.5 text-primary"
                              title={`CV: ${cand.resumeFile?.originalName || 'Attached'}`}
                            >
                              <FileText className="h-3 w-3" />
                              CV
                            </span>
                          )}
                        </div>

                        {cand.onboardedUserId && (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            IAM Active
                          </span>
                        )}
                      </div>

                      {/* Offer Status Badge if present */}
                      {cand.latestOffer && (
                        <div className="mt-2 flex items-center justify-between">
                          {renderOfferBadge(cand.latestOffer.status)}
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {cand.latestOffer.currency}{' '}
                            {cand.latestOffer.baseSalary.toLocaleString()}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
