import { ActionPriority, NpiPhase, ProcessStation } from '../types/npi';

export const PHASE_ORDER: NpiPhase[] = ['EVT', 'DVT', 'PVT', 'MP'];

export const PHASE_LABELS: Record<NpiPhase, string> = {
  EVT: 'EVT · Thử nghiệm kỹ thuật',
  DVT: 'DVT · Xác nhận thiết kế',
  PVT: 'PVT · Chạy thử sản xuất',
  MP: 'MP · Sản xuất hàng loạt',
};

/**
 * Simplified AIAG-VDA PFMEA Action Priority (AP) matrix based on S, O, D.
 */
export function calculateActionPriority(s: number, o: number, d: number): ActionPriority {
  if (s >= 9) {
    if (o >= 4) return 'H';
    if (o >= 2 && d >= 5) return 'H';
    if (o >= 2 && d >= 2) return 'M';
    return 'L';
  }
  if (s >= 7) {
    if (o >= 6) return 'H';
    if (o >= 4 && d >= 5) return 'H';
    if (o >= 4) return 'M';
    if (o >= 2 && d >= 7) return 'M';
    return 'L';
  }
  if (s >= 4) {
    if (o >= 8 && d >= 5) return 'H';
    if (o >= 6 && d >= 5) return 'M';
    if (o >= 4 && d >= 7) return 'M';
    return 'L';
  }
  if (o >= 8 && d >= 7) return 'M';
  return 'L';
}

export function calculateRpn(s: number, o: number, d: number): number {
  return Math.max(0, Math.round(s)) * Math.max(0, Math.round(o)) * Math.max(0, Math.round(d));
}

export interface SpcResult {
  count: number;
  mean: number;
  stdDev: number;
  min: number;
  max: number;
  cp: number | null;
  cpk: number | null;
  cpu: number | null;
  cpl: number | null;
  outOfSpecCount: number;
  yieldEstimate: number;
}

/**
 * Computes sample standard deviation (Bessel-corrected) and Cp/Cpk metrics.
 */
export function calculateSpcMetrics(samples: number[], lsl: number, usl: number): SpcResult {
  const clean = samples.filter((v) => typeof v === 'number' && Number.isFinite(v));
  const n = clean.length;
  if (n === 0) {
    return {
      count: 0,
      mean: 0,
      stdDev: 0,
      min: 0,
      max: 0,
      cp: null,
      cpk: null,
      cpu: null,
      cpl: null,
      outOfSpecCount: 0,
      yieldEstimate: 0,
    };
  }

  const sum = clean.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const outOfSpecCount = clean.filter((v) => v < lsl || v > usl).length;
  const yieldEstimate = ((n - outOfSpecCount) / n) * 100;

  if (n < 2) {
    return {
      count: n,
      mean,
      stdDev: 0,
      min,
      max,
      cp: null,
      cpk: null,
      cpu: null,
      cpl: null,
      outOfSpecCount,
      yieldEstimate,
    };
  }

  const variance = clean.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (n - 1);
  const stdDev = Math.sqrt(variance);

  if (stdDev === 0 || usl <= lsl) {
    return {
      count: n,
      mean,
      stdDev,
      min,
      max,
      cp: null,
      cpk: null,
      cpu: null,
      cpl: null,
      outOfSpecCount,
      yieldEstimate,
    };
  }

  const cp = (usl - lsl) / (6 * stdDev);
  const cpu = (usl - mean) / (3 * stdDev);
  const cpl = (mean - lsl) / (3 * stdDev);
  const cpk = Math.min(cpu, cpl);

  return {
    count: n,
    mean,
    stdDev,
    min,
    max,
    cp,
    cpk,
    cpu,
    cpl,
    outOfSpecCount,
    yieldEstimate,
  };
}

export interface LineBalanceSummary {
  totalCycleTimeSec: number;
  totalOperators: number;
  bottleneckStation: ProcessStation | null;
  bottleneckEffectiveCt: number;
  theoreticalUph: number;
  lineEfficiencyPct: number;
  balanceLossPct: number;
  rolledThroughputYieldPct: number;
  overTaktStations: ProcessStation[];
}

