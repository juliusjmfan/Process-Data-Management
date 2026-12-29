import {
  ManufacturingPlanEntry,
  ManufacturingPlanState,
  ManufacturingShiftSlot,
  ShiftType,
} from '../types/npi';
import { parseCsvRows, parseNormNumber } from '../utils/normingCsv';

export const INDOORCAM_PLAN_STORAGE_KEY = 'procflow_indoorcam_plan_v1';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function generateDateShiftSlots(
  fromIso: string,
  toIso: string,
  includeLastNight = false
): ManufacturingShiftSlot[] {
  const slots: ManufacturingShiftSlot[] = [];
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return slots;

  const cur = new Date(Date.UTC(fy, fm - 1, fd));
  const end = new Date(Date.UTC(ty, tm - 1, td));

  while (cur <= end) {
    const iso = `${cur.getUTCFullYear()}-${pad2(cur.getUTCMonth() + 1)}-${pad2(
      cur.getUTCDate()
    )}`;
    slots.push({ key: `${iso}|Day`, dateIso: iso, shift: 'Day' });
    if (cur < end || includeLastNight) {
      slots.push({ key: `${iso}|Night`, dateIso: iso, shift: 'Night' });
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return slots;
}

export function formatDateVi(iso: string): string {
  if (!iso || !iso.includes('-')) return iso;
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function formatDateShortVi(iso: string): string {
  if (!iso || !iso.includes('-')) return iso;
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export function formatIsoToUsCsv(iso: string): string {
  if (!iso || !iso.includes('-')) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  return `${m}/${d}/${y}`;
}

/**
 * Parses CSV date headers in US M/D/YYYY format (matching ManufacturingPlan_VTP)
 * or standard YYYY-MM-DD format into ISO YYYY-MM-DD.
 */
export function parseFlexibleDateToIso(raw: string): string | null {
  const cleaned = raw.replace(/\u00a0/g, ' ').trim();
  if (!cleaned) return null;

  const isoMatch = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  const slashMatch = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const m = Number(slashMatch[1]);
    const d = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  return null;
}

export function getMonthKey(iso: string): string {
  return iso.slice(0, 7); // YYYY-MM
}

export function formatMonthLabelVi(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  return `T${Number(m)}/${y}`;
}

export function getWeekBucket(iso: string): { key: string; label: string; startIso: string } {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const mon = new Date(dt);
  mon.setUTCDate(dt.getUTCDate() + diffToMon);
  const sun = new Date(mon);
  sun.setUTCDate(mon.getUTCDate() + 6);

  const startIso = `${mon.getUTCFullYear()}-${pad2(mon.getUTCMonth() + 1)}-${pad2(
    mon.getUTCDate()
  )}`;
  const endIso = `${sun.getUTCFullYear()}-${pad2(sun.getUTCMonth() + 1)}-${pad2(
    sun.getUTCDate()
  )}`;

  return {
    key: startIso,
    startIso,
    label: `${formatDateShortVi(startIso)}–${formatDateShortVi(endIso)}`,
  };
}

export function extractVariant(productLabel: string): '8EU' | '9NA' | 'Chung' {
  if (productLabel.includes('8EU')) return '8EU';
  if (productLabel.includes('9NA')) return '9NA';
  return 'Chung';
}

export function shortItemName(nameEn: string): string {
  return nameEn.replace(/^Ajax,\s*/i, '').trim();
}

export function isLegacyPcbItem(nameEn: string, normKey: string): boolean {
  const text = `${nameEn} ${normKey}`.toUpperCase();
  return (
    text.includes('PW1.001V12') ||
    text.includes('PW1.001V11') ||
    text.includes('MB1.001V8') ||
    text.includes('IRL.001V2') ||
    text.includes('IRL.001V3') ||
    text.includes('IRL.001V4')
  );
}

export function formatQty(val: number): string {
  if (!Number.isFinite(val)) return '0';
  return val.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
}

export function formatHours(hours: number): string {
  if (!Number.isFinite(hours)) return '0';
  return hours.toLocaleString('vi-VN', {
    minimumFractionDigits: hours > 0 && hours < 10 ? 1 : 0,
    maximumFractionDigits: 1,
  });
}

function makePair(base: {
  key: string;
  stage: string;
  name1c: string;
  nameEn: string;
  specCode: string;
  status: string;
  normKey: string;
  normName: string;
  normSec: number;
  normRaw: string;
  productLabel: string;
  factLastStep: string;
  factNotAtProdStat?: boolean;
  planZeroMarker?: string[];
  isLegacyPcb?: boolean;
}): ManufacturingPlanEntry[] {
  return [
    {
      id: `${base.key}-plan`,
      stage: base.stage,
      name1c: base.name1c,
      nameEn: base.nameEn,
      specCode: base.specCode,
      status: base.status,
      fpArticle: '',
      lastStep: '',
      productLabel: base.productLabel,
      planKey: 'plan',
      normKey: base.normKey,
      normName: base.normName,
      normSec: base.normSec,
      normRaw: base.normRaw,
      notAtProdStat: false,
      transferDate: '',
      isLegacyPcb: base.isLegacyPcb ?? false,
      zeroMarkerKeys: base.planZeroMarker ?? [],
      schedule: {},
    },
    {
      id: `${base.key}-fact`,
      stage: base.stage,
      name1c: base.name1c,
      nameEn: base.nameEn,
      specCode: base.specCode,
      status: base.status,
      fpArticle: '',
      lastStep: base.factLastStep,
      productLabel: base.productLabel,
      planKey: 'fact',
      normKey: base.normKey,
      normName: base.normName,
      normSec: base.normSec,
      normRaw: base.normRaw,
      notAtProdStat: base.factNotAtProdStat ?? false,
      transferDate: '',
      isLegacyPcb: base.isLegacyPcb ?? false,
      zeroMarkerKeys: [],
      schedule: {},
    },
  ];
}

/**
 * Exact IndoorCam seed extracted from CSV rows 3763–3788 of:
 * "Workcell UEA + Workcell B ManufacturingPlan VTP"
 * (13 items × 2 plan/fact rows = 26 rows; 269 shift slots from 2026-10-01 Day to 2027-02-12 Day).
 * All schedule quantities in the source file are blank or "0".
 */
const SEED_ROWS: ManufacturingPlanEntry[] = [
  ...makePair({
    key: 'ic-mic-v3-smd',
    stage: 'SMD',
    name1c: 'Ajax, HC.001.MIC.001v3_плата з компонентами',
    nameEn: 'Ajax, HC.001.MIC.001v3_board with components',
    specCode: '44716',
    status: 'mass',
    normKey: 'IndoorCam - HC.001.MIC.001v3',
    normName: 'SMD',
    normSec: 0,
    normRaw: '0',
    productLabel: 'IndoorCam',
    factLastStep: 'Video WH Hard Test_VTP',
  }),
  ...makePair({
    key: 'ic-irl-v5-smd',
    stage: 'SMD',
    name1c: 'Ajax, HC.001.IRL.001v5_плата з компонентами',
    nameEn: 'Ajax, HC.001.IRL.001v5_board with components',
    specCode: '54020',
    status: 'mass',
    normKey: '',
    normName: 'SMD',
    normSec: 0,
    normRaw: '0',
    productLabel: 'IndoorCam',
    factLastStep: 'Video WH Hard Test_VTP',
  }),
  ...makePair({
    key: 'ic-pw1-v12-8eu-smd-top',
    stage: 'SMD',
    name1c: 'Ajax, HC.001.PW1.001v12_[8XX]_плата з компонентами (TOP)',
    nameEn: 'Ajax, HC.001.PW1.001v12_[8XX]_board with components (TOP)',
    specCode: '',
    status: 'mass',
    normKey: '',
    normName: 'SMD',
    normSec: 0,
    normRaw: '0',
    productLabel: 'IndoorCam (8EU)',
    factLastStep: '',
    isLegacyPcb: true,
  }),
  ...makePair({
    key: 'ic-pw1-v12-8eu-smd',
    stage: 'SMD',
    name1c: 'Ajax, HC.001.PW1.001v12_[8XX]_плата з компонентами',
    nameEn: 'Ajax, HC.001.PW1.001v12_[8XX]_board with components',
    specCode: '54014',
    status: 'mass',
    normKey: 'IndoorCam - HC.001.PW1.001v12',
    normName: 'SMD',
    normSec: 0,
    normRaw: '0',
    productLabel: 'IndoorCam (8EU)',
    factLastStep: 'Video WH THT_VTP',
    isLegacyPcb: true,
  }),
  ...makePair({
    key: 'ic-pw1-v12-8eu-dip',
    stage: 'DIP',
    name1c: 'Ajax, HC.001.PW1.001v12_[8XX]_DIP',
    nameEn: 'Ajax, HC.001.PW1.001v12_[8XX]_DIP',
    specCode: '54019',
    status: 'mass',
    normKey: 'IndoorCam - HC.001.PW1.001v12',
    normName: 'DIP HAND',
    normSec: 59.75,
    normRaw: '59,75',
    productLabel: 'IndoorCam (8EU)',
    factLastStep: 'Video WH Hard Test_VTP',
    planZeroMarker: ['2026-12-01|Day'],
    isLegacyPcb: true,
  }),
  ...makePair({
    key: 'ic-pw1-v12-9na-smd-top',
    stage: 'SMD',
    name1c: 'Ajax, HC.001.PW1.001v12_[9XX]_плата з компонентами (TOP)',
    nameEn: 'Ajax, HC.001.PW1.001v12_[9XX]_board with components (TOP)',
    specCode: '',
    status: 'mass',
    normKey: '',
    normName: 'SMD',
    normSec: 0,
    normRaw: '0',
    productLabel: 'IndoorCam (9NA)',
    factLastStep: '',
    isLegacyPcb: true,
  }),
  ...makePair({
    key: 'ic-pw1-v12-9na-smd',
    stage: 'SMD',
    name1c: 'Ajax, HC.001.PW1.001v12_[9XX]_плата з компонентами',
    nameEn: 'Ajax, HC.001.PW1.001v12_[9XX]_board with components',
    specCode: '57367',
    status: 'mass',
    normKey: 'IndoorCam - HC.001.PW1.001v12',
    normName: 'SMD',
    normSec: 0,
    normRaw: '0',
    productLabel: 'IndoorCam (9NA)',
    factLastStep: 'Video WH THT_VTP',
    isLegacyPcb: true,
  }),
  ...makePair({
    key: 'ic-pw1-v12-9na-dip',
    stage: 'DIP',
    name1c: 'Ajax, HC.001.PW1.001v12_[9XX]_DIP',
    nameEn: 'Ajax, HC.001.PW1.001v12_[9XX]_DIP',
    specCode: '57366',
    status: 'mass',
    normKey: 'IndoorCam - HC.001.PW1.001v12',
    normName: 'DIP HAND',
    normSec: 59.75,
    normRaw: '59,75',
    productLabel: 'IndoorCam (9NA)',
    factLastStep: 'Video WH Hard Test_VTP',
    planZeroMarker: ['2026-12-01|Day'],
    isLegacyPcb: true,
  }),
  ...makePair({
    key: 'ic-mb1-v9-smd-bot',
    stage: 'SMD',
    name1c: 'Ajax, HC.001.MB1.001v9_плата з компонентами (BOT)',
    nameEn: 'Ajax, HC.001.MB1.001v9_board with components (BOT)',
    specCode: '',
    status: 'mass',
    normKey: '',
    normName: 'SMD',
    normSec: 0,
    normRaw: '0',
    productLabel: 'IndoorCam',
    factLastStep: '',
  }),
  ...makePair({
    key: 'ic-mb1-v9-smd',
    stage: 'SMD',
    name1c: 'Ajax, HC.001.MB1.001v9_плата з компонентами',
    nameEn: 'Ajax, HC.001.MB1.001v9_board with components',
    specCode: '49273',
    status: 'mass',
    normKey: 'IndoorCam - HC.001.MB1.001v9',
    normName: 'SMD',
    normSec: 0,
    normRaw: '0',
    productLabel: 'IndoorCam',
    factLastStep: 'Video WH THT_VTP',
  }),
  ...makePair({
    key: 'ic-mb1-v9-dip',
    stage: 'DIP',
    name1c: 'Ajax, HC.001.MB1.001v9_DIP',
    nameEn: 'Ajax, HC.001.MB1.001v9_DIP',
    specCode: '49277',
    status: 'mass',
    normKey: 'IndoorCam - HC.001.MB1.001v9',
    normName: 'DIP HAND',
    normSec: 0,
    normRaw: '0',
    productLabel: 'IndoorCam',
    factLastStep: '',
    planZeroMarker: ['2026-12-01|Day'],
  }),
  ...makePair({
    key: 'ic-mb1-v9-optics',
    stage: 'OPTICS ASM',
    name1c: 'Ajax, HC.001.MB1.001v9_DIP2',
    nameEn: 'Ajax, HC.001.MB1.001v9_DIP2',
    specCode: '49042',
    status: 'mass',
    normKey: 'IndoorCam - HC.001.MB1.001v9',
    normName: 'А OPTICS ASM',
    normSec: 188.1958763,
    normRaw: '188,1958763',
    productLabel: 'IndoorCam',
    factLastStep: 'Video WH Hard Test_VTP',
    planZeroMarker: ['2026-12-01|Day'],
  }),
  ...makePair({
    key: 'ic-com-pkg',
    stage: 'COM PKG',
    name1c: 'Ajax, Монтажний комплект (IndoorCam Vietnam)',
    nameEn: 'Ajax, Mounting kit (IndoorCam Vietnam)',
    specCode: '66396',
    status: 'mass',
    normKey: 'IndoorCam - Монтажний комплект (IndoorCam)',
    normName: 'COM PKG',
    normSec: 110,
    normRaw: '110',
    productLabel: 'IndoorCam',
    factLastStep: '',
    factNotAtProdStat: true,
    planZeroMarker: ['2026-12-01|Day'],
  }),
];

export function createSeedManufacturingPlan(): ManufacturingPlanState {
  const fromIso = '2026-10-01';
  const toIso = '2027-02-12';
  return {
    sourceFileName: 'Workcell UEA + Workcell B ManufacturingPlan VTP',
    updatedAt: '2026-12-27',
    dateRange: { fromIso, toIso },
    shiftSlots: generateDateShiftSlots(fromIso, toIso, false),
    rows: SEED_ROWS.map((r) => ({
      ...r,
      schedule: { ...r.schedule },
      zeroMarkerKeys: r.zeroMarkerKeys ? [...r.zeroMarkerKeys] : [],
    })),
  };
}

export function loadManufacturingPlan(): ManufacturingPlanState {
  try {
    const raw = localStorage.getItem(INDOORCAM_PLAN_STORAGE_KEY);
    if (!raw) return createSeedManufacturingPlan();
    const parsed = JSON.parse(raw) as ManufacturingPlanState;
    if (
      !parsed ||
      !Array.isArray(parsed.rows) ||
      !Array.isArray(parsed.shiftSlots) ||
      !parsed.dateRange
    ) {
      return createSeedManufacturingPlan();
    }
    return parsed;
  } catch {
    return createSeedManufacturingPlan();
  }
}

export function saveManufacturingPlan(state: ManufacturingPlanState): void {
  try {
    localStorage.setItem(INDOORCAM_PLAN_STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Không thể lưu kế hoạch chạy hàng IndoorCam:', err);
  }
}

export function resetManufacturingPlan(): ManufacturingPlanState {
  const seed = createSeedManufacturingPlan();
  saveManufacturingPlan(seed);
  return seed;
}

/**
 * Parses an uploaded ManufacturingPlan_VTP CSV file and extracts all IndoorCam / HC.001 rows
 * along with Day/Night schedule slots (skipping periodic "deviation" columns).
 */
export function parseIndoorCamPlanCsv(
  csvText: string,
  fileName: string
): ManufacturingPlanState {
  const grid = parseCsvRows(csvText);
  if (grid.length < 3) {
    throw new Error('Tệp CSV không đủ dòng dữ liệu (cần tối thiểu tiêu đề và dòng ca làm việc).');
  }

  const headerRow = grid[0].map((c) => c.replace(/\u00a0/g, ' ').trim());
  const shiftRow = grid[1].map((c) => c.replace(/\u00a0/g, ' ').trim());
  const lowerHeaders = headerRow.map((h) => h.toLowerCase());

  const findCol = (candidates: string[]) => {
    for (const c of candidates) {
      const idx = lowerHeaders.indexOf(c.toLowerCase());
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idxStage = findCol(['stage of production']);
  const idxName1c = findCol(['product name 1с', 'product name 1c']);
  const idxNameEn = findCol(['product name english']);
  const idxSpec = findCol(['specification code']);
  const idxStatus = findCol(['product status']);
  const idxFp = findCol(['fp articule', 'fp article']);
  const idxLastStep = findCol(['last step']);
  const idxLabel = findCol(['product label']);
  const idxPlanKey = findCol(['plan key']);
  const idxNormKey = findCol(['norm key']);
  const idxNormName = findCol(['norm name']);
  const idxNorm = findCol(['norm']);
  const idxNotAtProdStat = findCol(['not at prodstat']);
  const idxTransferDate = findCol(['manufacturing transfer date']);

  if (idxPlanKey === -1 || (idxLabel === -1 && idxNameEn === -1)) {
    throw new Error(
      'Không nhận diện được định dạng ManufacturingPlan VTP (thiếu cột "plan key", "product label" hoặc "product name English").'
    );
  }

  const colMeta: { colIdx: number; slot: ManufacturingShiftSlot }[] = [];
  for (let c = 14; c < headerRow.length; c++) {
    const h = headerRow[c];
    const s = shiftRow[c] || '';
    if (/dev/i.test(h) || /dev/i.test(s)) continue;
    const dateIso = parseFlexibleDateToIso(h);
    if (!dateIso) continue;
    const shift: ShiftType = /^n/i.test(s) ? 'Night' : 'Day';
    colMeta.push({
      colIdx: c,
      slot: { key: `${dateIso}|${shift}`, dateIso, shift },
    });
  }

  if (colMeta.length === 0) {
    throw new Error('Không tìm thấy cột ngày/ca (Day/Night) hợp lệ trong tệp CSV.');
  }

  const shiftSlots = colMeta.map((m) => m.slot);
  const sortedDates = Array.from(new Set(shiftSlots.map((s) => s.dateIso))).sort();
  const fromIso = sortedDates[0];
  const toIso = sortedDates[sortedDates.length - 1];

  const rows: ManufacturingPlanEntry[] = [];
  for (let rIdx = 2; rIdx < grid.length; rIdx++) {
    const r = grid[rIdx];
    if (!r || r.length === 0) continue;
    const label = (idxLabel >= 0 ? r[idxLabel] : '')?.trim() || '';
    const nameEn = (idxNameEn >= 0 ? r[idxNameEn] : '')?.trim() || '';
    const name1c = (idxName1c >= 0 ? r[idxName1c] : '')?.trim() || '';
    const normKey = (idxNormKey >= 0 ? r[idxNormKey] : '')?.trim() || '';

    const searchBlob = `${label} ${nameEn} ${name1c} ${normKey}`.toLowerCase();
    if (!searchBlob.includes('indoorcam') && !searchBlob.includes('hc.001')) {
      continue;
    }

    const planKeyRaw = (idxPlanKey >= 0 ? r[idxPlanKey] : '')?.trim().toLowerCase();
    const planKey: 'plan' | 'fact' = planKeyRaw === 'fact' ? 'fact' : 'plan';
    const stage = (idxStage >= 0 ? r[idxStage] : '')?.trim() || '';
    const specCode = (idxSpec >= 0 ? r[idxSpec] : '')?.trim() || '';
    const status = (idxStatus >= 0 ? r[idxStatus] : '')?.trim() || '';
    const fpArticle = (idxFp >= 0 ? r[idxFp] : '')?.trim() || '';
    const lastStep = (idxLastStep >= 0 ? r[idxLastStep] : '')?.trim() || '';
    const normName = (idxNormName >= 0 ? r[idxNormName] : '')?.trim() || '';
    const normRaw = (idxNorm >= 0 ? r[idxNorm] : '')?.trim() || '0';
    const notAtProdStatRaw = (idxNotAtProdStat >= 0 ? r[idxNotAtProdStat] : '')?.trim().toUpperCase();
    const transferDate = (idxTransferDate >= 0 ? r[idxTransferDate] : '')?.trim() || '';

    const schedule: Record<string, number> = {};
    const zeroMarkerKeys: string[] = [];

    for (const { colIdx, slot } of colMeta) {
      const cell = (r[colIdx] ?? '').replace(/\u00a0/g, ' ').trim();
      if (!cell) continue;
      const val = parseNormNumber(cell);
      if (val > 0) {
        schedule[slot.key] = val;
      } else {
        zeroMarkerKeys.push(slot.key);
      }
    }

    const idSlug = `${stage}-${specCode || rows.length}-${planKey}`
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-');

    rows.push({
      id: `${idSlug}-${rIdx}`,
      stage,
      name1c,
      nameEn,
      specCode,
      status,
      fpArticle,
      lastStep,
      productLabel: label,
      planKey,
      normKey,
      normName,
      normSec: parseNormNumber(normRaw),
      normRaw,
      notAtProdStat: notAtProdStatRaw === 'TRUE',
      transferDate,
      isLegacyPcb: isLegacyPcbItem(nameEn, normKey),
      zeroMarkerKeys,
      schedule,
    });
  }

  if (rows.length === 0) {
    throw new Error('Không tìm thấy dòng dữ liệu nào của model IndoorCam / HC.001 trong tệp CSV.');
  }

  return {
    sourceFileName: fileName,
    updatedAt: new Date().toISOString().slice(0, 10),
    dateRange: { fromIso, toIso },
    shiftSlots,
    rows,
  };
}

function csvEscape(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function downloadManufacturingPlanCsv(state: ManufacturingPlanState): void {
  const baseHeaders = [
    'stage of production',
    'product name 1С',
    'product name English',
    'specification code',
    'product status',
    'FP Articule',
    'Last Step',
    'product label',
    'plan key',
    'Norm key',
    'Norm name',
    'Norm',
    'not at ProdStat',
    'Manufacturing Transfer Date',
  ];

  const row0 = [...baseHeaders, ...state.shiftSlots.map((s) => formatIsoToUsCsv(s.dateIso))];
  const row1 = [
    ...Array(baseHeaders.length - 1).fill(''),
    'Shift',
    ...state.shiftSlots.map((s) => s.shift),
  ];

  const dataRows = state.rows.map((row) => {
    const zeroSet = new Set(row.zeroMarkerKeys ?? []);
    const fixed = [
      row.stage,
      row.name1c,
      row.nameEn,
      row.specCode,
      row.status,
      row.fpArticle,
      row.lastStep,
      row.productLabel,
      row.planKey,
      row.normKey,
      row.normName,
      row.normRaw || String(row.normSec),
      row.notAtProdStat ? 'TRUE' : 'FALSE',
      row.transferDate,
    ];
    const sched = state.shiftSlots.map((s) => {
      const qty = row.schedule[s.key];
      if (qty !== undefined && qty > 0) return String(qty);
      if (zeroSet.has(s.key)) return '0';
      return '';
    });
    return [...fixed, ...sched].map(csvEscape).join(',');
  });

  const csvContent = '\uFEFF' + [row0.map(csvEscape).join(','), row1.map(csvEscape).join(','), ...dataRows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `IndoorCam_ManufacturingPlan_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
