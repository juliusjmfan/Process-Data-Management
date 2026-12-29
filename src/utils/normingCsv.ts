import { ProcessStation, StationType } from '../types/npi';
import { generateId } from './processMath';

export interface NormingEntry {
  stage: string;
  productNameEn: string;
  specCode: string;
  productStatus: string;
  productLabel: string;
  normKey: string;
  normName: string;
  normRaw: string;
  cycleTimeSec: number;
  lastSteps: string[];
}

export interface ParsedNormingCsv {
  entries: NormingEntry[];
  modelLabels: string[];
}

/**
 * RFC-4180 CSV parser supporting quoted fields, embedded commas/newlines, BOM and CRLF/CR/LF.
 */
export function parseCsvRows(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

/**
 * Converts European/standard numeric string (e.g. "59,75", "188,1958763", "110") to number.
 */
export function parseNormNumber(raw: string): number {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) return 0;
  // If both comma and dot exist, treat the last separator as decimal mark
  let normalized = trimmed;
  if (trimmed.includes(',') && trimmed.includes('.')) {
    normalized =
      trimmed.lastIndexOf(',') > trimmed.lastIndexOf('.')
        ? trimmed.replace(/\./g, '').replace(',', '.')
        : trimmed.replace(/,/g, '');
  } else if (trimmed.includes(',')) {
    normalized = trimmed.replace(',', '.');
  }
  const num = Number(normalized);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

/**
 * Parses a ManufacturingPlan / Production Norming CSV into deduplicated norming entries.
 */
export function parseNormingCsv(csvText: string): ParsedNormingCsv {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return { entries: [], modelLabels: [] };
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string, fallback?: string) => {
    const idx = headers.indexOf(name.toLowerCase());
    if (idx !== -1) return idx;
    if (fallback) return headers.indexOf(fallback.toLowerCase());
    return -1;
  };

  const idxStage = col('stage of production');
  const idxEng = col('product name english');
  const idxSpec = col('specification code');
  const idxStatus = col('product status');
  const idxLastStep = col('last step');
  const idxLabel = col('product label');
  const idxNormKey = col('norm key');
  const idxNormName = col('norm name');
  const idxNorm = col('norm');

  if (idxNorm === -1 || (idxLabel === -1 && idxNormKey === -1)) {
    throw new Error('Không tìm thấy cột "product label" / "Norm key" và "Norm" trong tệp CSV.');
  }

  const map = new Map<string, NormingEntry>();
  const labelSet = new Set<string>();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.length === 0) continue;
    const productLabel = (idxLabel >= 0 ? r[idxLabel] : '')?.trim() || '';
    const stage = (idxStage >= 0 ? r[idxStage] : '')?.trim() || '';
    const productNameEn = (idxEng >= 0 ? r[idxEng] : '')?.trim() || '';
    const specCode = (idxSpec >= 0 ? r[idxSpec] : '')?.trim() || '';
    const productStatus = (idxStatus >= 0 ? r[idxStatus] : '')?.trim() || '';
    const lastStep = (idxLastStep >= 0 ? r[idxLastStep] : '')?.trim() || '';
    const normKey = (idxNormKey >= 0 ? r[idxNormKey] : '')?.trim() || '';
    const normName = (idxNormName >= 0 ? r[idxNormName] : '')?.trim() || '';
    const normRaw = (idxNorm >= 0 ? r[idxNorm] : '')?.trim() || '0';

    if (!productLabel && !normKey && !productNameEn) continue;
    if (productLabel) labelSet.add(productLabel);

    const key = [productLabel, stage, productNameEn, specCode, normKey, normName, normRaw].join('|');
    const existing = map.get(key);
    if (existing) {
      if (lastStep && !existing.lastSteps.includes(lastStep)) {
        existing.lastSteps.push(lastStep);
      }
      continue;
    }

    map.set(key, {
      stage,
      productNameEn,
      specCode,
      productStatus,
      productLabel,
      normKey,
      normName,
      normRaw,
      cycleTimeSec: parseNormNumber(normRaw),
      lastSteps: lastStep ? [lastStep] : [],
    });
  }

  return {
    entries: Array.from(map.values()),
    modelLabels: Array.from(labelSet).sort((a, b) => a.localeCompare(b)),
  };
}

