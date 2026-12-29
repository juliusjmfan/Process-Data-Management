import { BomItem, MaterialCategory, NpiProject } from '../types/npi';
import { INDOORCAM_BOARD_FLOWS } from '../data/indoorCamFlow';
import {
  MCO_OUTDOOR_BOARD_FLOWS,
  MCO_PHOD_BOARD_FLOWS,
} from '../data/motionCamOutdoorFlow';
import {
  INDOORCAM_PROJECT_ID,
  MCO_OUTDOOR_PROJECT_ID,
  MCO_PHOD_PROJECT_ID,
} from '../data/seedProjects';
import { parseCsvRows, parseNormNumber } from './normingCsv';
import { downloadCsv, generateId } from './processMath';

export const MATERIAL_CATEGORIES: MaterialCategory[] = [
  'Linh kiện điện tử',
  'PCB / Bo mạch',
  'Cơ khí / Vỏ',
  'Keo / Hóa chất / Thiếc',
  'Dây / Cáp / Connector',
  'Đóng gói / Tem nhãn',
  'Vật tư phụ',
];

export interface PcbStageOption {
  pcb: string;
  group: string;
  stages: { seq: number; name: string }[];
  isMain?: boolean;
}

/**
 * Returns real PCB boards and their exact ordered process stages for the active project.
 */
export function getProjectPcbOptions(project: NpiProject): PcbStageOption[] {
  if (project.id === INDOORCAM_PROJECT_ID) {
    return INDOORCAM_BOARD_FLOWS.map((f) => ({
      pcb: f.pcb,
      group: f.group,
      isMain: f.pcb === 'HC.001.MB1.001v9',
      stages: Object.entries(f.steps)
        .map(([name, seq]) => ({ name, seq }))
        .sort((a, b) => a.seq - b.seq),
    }));
  }
  if (project.id === MCO_OUTDOOR_PROJECT_ID) {
    return MCO_OUTDOOR_BOARD_FLOWS.map((f) => ({
      pcb: f.pcb,
      group: f.group,
      isMain: f.pcb.startsWith('MCO.001.MBR.001v13'),
      stages: Object.entries(f.steps)
        .map(([name, seq]) => ({ name, seq }))
        .sort((a, b) => a.seq - b.seq),
    }));
  }
  if (project.id === MCO_PHOD_PROJECT_ID) {
    return MCO_PHOD_BOARD_FLOWS.map((f) => ({
      pcb: f.pcb,
      group: f.group,
      isMain: f.pcb.startsWith('MCO.002.MBR.001v1'),
      stages: Object.entries(f.steps)
        .map(([name, seq]) => ({ name, seq }))
        .sort((a, b) => a.seq - b.seq),
    }));
  }
  return [
    {
      pcb: project.name,
      group: 'Chính',
      isMain: true,
      stages: project.stations.map((s) => ({ seq: s.seq, name: s.name })),
    },
  ];
}

function normalizeCategory(raw: string): MaterialCategory {
  const lower = raw.trim().toLowerCase();
  if (!lower) return 'Linh kiện điện tử';
  const exact = MATERIAL_CATEGORIES.find((c) => c.toLowerCase() === lower);
  if (exact) return exact;
  if (lower.includes('pcb') || lower.includes('bo mạch') || lower.includes('board')) {
    return 'PCB / Bo mạch';
  }
  if (lower.includes('cơ khí') || lower.includes('vỏ') || lower.includes('nhựa') || lower.includes('ốc') || lower.includes('vít') || lower.includes('screw') || lower.includes('mech')) {
    return 'Cơ khí / Vỏ';
  }
  if (lower.includes('keo') || lower.includes('glue') || lower.includes('thiếc') || lower.includes('solder') || lower.includes('laq') || lower.includes('hóa chất') || lower.includes('flux')) {
    return 'Keo / Hóa chất / Thiếc';
  }
  if (lower.includes('dây') || lower.includes('cáp') || lower.includes('cable') || lower.includes('conn') || lower.includes('wire')) {
    return 'Dây / Cáp / Connector';
  }
  if (lower.includes('đóng gói') || lower.includes('pkg') || lower.includes('hộp') || lower.includes('tem') || lower.includes('label') || lower.includes('box') || lower.includes('pack')) {
    return 'Đóng gói / Tem nhãn';
  }
  if (lower.includes('phụ') || lower.includes('consum')) {
    return 'Vật tư phụ';
  }
  return 'Linh kiện điện tử';
}

