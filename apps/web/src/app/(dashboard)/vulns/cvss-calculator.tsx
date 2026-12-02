'use client';

import React, { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  computeCvss31Client,
  CvssMetricState,
  parseCvssVectorSafe,
  severityBadgeClass,
  VulnSeverity,
} from './vuln-types';

interface MetricGroupConfig<K extends keyof CvssMetricState> {
  key: K;
  label: string;
  options: Array<{ value: CvssMetricState[K]; label: string; hint: string }>;
}

const EXPLOITABILITY_GROUPS: Array<MetricGroupConfig<any>> = [
  {
    key: 'AV',
    label: 'Attack Vector (AV)',
    options: [
      { value: 'N', label: 'Network (N)', hint: 'Remotely exploitable' },
      { value: 'A', label: 'Adjacent (A)', hint: 'Shared L2/LAN' },
      { value: 'L', label: 'Local (L)', hint: 'Local shell/file' },
      { value: 'P', label: 'Physical (P)', hint: 'Hardware touch' },
    ],
  },
  {
    key: 'AC',
    label: 'Attack Complexity (AC)',
    options: [
      { value: 'L', label: 'Low (L)', hint: 'Repeatable conditions' },
      { value: 'H', label: 'High (H)', hint: 'Race/special conditions' },
    ],
  },
  {
    key: 'PR',
    label: 'Privileges Required (PR)',
    options: [
      { value: 'N', label: 'None (N)', hint: 'Unauthenticated' },
      { value: 'L', label: 'Low (L)', hint: 'Standard user' },
      { value: 'H', label: 'High (H)', hint: 'Admin privileges' },
    ],
  },
  {
    key: 'UI',
    label: 'User Interaction (UI)',
    options: [
      { value: 'N', label: 'None (N)', hint: 'Zero-click' },
      { value: 'R', label: 'Required (R)', hint: 'Victim action needed' },
    ],
  },
];

const IMPACT_GROUPS: Array<MetricGroupConfig<any>> = [
  {
    key: 'S',
    label: 'Scope (S)',
    options: [
      { value: 'U', label: 'Unchanged (U)', hint: 'Same security authority' },
      { value: 'C', label: 'Changed (C)', hint: 'Cross-boundary impact' },
    ],
  },
  {
    key: 'C',
    label: 'Confidentiality (C)',
    options: [
      { value: 'N', label: 'None (N)', hint: 'No disclosure' },
      { value: 'L', label: 'Low (L)', hint: 'Partial data leak' },
      { value: 'H', label: 'High (H)', hint: 'Total data compromise' },
    ],
  },
  {
    key: 'I',
    label: 'Integrity (I)',
    options: [
      { value: 'N', label: 'None (N)', hint: 'No modification' },
      { value: 'L', label: 'Low (L)', hint: 'Limited tampering' },
      { value: 'H', label: 'High (H)', hint: 'Arbitrary modification' },
    ],
  },
  {
    key: 'A',
    label: 'Availability (A)',
    options: [
      { value: 'N', label: 'None (N)', hint: 'No disruption' },
      { value: 'L', label: 'Low (L)', hint: 'Degraded performance' },
      { value: 'H', label: 'High (H)', hint: 'Complete DoS' },
    ],
  },
];

interface CvssCalculatorProps {
  initialVector?: string | null;
  onChange: (result: {
    vector: string;
    score: number;
    severity: VulnSeverity;
    defaultSlaDays: number | null;
  }) => void;
}

export function CvssCalculator({ initialVector, onChange }: CvssCalculatorProps) {
  const [metrics, setMetrics] = useState<CvssMetricState>(() =>
    parseCvssVectorSafe(initialVector),
  );

  useEffect(() => {
    if (initialVector) {
      setMetrics(parseCvssVectorSafe(initialVector));
    }
  }, [initialVector]);

  const computed = computeCvss31Client(metrics);

  const handleSelect = <K extends keyof CvssMetricState>(
    key: K,
    val: CvssMetricState[K],
  ) => {
    const next = { ...metrics, [key]: val };
    setMetrics(next);
    const res = computeCvss31Client(next);
    onChange({
      vector: res.vector,
      score: res.score,
      severity: res.severity,
      defaultSlaDays: res.defaultSlaDays,
    });
  };

  return (
    <div className="space-y-4 rounded-xl border bg-muted/25 p-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold">
            Interactive CVSS v3.1 Base Score Calculator
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge className={cn('text-xs font-bold', severityBadgeClass(computed.severity))}>
            {computed.score.toFixed(1)} • {computed.severity}
          </Badge>
          <span className="text-xs text-muted-foreground">
            Impact {computed.impactSubScore} / Exploitability {computed.exploitabilitySubScore}
            {computed.defaultSlaDays ? ` • Default SLA +${computed.defaultSlaDays}d` : ''}
          </span>
        </div>
      </div>

      <div className="rounded-md border bg-background px-3 py-1.5 font-mono text-xs text-foreground">
        {computed.vector}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Exploitability Metrics
          </p>
          {EXPLOITABILITY_GROUPS.map((group) => (
            <div key={group.key} className="space-y-1">
              <span className="text-xs font-medium text-foreground">{group.label}</span>
              <div className="flex flex-wrap gap-1.5">
                {group.options.map((opt) => {
                  const active = metrics[group.key as keyof CvssMetricState] === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      title={opt.hint}
                      onClick={() => handleSelect(group.key as keyof CvssMetricState, opt.value)}
                      className={cn(
                        'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                        active
                          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                          : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground',
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Scope & Impact Metrics
          </p>
          {IMPACT_GROUPS.map((group) => (
            <div key={group.key} className="space-y-1">
              <span className="text-xs font-medium text-foreground">{group.label}</span>
              <div className="flex flex-wrap gap-1.5">
                {group.options.map((opt) => {
                  const active = metrics[group.key as keyof CvssMetricState] === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      title={opt.hint}
                      onClick={() => handleSelect(group.key as keyof CvssMetricState, opt.value)}
                      className={cn(
                        'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                        active
                          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                          : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground',
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