export function inferStationType(stage: string, normName: string): StationType {
  const combined = `${stage} ${normName}`.toUpperCase();
  if (combined.includes('SMD') || combined.includes('SMT')) return 'SMT';
  if (combined.includes('PKG') || combined.includes('MBOX')) return 'Đóng gói';
  if (combined.includes('TEST') || combined.includes('QC')) return 'Kiểm tra / Test';
  if (combined.includes('CAL')) return 'Hiệu chuẩn';
  if (combined.includes('REWORK')) return 'Rework';
  return 'Lắp ráp';
}

export function formatCycleTime(sec: number): string {
  if (!Number.isFinite(sec)) return '—';
  if (Number.isInteger(sec)) return `${sec}s`;
  const rounded = Number(sec.toFixed(2));
  return `${rounded}s`;
}

/**
 * Matches a base model name (e.g. "IndoorCam" matches "IndoorCam", "IndoorCam (8EU)", "IndoorCam (9NA)").
 */
export function filterEntriesByModel(entries: NormingEntry[], queryLabel: string, exact = false): NormingEntry[] {
  const q = queryLabel.trim().toLowerCase();
  if (!q) return [];
  return entries.filter((e) => {
    const lbl = e.productLabel.toLowerCase();
    if (exact) return lbl === q;
    return lbl === q || lbl.startsWith(`${q} (`) || lbl.includes(q);
  });
}

export function mapNormingEntriesToStations(
  entries: NormingEntry[],
  options?: { includeZeroNorm?: boolean }
): ProcessStation[] {
  const filtered = options?.includeZeroNorm
    ? entries
    : entries.filter((e) => e.cycleTimeSec > 0);

  return filtered.map((entry, idx) => {
    const seq = idx + 1;
    const cleanName = entry.productNameEn.replace(/^Ajax,\s*/i, '').trim() || entry.normKey || entry.stage;
    const stageLabel = entry.normName || entry.stage || 'Process';
    const noteParts: string[] = [];
    if (entry.normKey) noteParts.push(`Norm key: ${entry.normKey}`);
    if (entry.specCode) noteParts.push(`Spec: ${entry.specCode}`);
    if (entry.productStatus) noteParts.push(`Trạng thái: ${entry.productStatus}`);
    if (entry.lastSteps.length > 0) noteParts.push(`Last Step: ${entry.lastSteps.join(', ')}`);
    if (entry.cycleTimeSec === 0) {
      noteParts.push('Norm = 0 trong sheet CSV (chưa có định mức thủ công).');
    } else if (entry.normRaw !== String(Number(entry.cycleTimeSec.toFixed(2)))) {
      noteParts.push(`Giá trị gốc cột Norm: ${entry.normRaw}s`);
    }

    return {
      id: generateId('st-norm'),
      seq,
      code: `OP-${seq * 10}`,
      name: `${stageLabel} · ${cleanName}`,
      type: inferStationType(entry.stage, entry.normName),
      equipment: entry.lastSteps.join(', ') || entry.productLabel || '',
      fixtureIds: [],
      cycleTimeSec: Number(entry.cycleTimeSec.toFixed(2)),
      setupTimeMin: 0,
      operators: 1,
      fpyTarget: 99.0,
      fpyActual: 99.0,
      scrapRate: 0,
      wipLimit: 0,
      wiRef: entry.specCode ? `SPEC-${entry.specCode}` : '',
      wiRev: entry.productStatus ? entry.productStatus.toUpperCase() : 'CSV',
      keyInputs: entry.normKey || entry.productLabel,
      keyOutputs: entry.stage || stageLabel,
      notes: noteParts.join(' · '),
    };
  });
}
