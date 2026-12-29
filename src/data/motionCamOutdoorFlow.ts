export type McoBoardGroup = 'MBR' | 'OVB' | 'PIR' | 'FLB' | 'Khác';

export interface McoBoardFlow {
  product: 'MotionCam Outdoor' | 'MotionCam Outdoor (PhOD)';
  pcb: string;
  group: McoBoardGroup;
  steps: Record<string, number>;
  note?: string;
}

export interface McoNormingRow {
  product: 'MotionCam Outdoor' | 'MotionCam Outdoor (PhOD)';
  pcb: string;
  group: McoBoardGroup;
  cycleTimes: Record<string, number>;
  specCode?: string;
  note?: string;
}

/**
 * Active process columns from the attached MotionCam Outdoor / (PhOD)
 * Process Flow matrix image, ordered left-to-right.
 */
export const MCO_PROCESS_COLUMNS: string[] = [
  'SMT',
  'QC SMT',
  'DIP',
  'SELECTIVE',
  'QC DIP',
  'LAQ',
  'HARD TEST',
  'Focussing',
  'ASSEMBLY',
  'LONG TEST',
  'TESTROOM',
  'QC',
  'PKG',
];

/**
 * Exact 14 rows for MotionCam Outdoor extracted from image_23f2353d.png.
 * Note: MCO.001.MBR.001v13 [8XX] / [9XX] preserve the exact step numbering shown
 * in the source sheet (1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12).
 */
export const MCO_OUTDOOR_BOARD_FLOWS: McoBoardFlow[] = [
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.OVB.001v4',
    group: 'OVB',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      DIP: 3,
      'HARD TEST': 4,
      Focussing: 5,
      LAQ: 6,
      ASSEMBLY: 7,
    },
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.OVB.001v5',
    group: 'OVB',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      DIP: 3,
      'HARD TEST': 4,
      Focussing: 5,
      LAQ: 6,
      ASSEMBLY: 7,
    },
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.OVB.001v6',
    group: 'OVB',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      DIP: 3,
      LAQ: 4,
      'HARD TEST': 5,
      ASSEMBLY: 6,
    },
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.OVB.001v7',
    group: 'OVB',
    steps: {},
    note: 'Không có bước công đoạn đánh dấu trong bảng gốc.',
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.OVB.001v8',
    group: 'OVB',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      DIP: 3,
      'HARD TEST': 4,
      Focussing: 5,
      LAQ: 6,
      ASSEMBLY: 7,
    },
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.MBR.001v5_[8XX]',
    group: 'MBR',
    steps: {},
    note: 'Không có bước công đoạn đánh dấu trong bảng gốc.',
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.MBR.001v5_[9XX]',
    group: 'MBR',
    steps: {},
    note: 'Không có bước công đoạn đánh dấu trong bảng gốc.',
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.MBR.001v11_[8XX]',
    group: 'MBR',
    steps: {},
    note: 'Không có bước công đoạn đánh dấu trong bảng gốc.',
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.MBR.001v11_[9XX]',
    group: 'MBR',
    steps: {},
    note: 'Không có bước công đoạn đánh dấu trong bảng gốc.',
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.MBR.001v13 [8XX]',
    group: 'MBR',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      SELECTIVE: 3,
      'QC DIP': 4,
      LAQ: 5,
      'HARD TEST': 7,
      ASSEMBLY: 8,
      'LONG TEST': 9,
      TESTROOM: 10,
      QC: 11,
      PKG: 12,
    },
    note: 'Bảng gốc đánh số 1–5 rồi nhảy sang 7–12 (bỏ trống số 6).',
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.MBR.001v13 [9XX]',
    group: 'MBR',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      SELECTIVE: 3,
      'QC DIP': 4,
      LAQ: 5,
      'HARD TEST': 7,
      ASSEMBLY: 8,
      'LONG TEST': 9,
      TESTROOM: 10,
      QC: 11,
      PKG: 12,
    },
    note: 'Bảng gốc đánh số 1–5 rồi nhảy sang 7–12 (bỏ trống số 6).',
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.PIR.001v3',
    group: 'PIR',
    steps: {},
    note: 'Không có bước công đoạn đánh dấu trong bảng gốc.',
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.PIR.001v5',
    group: 'PIR',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      DIP: 3,
      'QC DIP': 4,
      LAQ: 5,
      'HARD TEST': 6,
      ASSEMBLY: 7,
    },
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.FLB.001v4',
    group: 'FLB',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      'HARD TEST': 3,
      ASSEMBLY: 4,
    },
  },
];

/**
 * Exact 8 rows for MotionCam Outdoor (PhOD) extracted from image_23f2353d.png.
 */
