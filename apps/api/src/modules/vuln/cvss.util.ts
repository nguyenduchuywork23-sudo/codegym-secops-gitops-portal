import { BadRequestException } from '@nestjs/common';
import { VulnSeverity } from '@prisma/client';

export type CvssAV = 'N' | 'A' | 'L' | 'P';
export type CvssAC = 'L' | 'H';
export type CvssPR = 'N' | 'L' | 'H';
export type CvssUI = 'N' | 'R';
export type CvssS = 'U' | 'C';
export type CvssCIA = 'N' | 'L' | 'H';

export interface CvssMetrics {
  AV: CvssAV;
  AC: CvssAC;
  PR: CvssPR;
  UI: CvssUI;
  S: CvssS;
  C: CvssCIA;
  I: CvssCIA;
  A: CvssCIA;
}

export interface CvssCalculationResult {
  vector: string;
  score: number;
  severity: VulnSeverity;
  impactSubScore: number;
  exploitabilitySubScore: number;
  metrics: CvssMetrics;
}

const AV_WEIGHTS: Record<CvssAV, number> = {
  N: 0.85,
  A: 0.62,
  L: 0.55,
  P: 0.2,
};

const AC_WEIGHTS: Record<CvssAC, number> = {
  L: 0.77,
  H: 0.44,
};

const PR_UNCHANGED_WEIGHTS: Record<CvssPR, number> = {
  N: 0.85,
  L: 0.62,
  H: 0.27,
};

const PR_CHANGED_WEIGHTS: Record<CvssPR, number> = {
  N: 0.85,
  L: 0.68,
  H: 0.5,
};

const UI_WEIGHTS: Record<CvssUI, number> = {
  N: 0.85,
  R: 0.62,
};

const CIA_WEIGHTS: Record<CvssCIA, number> = {
  H: 0.56,
  L: 0.22,
  N: 0,
};

/**
 * Official FIRST.org CVSS v3.1 Roundup function to 1 decimal place.
 */
export function cvssRoundup(input: number): number {
  const intInput = Math.round(input * 100000);
  if (intInput % 10000 === 0) {
    return intInput / 100000;
  }
  return (Math.floor(intInput / 10000) + 1) / 10;
}

export function scoreToSeverity(score: number): VulnSeverity {
  if (score >= 9.0) return VulnSeverity.CRITICAL;
  if (score >= 7.0) return VulnSeverity.HIGH;
  if (score >= 4.0) return VulnSeverity.MEDIUM;
  if (score > 0.0) return VulnSeverity.LOW;
  return VulnSeverity.INFO;
}

export function buildCvssVector(metrics: CvssMetrics): string {
  return `CVSS:3.1/AV:${metrics.AV}/AC:${metrics.AC}/PR:${metrics.PR}/UI:${metrics.UI}/S:${metrics.S}/C:${metrics.C}/I:${metrics.I}/A:${metrics.A}`;
}