export function calculateLineBalance(
  stations: ProcessStation[],
  taktTimeSec: number
): LineBalanceSummary {
  if (stations.length === 0) {
    return {
      totalCycleTimeSec: 0,
      totalOperators: 0,
      bottleneckStation: null,
      bottleneckEffectiveCt: 0,
      theoreticalUph: 0,
      lineEfficiencyPct: 0,
      balanceLossPct: 0,
      rolledThroughputYieldPct: 100,
      overTaktStations: [],
    };
  }

  let totalCycleTimeSec = 0;
  let totalOperators = 0;
  let bottleneckStation: ProcessStation | null = null;
  let bottleneckEffectiveCt = 0;
  let rty = 1;
  const overTaktStations: ProcessStation[] = [];

  for (const st of stations) {
    const ops = Math.max(1, st.operators || 1);
    const effectiveCt = st.cycleTimeSec / ops;
    totalCycleTimeSec += st.cycleTimeSec;
    totalOperators += ops;

    if (effectiveCt > bottleneckEffectiveCt) {
      bottleneckEffectiveCt = effectiveCt;
      bottleneckStation = st;
    }

    if (taktTimeSec > 0 && effectiveCt > taktTimeSec) {
      overTaktStations.push(st);
    }

    const yieldRatio = Math.min(100, Math.max(0, st.fpyActual)) / 100;
    rty *= yieldRatio;
  }

  const theoreticalUph = bottleneckEffectiveCt > 0 ? Math.round(3600 / bottleneckEffectiveCt) : 0;
  const lineEfficiencyPct =
    bottleneckEffectiveCt > 0 && stations.length > 0
      ? (totalCycleTimeSec / (totalOperators * bottleneckEffectiveCt)) * 100
      : 0;

  return {
    totalCycleTimeSec,
    totalOperators,
    bottleneckStation,
    bottleneckEffectiveCt,
    theoreticalUph,
    lineEfficiencyPct: Math.min(100, lineEfficiencyPct),
    balanceLossPct: Math.max(0, 100 - Math.min(100, lineEfficiencyPct)),
    rolledThroughputYieldPct: rty * 100,
    overTaktStations,
  };
}

export function parseSampleInput(raw: string): number[] {
  return raw
    .split(/[\s,;|\n\t]+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
    .map((token) => Number(token))
    .filter((num) => Number.isFinite(num));
}

export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return value.toFixed(digits);
}

export function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]) {
  const escapeCell = (val: string | number | boolean | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadJson(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface WorkElementSummary {
  count: number;
  standardTotal: number;
  actualTotal: number;
  deltaSec: number;
  deltaPct: number | null;
  vaSec: number;
  nvaSec: number;
  waitSec: number;
  diffFromStationCt: number;
}

export function calculateWorkElementSummary(station: ProcessStation): WorkElementSummary {
  const elements = station.workElements ?? [];
  if (elements.length === 0) {
    return {
      count: 0,
      standardTotal: station.cycleTimeSec,
      actualTotal: 0,
      deltaSec: 0,
      deltaPct: null,
      vaSec: 0,
      nvaSec: 0,
      waitSec: 0,
      diffFromStationCt: -station.cycleTimeSec,
    };
  }

  let standardTotal = 0;
  let actualTotal = 0;
  let vaSec = 0;
  let nvaSec = 0;
  let waitSec = 0;

  for (const el of elements) {
    const std = Number.isFinite(el.standardSec) ? Math.max(0, el.standardSec) : 0;
    const act = Number.isFinite(el.actualSec) ? Math.max(0, el.actualSec) : 0;
    standardTotal += std;
    actualTotal += act;
    if (el.category === 'VA') vaSec += act;
    else if (el.category === 'NVA') nvaSec += act;
    else waitSec += act;
  }

  const deltaSec = actualTotal - standardTotal;
  const deltaPct = standardTotal > 0 ? (deltaSec / standardTotal) * 100 : null;

  return {
    count: elements.length,
    standardTotal: Number(standardTotal.toFixed(2)),
    actualTotal: Number(actualTotal.toFixed(2)),
    deltaSec: Number(deltaSec.toFixed(2)),
    deltaPct,
    vaSec: Number(vaSec.toFixed(2)),
    nvaSec: Number(nvaSec.toFixed(2)),
    waitSec: Number(waitSec.toFixed(2)),
    diffFromStationCt: Number((actualTotal - station.cycleTimeSec).toFixed(2)),
  };
}

export function isMb1Station(station: ProcessStation): boolean {
  const blob = `${station.name} ${station.keyInputs} ${station.notes ?? ''}`.toUpperCase();
  return blob.includes('MB1');
}