export const MCO_PHOD_BOARD_FLOWS: McoBoardFlow[] = [
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.002.MBR.001v0',
    group: 'MBR',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      SELECTIVE: 3,
      'QC DIP': 4,
      LAQ: 5,
      'HARD TEST': 6,
      ASSEMBLY: 7,
      'LONG TEST': 8,
      TESTROOM: 9,
      QC: 10,
      PKG: 11,
    },
  },
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.002.MBR.001v0_[9XX]',
    group: 'MBR',
    steps: {},
    note: 'Không có bước công đoạn đánh dấu trong bảng gốc.',
  },
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.002.MBR.001v1',
    group: 'MBR',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      SELECTIVE: 3,
      'QC DIP': 4,
      LAQ: 5,
      'HARD TEST': 6,
      ASSEMBLY: 7,
      'LONG TEST': 8,
      TESTROOM: 9,
      QC: 10,
      PKG: 11,
    },
  },
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.002.MBR.001v1_[9XX]',
    group: 'MBR',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      SELECTIVE: 3,
      'QC DIP': 4,
      LAQ: 5,
      'HARD TEST': 6,
      ASSEMBLY: 7,
      'LONG TEST': 8,
      TESTROOM: 9,
      QC: 10,
      PKG: 11,
    },
  },
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.001.OVB.001v6',
    group: 'OVB',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      DIP: 3,
      LAQ: 4,
      'HARD TEST': 5,
      ASSEMBLY: 6,
    },
  },
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.001.OVB.001v8',
    group: 'OVB',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      DIP: 3,
      'HARD TEST': 4,
      Focussing: 5,
      LAQ: 6,
      ASSEMBLY: 7,
    },
  },
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.001.PIR.001v5',
    group: 'PIR',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      DIP: 3,
      'QC DIP': 4,
      LAQ: 5,
      'HARD TEST': 6,
      ASSEMBLY: 7,
    },
  },
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.001.FLB.001v4',
    group: 'FLB',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      'HARD TEST': 3,
      ASSEMBLY: 4,
    },
  },
];

export const MCO_NORMING_COLUMNS: string[] = [
  'SMT',
  'DIP',
  'SELECTIVE',
  'OPTICS ASM',
  'LAQ',
  'HARD TEST',
  'IMP ASM',
  'ASSEMBLY',
  'LONG TEST',
  'TESTROOM',
  'QC',
  'PKG',
  'MBOX',
];

/**
 * Verified Norm Cycle Times (s) extracted from
 * "Workcell UEA + Workcell B ManufacturingPlan VTP" CSV.
 */
export const MCO_OUTDOOR_NORMING_ROWS: McoNormingRow[] = [
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.MBR.001v13 [8XX]',
    group: 'MBR',
    specCode: '73297–73307',
    cycleTimes: {
      SMT: 13,
      SELECTIVE: 14.9,
      LAQ: 7,
      'HARD TEST': 97.25,
      ASSEMBLY: 434,
      'LONG TEST': 49.2,
      TESTROOM: 53.1615,
      QC: 110,
      PKG: 102.2,
      MBOX: 18.34,
    },
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MCO.001.MBR.001v13 [9XX]',
    group: 'MBR',
    specCode: '73311–73450',
    cycleTimes: {
      SMT: 0,
      SELECTIVE: 0,
      LAQ: 0,
      'HARD TEST': 0,
      ASSEMBLY: 0,
      'LONG TEST': 0,
      TESTROOM: 0,
      QC: 0,
      PKG: 5,
      MBOX: 0,
    },
    note: 'Định mức riêng chưa tách trong CSV (riêng PKG spec 73450 = 5s).',
  },
  {
    product: 'MotionCam Outdoor',
    pcb: 'MotionCam_Outdoor_Front_White_3part_assembly_test',
    group: 'Khác',
    specCode: '73132 / 73136',
    cycleTimes: {
      'IMP ASM': 53,
    },
  },
];

export const MCO_PHOD_NORMING_ROWS: McoNormingRow[] = [
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.002.MBR.001v1',
    group: 'MBR',
    specCode: '73123–73141',
    cycleTimes: {
      SMT: 14.2,
      SELECTIVE: 14.9,
      LAQ: 8.5,
      'HARD TEST': 71,
      ASSEMBLY: 434,
      'LONG TEST': 49.2,
      TESTROOM: 53.1615,
      QC: 105,
      PKG: 102.2,
      MBOX: 18.34,
    },
  },
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.002.MBR.001v1_[9XX]',
    group: 'MBR',
    specCode: '73142–74921',
    cycleTimes: {
      SMT: 0,
      SELECTIVE: 0,
      LAQ: 0,
      'HARD TEST': 0,
      ASSEMBLY: 0,
      'LONG TEST': 0,
      TESTROOM: 0,
      QC: 7,
      PKG: 0,
      MBOX: 0,
    },
    note: 'Định mức hầu hết để 0 trong CSV (QC PKG có giá trị 7s).',
  },
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.001.OVB.001v8',
    group: 'OVB',
    specCode: '73130 / 73131',
    cycleTimes: {
      SMT: 9.25,
      'OPTICS ASM': 262.119403,
      LAQ: 4.6,
    },
  },
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.001.PIR.001v5',
    group: 'PIR',
    specCode: '73126–73128',
    cycleTimes: {
      SMT: 0.833,
      DIP: 24.46,
      LAQ: 1.35,
      'HARD TEST': 22.4,
    },
  },
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'MCO.001.FLB.001v4',
    group: 'FLB',
    specCode: '73129',
    cycleTimes: {
      SMT: 1.6818,
      'HARD TEST': 30.8,
    },
  },
  {
    product: 'MotionCam Outdoor (PhOD)',
    pcb: 'Монтажний комплект (MCO)',
    group: 'Khác',
    specCode: '66386',
    cycleTimes: {
      PKG: 5,
    },
    note: 'COM PKG AUTO = 5s trong CSV.',
  },
];