export function parseCvssVector(vectorString: string): CvssMetrics {
  const trimmed = (vectorString || '').trim().toUpperCase();
  if (!trimmed.startsWith('CVSS:3.1/') && !trimmed.startsWith('CVSS:3.0/')) {
    throw new BadRequestException(
      'Invalid CVSS vector prefix; expected "CVSS:3.1/AV:.../AC:.../PR:.../UI:.../S:.../C:.../I:.../A:..."',
    );
  }

  const parts = trimmed.split('/').slice(1);
  const parsed: Record<string, string> = {};

  for (const part of parts) {
    const [key, val] = part.split(':');
    if (!key || !val) {
      throw new BadRequestException(`Malformed CVSS metric segment: "${part}"`);
    }
    parsed[key] = val;
  }

  const requiredKeys = ['AV', 'AC', 'PR', 'UI', 'S', 'C', 'I', 'A'] as const;
  for (const key of requiredKeys) {
    if (!parsed[key]) {
      throw new BadRequestException(`Missing required CVSS v3.1 base metric "${key}"`);
    }
  }

  if (!(parsed.AV in AV_WEIGHTS)) {
    throw new BadRequestException(`Invalid CVSS AV value "${parsed.AV}"`);
  }
  if (!(parsed.AC in AC_WEIGHTS)) {
    throw new BadRequestException(`Invalid CVSS AC value "${parsed.AC}"`);
  }
  if (!(parsed.PR in PR_UNCHANGED_WEIGHTS)) {
    throw new BadRequestException(`Invalid CVSS PR value "${parsed.PR}"`);
  }
  if (!(parsed.UI in UI_WEIGHTS)) {
    throw new BadRequestException(`Invalid CVSS UI value "${parsed.UI}"`);
  }
  if (parsed.S !== 'U' && parsed.S !== 'C') {
    throw new BadRequestException(`Invalid CVSS S value "${parsed.S}"`);
  }
  for (const ciaKey of ['C', 'I', 'A'] as const) {
    if (!(parsed[ciaKey] in CIA_WEIGHTS)) {
      throw new BadRequestException(`Invalid CVSS ${ciaKey} value "${parsed[ciaKey]}"`);
    }
  }

  return {
    AV: parsed.AV as CvssAV,
    AC: parsed.AC as CvssAC,
    PR: parsed.PR as CvssPR,
    UI: parsed.UI as CvssUI,
    S: parsed.S as CvssS,
    C: parsed.C as CvssCIA,
    I: parsed.I as CvssCIA,
    A: parsed.A as CvssCIA,
  };
}

export function calculateCvssFromMetrics(metrics: CvssMetrics): CvssCalculationResult {
  const av = AV_WEIGHTS[metrics.AV];
  const ac = AC_WEIGHTS[metrics.AC];
  const pr =
    metrics.S === 'C' ? PR_CHANGED_WEIGHTS[metrics.PR] : PR_UNCHANGED_WEIGHTS[metrics.PR];
  const ui = UI_WEIGHTS[metrics.UI];

  const c = CIA_WEIGHTS[metrics.C];
  const i = CIA_WEIGHTS[metrics.I];
  const a = CIA_WEIGHTS[metrics.A];

  const iss = 1 - (1 - c) * (1 - i) * (1 - a);

  const impact =
    metrics.S === 'U'
      ? 6.42 * iss
      : 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15);

  const exploitability = 8.22 * av * ac * pr * ui;

  let baseScore = 0;
  if (impact <= 0) {
    baseScore = 0;
  } else if (metrics.S === 'U') {
    baseScore = cvssRoundup(Math.min(impact + exploitability, 10));
  } else {
    baseScore = cvssRoundup(Math.min(1.08 * (impact + exploitability), 10));
  }

  return {
    vector: buildCvssVector(metrics),
    score: baseScore,
    severity: scoreToSeverity(baseScore),
    impactSubScore: Number(Math.max(0, impact).toFixed(2)),
    exploitabilitySubScore: Number(exploitability.toFixed(2)),
    metrics,
  };
}

export function calculateCvss31(vectorString: string): CvssCalculationResult {
  const metrics = parseCvssVector(vectorString);
  return calculateCvssFromMetrics(metrics);
}

const SLA_DAYS_BY_SEVERITY: Partial<Record<VulnSeverity, number>> = {
  [VulnSeverity.CRITICAL]: 3,
  [VulnSeverity.HIGH]: 7,
  [VulnSeverity.MEDIUM]: 30,
  [VulnSeverity.LOW]: 90,
};

export function computeDefaultSlaDeadline(
  severity: VulnSeverity,
  fromDate: Date = new Date(),
): Date | null {
  const days = SLA_DAYS_BY_SEVERITY[severity];
  if (!days) {
    return null;
  }
  return new Date(fromDate.getTime() + days * 24 * 60 * 60 * 1000);
}
