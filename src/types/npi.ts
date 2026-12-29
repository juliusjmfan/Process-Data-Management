export type NpiPhase = 'EVT' | 'DVT' | 'PVT' | 'MP';

export type StationType =
  | 'SMT'
  | 'Gia công'
  | 'Lắp ráp'
  | 'Kiểm tra / Test'
  | 'Hiệu chuẩn'
  | 'Đóng gói'
  | 'Rework';

export type ActionPriority = 'H' | 'M' | 'L';

export type WorkStatus = 'Mở' | 'Đang xử lý' | 'Đã xác minh' | 'Đóng';

export type EcnStatus = 'Nháp' | 'Chờ duyệt' | 'Đã phê duyệt' | 'Đã triển khai' | 'Từ chối';

export type DocStatus = 'Nháp' | 'Đang review' | 'Hiệu lực' | 'Lỗi thời';

export type FixtureStatus = 'Đạt chuẩn' | 'Chờ hiệu chuẩn' | 'Đang chế tạo' | 'Bảo trì';

export type IssueSeverity = 'Critical' | 'Major' | 'Minor';

export type NavigationTab =
  | 'overview'
  | 'pfd'
  | 'production-plan'
  | 'bom'
  | 'pfmea'
  | 'control-plan'
  | 'changes'
  | 'documents'
  | 'fixtures';

export interface GateCriterion {
  id: string;
  phase: NpiPhase;
  category: string;
  label: string;
  target: string;
  completed: boolean;
  owner: string;
  note?: string;
}

export type WorkElementCategory = 'VA' | 'NVA' | 'Wait';

export interface WorkElement {
  id: string;
  seq: number;
  name: string;
  category: WorkElementCategory;
  standardSec: number; // Thời gian mốc gốc / trước khi sửa (s)
  actualSec: number; // Thời gian thực tế / sau khi sửa (s)
  tool?: string;
  note?: string;
}

export interface ProcessStation {
  id: string;
  seq: number;
  code: string; // e.g., OP-10
  name: string;
  type: StationType;
  equipment: string;
  fixtureIds: string[];
  cycleTimeSec: number;
  setupTimeMin: number;
  operators: number;
  fpyTarget: number; // %
  fpyActual: number; // %
  scrapRate: number; // %
  wipLimit: number;
  wiRef: string;
  wiRev: string;
  keyInputs: string;
  keyOutputs: string;
  notes?: string;
  workElements?: WorkElement[];
}

export interface PfmeaItem {
  id: string;
  stationId: string;
  processFunction: string;
  failureMode: string;
  failureEffect: string;
  severity: number; // 1-10
  potentialCause: string;
  preventionControl: string;
  occurrence: number; // 1-10
  detectionControl: string;
  detection: number; // 1-10
  recommendedAction: string;
  owner: string;
  targetDate: string;
  status: WorkStatus;
  revisedSeverity?: number;
  revisedOccurrence?: number;
  revisedDetection?: number;
  actionTaken?: string;
}

export interface ControlPlanItem {
  id: string;
  stationId: string;
  charCode: string; // e.g., CTQ-01
  characteristic: string;
  isCtq: boolean;
  charType: 'Sản phẩm' | 'Quy trình';
  unit: string;
  nominal: number;
  lsl: number;
  usl: number;
  gauge: string;
  sampleSize: string;
  frequency: string;
  controlMethod: string;
  reactionPlan: string;
  samples: number[];
}

export interface EcnRecord {
  id: string;
  code: string;
  title: string;
  phase: NpiPhase;
  affectedStationIds: string[];
  changeType: 'Thiết bị / Jig' | 'Thông số quy trình' | 'Tài liệu WI' | 'Vật liệu / BOM' | 'Layout chuyền';
  impact: 'Thấp' | 'Trung bình' | 'Cao';
  status: EcnStatus;
  effectiveDate: string;
  owner: string;
  beforeSummary: string;
  afterSummary: string;
  reason: string;
}