export function parseBomCsv(csvText: string): BomItem[] {
  const grid = parseCsvRows(csvText);
  if (grid.length < 2) {
    throw new Error('Tệp CSV cần có dòng tiêu đề và ít nhất 1 dòng vật liệu.');
  }

  const headers = grid[0].map((h) => h.replace(/\u00a0/g, ' ').trim().toLowerCase());
  const findCol = (candidates: string[]) => {
    for (const c of candidates) {
      const idx = headers.findIndex((h) => h === c || h.includes(c));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idxPcb = findCol(['pcb', 'mã mạch', 'bo mạch', 'board', 'cụm mạch']);
  const idxStage = findCol(['stage', 'công đoạn', 'process', 'bước']);
  const idxPn = findCol(['part number', 'partnumber', 'p/n', 'mã vật liệu', 'mã vl', 'sku', 'code']);
  const idxName = findCol(['material name', 'tên vật liệu', 'tên vl', 'name', 'mô tả', 'description']);
  const idxCat = findCol(['category', 'nhóm', 'loại']);
  const idxQty = findCol(['qty', 'quantity', 'định mức', 'số lượng', 'sl']);
  const idxUnit = findCol(['unit', 'đơn vị', 'đvt', 'uom']);
  const idxScrap = findCol(['scrap', 'hao hụt', 'loss']);
  const idxSupplier = findCol(['supplier', 'nhà cung cấp', 'ncc', 'vendor']);
  const idxSpec = findCol(['spec', 'mã spec']);
  const idxNote = findCol(['note', 'ghi chú', 'remark']);

  if (idxPcb === -1 && idxStage === -1 && idxPn === -1 && idxName === -1) {
    throw new Error(
      'Không nhận diện được cột BOM. Hãy đảm bảo tệp có các cột như: PCB, Công đoạn, Mã vật liệu, Tên vật liệu, Định mức, Đơn vị.'
    );
  }

  const items: BomItem[] = [];
  for (let i = 1; i < grid.length; i++) {
    const r = grid[i];
    if (!r || r.every((cell) => !cell.trim())) continue;
    const partNumber = (idxPn >= 0 ? r[idxPn] : '')?.trim() || '';
    const name = (idxName >= 0 ? r[idxName] : '')?.trim() || '';
    if (!partNumber && !name) continue;

    const pcb = (idxPcb >= 0 ? r[idxPcb] : '')?.trim() || 'Chung';
    const stage = (idxStage >= 0 ? r[idxStage] : '')?.trim() || 'Chưa gán công đoạn';
    const qtyRaw = idxQty >= 0 ? r[idxQty] ?? '1' : '1';
    const qty = parseNormNumber(qtyRaw);
    const scrapRaw = idxScrap >= 0 ? r[idxScrap] ?? '' : '';
    const scrapVal = scrapRaw.trim() ? parseNormNumber(scrapRaw) : undefined;

    items.push({
      id: generateId('bom'),
      pcb,
      stage,
      partNumber: partNumber || `VL-${i}`,
      name: name || partNumber,
      category: normalizeCategory(idxCat >= 0 ? r[idxCat] ?? '' : ''),
      qtyPerUnit: qty > 0 ? qty : 1,
      unit: (idxUnit >= 0 ? r[idxUnit] : '')?.trim() || 'pcs',
      scrapFactorPct: scrapVal,
      supplier: (idxSupplier >= 0 ? r[idxSupplier] : '')?.trim() || undefined,
      specCode: (idxSpec >= 0 ? r[idxSpec] : '')?.trim() || undefined,
      note: (idxNote >= 0 ? r[idxNote] : '')?.trim() || undefined,
    });
  }

  if (items.length === 0) {
    throw new Error('Không tìm thấy dòng vật liệu hợp lệ nào trong tệp CSV.');
  }

  return items;
}

export function downloadBomTemplateCsv(project: NpiProject): void {
  const options = getProjectPcbOptions(project);
  const firstPcb = options[0]?.pcb ?? project.name;
  const firstStage = options[0]?.stages[0]?.name ?? 'SMT';

  downloadCsv(
    `${project.code}_BOM_Template.csv`,
    [
      'PCB',
      'Process Stage',
      'Part Number',
      'Material Name',
      'Category',
      'Standard Qty',
      'Unit',
      'Supplier',
      'Spec Code',
      'Notes',
    ],
    [
      [
        firstPcb,
        firstStage,
        '',
        '',
        'Electronic Component',
        '',
        'pcs',
        '',
        '',
        'Fill in material details and import back into Bill of Material',
      ],
    ]
  );
}

export function exportBomCsv(project: NpiProject, items: BomItem[]): void {
  downloadCsv(
    `${project.code}_BOM_${new Date().toISOString().slice(0, 10)}.csv`,
    [
      'PCB',
      'Process Stage',
      'Part Number',
      'Material Name',
      'Category',
      'Standard Qty',
      'Unit',
      'Supplier',
      'Spec Code',
      'Notes',
    ],
    items.map((item) => [
      item.pcb,
      item.stage,
      item.partNumber,
      item.name,
      item.category,
      item.qtyPerUnit,
      item.unit,
      item.supplier ?? '',
      item.specCode ?? '',
      item.note ?? '',
    ])
  );
}

export function formatBomQty(val: number): string {
  if (!Number.isFinite(val)) return '0';
  return val.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
}
