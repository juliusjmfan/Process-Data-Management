import { NpiProject } from '../types/npi';
import {
  INDOORCAM_PROJECT_ID,
  MB1_FLOW_SEED_VERSION,
  MCO_OUTDOOR_PROJECT_ID,
  MCO_PHOD_PROJECT_ID,
  SEED_PROJECTS,
} from '../data/seedProjects';

const STORAGE_KEY = 'procflow_npi_projects_v1';
const MB1_SYNC_KEY = 'procflow_mb1_flow_sync_v1';
const CLEANUP_SYNC_KEY = 'procflow_projects_cleanup_v1';
const CLEANUP_VERSION = 'only-npi-hc-001-v1';
const POC_REMOVAL_KEY = 'procflow_remove_poc_v1';
const MCO_ADD_KEY = 'procflow_add_mco_outdoor_v1';
const LONG_TEST_RENAME_KEY = 'procflow_rename_long_test_v1';

export function loadProjectsFromStorage(): NpiProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(MB1_SYNC_KEY, MB1_FLOW_SEED_VERSION);
      localStorage.setItem(CLEANUP_SYNC_KEY, CLEANUP_VERSION);
      localStorage.setItem(POC_REMOVAL_KEY, 'done');
      localStorage.setItem(MCO_ADD_KEY, 'done');
      localStorage.setItem(LONG_TEST_RENAME_KEY, 'done');
      return SEED_PROJECTS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      localStorage.setItem(MB1_SYNC_KEY, MB1_FLOW_SEED_VERSION);
      localStorage.setItem(CLEANUP_SYNC_KEY, CLEANUP_VERSION);
      localStorage.setItem(POC_REMOVAL_KEY, 'done');
      localStorage.setItem(MCO_ADD_KEY, 'done');
      localStorage.setItem(LONG_TEST_RENAME_KEY, 'done');
      return SEED_PROJECTS;
    }

    const indoorCamSeed = SEED_PROJECTS.find((p) => p.id === INDOORCAM_PROJECT_ID);
    let existing = parsed as NpiProject[];
    const syncedVersion = localStorage.getItem(MB1_SYNC_KEY);
    const cleanupVersion = localStorage.getItem(CLEANUP_SYNC_KEY);

    if (cleanupVersion !== CLEANUP_VERSION) {
      const kept = existing.filter(
        (p) => p && (p.id === INDOORCAM_PROJECT_ID || p.code === 'NPI-HC-001')
      );
      existing = kept.length > 0 ? kept : indoorCamSeed ? [indoorCamSeed] : SEED_PROJECTS;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
      localStorage.setItem(CLEANUP_SYNC_KEY, CLEANUP_VERSION);
    }

    if (indoorCamSeed && !existing.some((p) => p && p.id === INDOORCAM_PROJECT_ID)) {
      localStorage.setItem(MB1_SYNC_KEY, MB1_FLOW_SEED_VERSION);
      return [indoorCamSeed, ...existing];
    }

    if (indoorCamSeed && syncedVersion !== MB1_FLOW_SEED_VERSION) {
      existing = existing.map((p) => {
        if (p.id !== INDOORCAM_PROJECT_ID) return p;
        // Preserve any user-entered workElements matched by spec/name when updating MB1 v9 flow
        const prevElementsByKey = new Map<string, typeof p.stations[number]['workElements']>();
        for (const st of p.stations) {
          if (st.workElements && st.workElements.length > 0) {
            if (st.wiRef) prevElementsByKey.set(st.wiRef, st.workElements);
            prevElementsByKey.set(st.name.toLowerCase(), st.workElements);
          }
        }
        return {
          ...p,
          summary: indoorCamSeed.summary,
          documents: indoorCamSeed.documents,
          updatedAt: indoorCamSeed.updatedAt,
          stations: indoorCamSeed.stations.map((st) => {
            const preserved =
              (st.wiRef && prevElementsByKey.get(st.wiRef)) ||
              prevElementsByKey.get(st.name.toLowerCase());
            return preserved ? { ...st, workElements: preserved } : st;
          }),
        };
      });
      localStorage.setItem(MB1_SYNC_KEY, MB1_FLOW_SEED_VERSION);
    }

    if (localStorage.getItem(POC_REMOVAL_KEY) !== 'done') {
      const normalizePhase = (ph: string) => (ph === 'POC' ? 'EVT' : ph) as NpiProject['phase'];
      existing = existing.map((p) => ({
        ...p,
        phase: normalizePhase(p.phase),
        gateCriteria: (p.gateCriteria ?? []).filter((c) => (c.phase as string) !== 'POC'),
        ecns: (p.ecns ?? []).map((e) => ({ ...e, phase: normalizePhase(e.phase) })),
        issues: (p.issues ?? []).map((i) => ({ ...i, phase: normalizePhase(i.phase) })),
        documents: (p.documents ?? []).map((d) => ({ ...d, phase: normalizePhase(d.phase) })),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
      localStorage.setItem(POC_REMOVAL_KEY, 'done');
    }

    if (localStorage.getItem(MCO_ADD_KEY) !== 'done') {
      const mcoSeeds = SEED_PROJECTS.filter(
        (p) => p.id === MCO_OUTDOOR_PROJECT_ID || p.id === MCO_PHOD_PROJECT_ID
      );
      const existingIds = new Set(existing.map((p) => p.id));
      const toAppend = mcoSeeds.filter((s) => !existingIds.has(s.id));
      if (toAppend.length > 0) {
        existing = [...existing, ...toAppend];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
      }
      localStorage.setItem(MCO_ADD_KEY, 'done');
    }

    if (localStorage.getItem(LONG_TEST_RENAME_KEY) !== 'done') {
      const renameStage = (val?: string) =>
        val && val.trim().toUpperCase() === 'LONG' ? 'LONG TEST' : val;
      existing = existing.map((p) => ({
        ...p,
        stations: (p.stations ?? []).map((st) => ({
          ...st,
          name: st.name.trim().toUpperCase() === 'LONG' ? 'LONG TEST' : st.name,
          keyOutputs: st.keyOutputs?.replace(/\bLONG\b(?! TEST)/g, 'LONG TEST') ?? st.keyOutputs,
          notes: st.notes?.replace(/\bLONG\b(?! TEST)/g, 'LONG TEST'),
        })),
        bomItems: p.bomItems?.map((b) => ({
          ...b,
          stage: renameStage(b.stage) ?? b.stage,
        })),
        documents: (p.documents ?? []).map((d) => ({
          ...d,
          stage: renameStage(d.stage),
        })),
        fixtures: (p.fixtures ?? []).map((f) => ({
          ...f,
          stage: renameStage(f.stage),
        })),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
      localStorage.setItem(LONG_TEST_RENAME_KEY, 'done');
    }

    return existing;
  } catch {
    return SEED_PROJECTS;
  }
}

export function saveProjectsToStorage(projects: NpiProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch (err) {
    console.error('Không thể lưu dữ liệu vào bộ nhớ trình duyệt:', err);
  }
}

export function resetStorageToSeed(): NpiProject[] {
  saveProjectsToStorage(SEED_PROJECTS);
  return SEED_PROJECTS;
}
