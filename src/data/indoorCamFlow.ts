export type IndoorCamBoardGroup = 'MB1' | 'PW1' | 'IRL' | 'MIC' | 'Khác';

export interface IndoorCamBoardFlow {
  product: string;
  pcb: string;
  group: IndoorCamBoardGroup;
  steps: Record<string, number>;
}

/**
 * 18 active process columns from IndoorCam_Information CSV,
 * ordered left-to-right to match actual manufacturing sequence.
 */
export const INDOORCAM_PROCESS_COLUMNS: string[] = [
  'SMT',
  'QC SMT',
  'DIP',
  'QC DIP',
  'CNC CUTING',
  'DIP2',
  'QC DIP2',
  'HARD TEST',
  'Focusing',
  'Wifi Calibration',
  'ASSEMBLY',
  'CALIBRATION',
  'Chart Test',
  'SOUND TEST',
  'TESTROOM',
  'LONG TEST',
  'QC',
  'PKG',
];

export const INDOORCAM_BOARD_FLOWS: IndoorCamBoardFlow[] = [
  {
    product: 'IndoorCam',
    pcb: 'HC.001.MB1.001v9',
    group: 'MB1',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      DIP: 3,
      'CNC CUTING': 4,
      DIP2: 5,
      'QC DIP2': 6,
      'HARD TEST': 7,
      Focusing: 8,
      ASSEMBLY: 9,
      CALIBRATION: 10,
      'Chart Test': 11,
      'SOUND TEST': 12,
      TESTROOM: 13,
      'LONG TEST': 14,
      QC: 15,
      PKG: 16,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'HC.001.PW1.001v14_8XX',
    group: 'PW1',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      DIP: 3,
      'QC DIP': 4,
      'CNC CUTING': 5,
      'HARD TEST': 6,
      ASSEMBLY: 7,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'HC.001.PW1.001v14_9XX',
    group: 'PW1',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      DIP: 3,
      'QC DIP': 4,
      'CNC CUTING': 5,
      'HARD TEST': 6,
      ASSEMBLY: 7,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'HC.001.IRL.001v5_IC_8EU_HRD',
    group: 'IRL',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      'HARD TEST': 3,
      ASSEMBLY: 4,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'HC.001.IRL.001v5',
    group: 'IRL',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      'HARD TEST': 3,
      ASSEMBLY: 4,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'HC.001.MIC.001v3',
    group: 'MIC',
    steps: {
      SMT: 1,
      'QC SMT': 2,
      'HARD TEST': 3,
      ASSEMBLY: 4,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'Front',
    group: 'Khác',
    steps: {},
  },
  {
    product: 'IndoorCam',
    pcb: 'Stand',
    group: 'Khác',
    steps: {
      QC: 1,
    },
  },
];

export function getOrderedBoardSteps(flow: IndoorCamBoardFlow): { seq: number; name: string }[] {
  return Object.entries(flow.steps)
    .map(([name, seq]) => ({ name, seq }))
    .sort((a, b) => a.seq - b.seq);
}

export interface IndoorCamNormingRow {
  product: string;
  pcb: string;
  group: IndoorCamBoardGroup;
  cycleTimes: Record<string, number>;
}

/**
 * Active norming columns from the attached IndoorCam Information (norming sheet) screenshot.
 */
export const INDOORCAM_NORMING_COLUMNS: string[] = [
  'DIP',
  'OPTICS ASM',
  'HARD TEST',
  'Focusing',
  'Wifi Calibration',
  'PreASM',
  'ASSEMBLY',
  'CALIBRATION',
  'Chart Test',
  'LONG TEST',
  'TESTROOM',
  'QC',
  'PKG',
];

export const INDOORCAM_NORMING_ROWS: IndoorCamNormingRow[] = [
  {
    product: 'IndoorCam',
    pcb: 'HC.001.MB1.001v9',
    group: 'MB1',
    cycleTimes: {
      'OPTICS ASM': 188.1958763,
      'HARD TEST': 66,
      Focusing: 120,
      ASSEMBLY: 910,
      CALIBRATION: 61,
      'Chart Test': 154,
      'LONG TEST': 48,
      TESTROOM: 142,
      QC: 245.5,
      PKG: 196,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'HC.001.PW1.001v13',
    group: 'PW1',
    cycleTimes: {
      DIP: 59.75,
      'HARD TEST': 155.7,
      'Wifi Calibration': 108,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'HC.001.PW1.001v14_8XX',
    group: 'PW1',
    cycleTimes: {
      DIP: 59.75,
      'HARD TEST': 155.7,
      'Wifi Calibration': 108,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'HC.001.PW1.001v14_9XX',
    group: 'PW1',
    cycleTimes: {
      DIP: 59.75,
      'HARD TEST': 155.7,
      'Wifi Calibration': 108,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'HC.001.IRL.001v5',
    group: 'IRL',
    cycleTimes: {
      'HARD TEST': 29.5,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'HC.001.MIC.001v3',
    group: 'MIC',
    cycleTimes: {
      'HARD TEST': 22.5,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'Stand',
    group: 'Khác',
    cycleTimes: {
      'HARD TEST': 0,
      PreASM: 100,
      ASSEMBLY: 100,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'КО фіксація Stand (дільниця QC)',
    group: 'Khác',
    cycleTimes: {
      'HARD TEST': 0,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'metal_ScrewBall',
    group: 'Khác',
    cycleTimes: {
      'HARD TEST': 0,
      PreASM: 17,
    },
  },
  {
    product: 'IndoorCam',
    pcb: 'Монтажний комплект (IndoorCam)',
    group: 'Khác',
    cycleTimes: {},
  },
];