export interface BuildIssue {
  id: string;
  code: string;
  title: string;
  phase: NpiPhase;
  stationId: string;
  severity: IssueSeverity;
  status: WorkStatus;
  owner: string;
  dueDate: string;
  qtyAffected: number;
  rootCause: string;
  containment: string;
  correctiveAction: string;
}

export interface ProcessDocument {
  id: string;
  code: string;
  title: string;
  docType: 'PFD' | 'PFMEA' | 'Control Plan' | 'SOP / WI' | 'MSA Report' | 'FAI Report' | 'Packing Spec';
  phase: NpiPhase;
  revision: string;
  owner: string;
  status: DocStatus;
  updatedAt: string;
  stage?: string;
  linkedStationId?: string;
  externalUrl?: string;
}

export interface FixtureDocumentMeta {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  uploadedAt: string;
  fixtureId?: string;
  note?: string;
}

export interface FixtureAsset {
  id: string;
  code: string;
  name: string;
  stationId: string;
  stage?: string;
  maker: string;
  qtyRequired: number;
  qtyAvailable: number;
  nextCalibration: string;
  status: FixtureStatus;
  grrPercent?: number;
  documents?: FixtureDocumentMeta[];
}

export type MaterialCategory =
  | 'Linh kiện điện tử'
  | 'PCB / Bo mạch'
  | 'Cơ khí / Vỏ'
  | 'Keo / Hóa chất / Thiếc'
  | 'Dây / Cáp / Connector'
  | 'Đóng gói / Tem nhãn'
  | 'Vật tư phụ';

export interface BomDocumentMeta {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  uploadedAt: string;
  note?: string;
}

export interface BomItem {
  id: string;
  pcb: string;
  stage: string;
  partNumber: string;
  name: string;
  category: MaterialCategory;
  qtyPerUnit: number;
  unit: string;
  scrapFactorPct?: number;
  supplier?: string;
  specCode?: string;
  note?: string;
  documents?: BomDocumentMeta[];
}

export interface NpiProject {
  id: string;
  code: string;
  name: string;
  productFamily: string;
  customerOrLine: string;
  phase: NpiPhase;
  phaseTargetDate: string;
  processOwner: string;
  taktTimeSec: number;
  shiftHours: number;
  dailyDemand: number;
  pilotBuildQty: number;
  targetFpy: number;
  summary: string;
  createdAt: string;
  updatedAt: string;
  gateCriteria: GateCriterion[];
  stations: ProcessStation[];
  pfmea: PfmeaItem[];
  controlPlan: ControlPlanItem[];
  ecns: EcnRecord[];
  issues: BuildIssue[];
  documents: ProcessDocument[];
  fixtures: FixtureAsset[];
  fixtureDocuments?: FixtureDocumentMeta[];
  bomItems?: BomItem[];
}

export type ShiftType = 'Day' | 'Night';

export interface ManufacturingShiftSlot {
  key: string; // `${dateIso}|${shift}`
  dateIso: string; // YYYY-MM-DD
  shift: ShiftType;
}

export interface ManufacturingPlanEntry {
  id: string;
  stage: string;
  name1c: string;
  nameEn: string;
  specCode: string;
  status: string;
  fpArticle: string;
  lastStep: string;
  productLabel: string;
  planKey: 'plan' | 'fact';
  normKey: string;
  normName: string;
  normSec: number;
  normRaw: string;
  notAtProdStat: boolean;
  transferDate: string;
  isLegacyPcb?: boolean;
  zeroMarkerKeys?: string[];
  schedule: Record<string, number>; // slotKey -> qty (> 0)
}

export interface ManufacturingPlanState {
  sourceFileName: string;
  updatedAt: string;
  dateRange: { fromIso: string; toIso: string };
  shiftSlots: ManufacturingShiftSlot[];
  rows: ManufacturingPlanEntry[];
}

