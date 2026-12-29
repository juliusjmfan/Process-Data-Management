import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Download,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { NpiProject, ProcessStation, WorkElement, WorkElementCategory } from '../types/npi';
import {
  calculateWorkElementSummary,
  downloadCsv,
  generateId,
  isMb1Station,
} from '../utils/processMath';
import { formatCycleTime } from '../utils/normingCsv';
import { WorkElementCompareChart } from '../components/ProcessCharts';
import { Drawer } from '../components/Modal';
import { IndoorCamFlowTable } from '../components/IndoorCamFlowTable';
import {
  INDOORCAM_PROJECT_ID,
  MCO_OUTDOOR_PROJECT_ID,
  MCO_PHOD_PROJECT_ID,
} from '../data/seedProjects';

interface Mb1CycleViewProps {
  project: NpiProject;
  onUpdateProject: (updated: NpiProject) => void;
  onSelectStationDrawer: (stationId: string) => void;
  embedded?: boolean;
  externalOpenStationId?: string | null;
  onClearExternalOpenStation?: () => void;
}

const CATEGORIES: { value: WorkElementCategory; label: string }[] = [
  { value: 'VA', label: 'VA · Giá trị gia tăng' },
  { value: 'NVA', label: 'NVA · Phụ trợ / Thao tác' },
  { value: 'Wait', label: 'Chờ · Máy / Keo / Kiểm' },
];

export function Mb1CycleView({
  project,
  onUpdateProject,
  onSelectStationDrawer,
  embedded = false,
  externalOpenStationId = null,
  onClearExternalOpenStation,
}: Mb1CycleViewProps) {
  const mb1Stations = useMemo(
    () => project.stations.filter((st) => isMb1Station(st)),
    [project.stations]
  );

  const [scope, setScope] = useState<'mb1' | 'all'>(() =>
    mb1Stations.length > 0 ? 'mb1' : 'all'
  );

  const visibleStations =
    scope === 'mb1' && mb1Stations.length > 0 ? mb1Stations : project.stations;

  // Null on initial load so NO comparison data is visible on the outer screen
  const [openStationId, setOpenStationId] = useState<string | null>(null);

  useEffect(() => {
    if (!externalOpenStationId) return;
    if (!mb1Stations.some((s) => s.id === externalOpenStationId)) {
      setScope('all');
    }
    setOpenStationId(externalOpenStationId);
    const el = document.getElementById('process-detail-section');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    onClearExternalOpenStation?.();
  }, [externalOpenStationId, mb1Stations, onClearExternalOpenStation]);

  const activeStation: ProcessStation | null = openStationId
    ? project.stations.find((s) => s.id === openStationId) ?? null
    : null;

  const [newForm, setNewForm] = useState({
    name: '',
    category: 'VA' as WorkElementCategory,
    standardSec: '',
    actualSec: '',
    tool: '',
    note: '',
  });

  const [feedback, setFeedback] = useState<string | null>(null);
  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2400);
  };

  // Outer-view totals ONLY (no baseline/delta comparison exposed here)
  const boardSummary = useMemo(() => {
    let totalCt = 0;
    let totalElements = 0;
    let bottleneckCt = 0;
    let bottleneckCode = '';

    for (const st of visibleStations) {
      totalCt += st.cycleTimeSec;
      totalElements += st.workElements?.length ?? 0;
      if (st.cycleTimeSec > bottleneckCt) {
        bottleneckCt = st.cycleTimeSec;
        bottleneckCode = st.code;
      }
    }

    return {
      totalCt: Number(totalCt.toFixed(2)),
      totalElements,
      bottleneckCt: Number(bottleneckCt.toFixed(2)),
      bottleneckCode,
    };
  }, [visibleStations]);

  const activeSummary = activeStation ? calculateWorkElementSummary(activeStation) : null;
  const activeElements = activeStation?.workElements ?? [];

  const updateStationElements = (stationId: string, nextElements: WorkElement[]) => {
    const normalized = nextElements.map((el, idx) => ({ ...el, seq: idx + 1 }));
    onUpdateProject({
      ...project,
      stations: project.stations.map((st) =>
        st.id === stationId ? { ...st, workElements: normalized } : st
      ),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const handleAddElement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStation || !newForm.name.trim()) return;
    const std = Math.max(0, Number(newForm.standardSec.replace(',', '.')) || 0);
    const act =
      newForm.actualSec.trim() === ''
        ? std
        : Math.max(0, Number(newForm.actualSec.replace(',', '.')) || 0);

    const added: WorkElement = {
      id: generateId('we'),
      seq: activeElements.length + 1,
      name: newForm.name.trim(),
      category: newForm.category,
      standardSec: Number(std.toFixed(2)),
      actualSec: Number(act.toFixed(2)),
      tool: newForm.tool.trim() || undefined,
      note: newForm.note.trim() || undefined,
    };
    updateStationElements(activeStation.id, [...activeElements, added]);
    setNewForm({
      name: '',
      category: newForm.category,
      standardSec: '',
      actualSec: '',
      tool: '',
      note: '',
    });
  };

  const handleInlineChange = (
    elementId: string,
    patch: Partial<
      Pick<WorkElement, 'name' | 'category' | 'standardSec' | 'actualSec' | 'tool' | 'note'>
    >
  ) => {
    if (!activeStation) return;
    const next = activeElements.map((el) =>
      el.id === elementId ? { ...el, ...patch } : el
    );
    updateStationElements(activeStation.id, next);
  };

  const moveElement = (index: number, delta: number) => {
    if (!activeStation) return;
    const target = index + delta;
    if (target < 0 || target >= activeElements.length) return;
    const copy = [...activeElements];
    const tmp = copy[index];
    copy[index] = copy[target];
    copy[target] = tmp;
    updateStationElements(activeStation.id, copy);
  };

  const deleteElement = (elementId: string) => {
    if (!activeStation) return;
    updateStationElements(
      activeStation.id,
      activeElements.filter((el) => el.id !== elementId)
    );
  };

  const applyActualToStationCt = () => {
    if (!activeStation || !activeSummary || activeSummary.count === 0) return;
    onUpdateProject({
      ...project,
      stations: project.stations.map((st) =>
        st.id === activeStation.id
          ? { ...st, cycleTimeSec: activeSummary.actualTotal }
          : st
      ),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    flash(`Đã cập nhật CT ${activeStation.code} = ${formatCycleTime(activeSummary.actualTotal)}`);
  };

  const commitBaseline = () => {
    if (!activeStation || activeElements.length === 0) return;
    const next = activeElements.map((el) => ({
      ...el,
      standardSec: el.actualSec,
    }));
    updateStationElements(activeStation.id, next);
    flash(`Đã chốt thời gian thực tế làm mốc gốc mới cho ${activeStation.code}.`);
  };

  const exportCsv = () => {
    const rows: (string | number)[][] = [];
    for (const st of visibleStations) {
      const els = st.workElements ?? [];
      if (els.length === 0) {
        rows.push([
          st.code,
          st.name,
          st.cycleTimeSec,
          '',
          '',
          '',
          st.cycleTimeSec,
          st.cycleTimeSec,
          0,
          '',
          'Chưa nhập thao tác chi tiết',
        ]);
      } else {
        for (const el of els) {
          rows.push([
            st.code,
            st.name,
            st.cycleTimeSec,
            el.seq,
            el.name,
            el.category,
            el.standardSec,
            el.actualSec,
            Number((el.actualSec - el.standardSec).toFixed(2)),
            el.tool ?? '',
            el.note ?? '',
          ]);
        }
      }
    }
    downloadCsv(
      `${project.code}_${scope === 'mb1' ? 'MB1' : 'ALL'}_TimeStudy.csv`,
      [
        'Mã trạm',
        'Công đoạn',
        'CT / Norm trạm (s)',
        'STT thao tác',
        'Tên thao tác',
        'Phân loại',
        'Mốc gốc (s)',
        'Sau sửa (s)',
        'Chênh lệch (s)',
        'Dụng cụ / Jig',
        'Ghi chú',
      ],
      rows
    );
  };

  const totalMixSec =
    (activeSummary?.vaSec ?? 0) + (activeSummary?.nvaSec ?? 0) + (activeSummary?.waitSec ?? 0);

  return (
    <div
      id="process-detail-section"
      className={
        embedded
          ? 'space-y-6 border-t border-slate-200 pt-6'
          : 'animate-panel-in space-y-6'
      }
    >
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          {embedded ? (
            <h2 className="text-lg font-bold text-slate-900">
              Process Detail ·{' '}
              {project.id === MCO_OUTDOOR_PROJECT_ID
                ? 'Cycle Time mạch chính MBR (MCO.001.MBR.001v13 [8XX])'
                : project.id === MCO_PHOD_PROJECT_ID
                ? 'Cycle Time mạch chính MBR (MCO.002.MBR.001v1)'
                : scope === 'mb1' && mb1Stations.length > 0
                ? 'Cycle Time mạch chính MB1 (HC.001.MB1.001v9)'
                : 'Cycle Time các công đoạn'}
            </h2>
          ) : (
            <h1 className="text-xl font-bold text-slate-900">
              {project.id === MCO_OUTDOOR_PROJECT_ID
                ? 'Cycle Time mạch chính MBR (MCO.001.MBR.001v13 [8XX])'
                : project.id === MCO_PHOD_PROJECT_ID
                ? 'Cycle Time mạch chính MBR (MCO.002.MBR.001v1)'
                : scope === 'mb1' && mb1Stations.length > 0
                ? 'Cycle Time mạch chính MB1 (HC.001.MB1.001v9)'
                : 'Cycle Time các công đoạn'}
            </h1>
          )}
          <p className="mt-0.5 text-sm text-slate-500">
            Nhấn vào từng công đoạn để thêm thao tác chi tiết và xem biểu đồ đối chiếu trước / sau khi sửa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mb1Stations.length > 0 && (
            <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => {
                  setScope('mb1');
                  setOpenStationId(null);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  scope === 'mb1'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Chỉ MB1 ({mb1Stations.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  scope === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Toàn chuyền ({project.stations.length})
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất CSV thao tác
          </button>
        </div>
      </div>

      {/* Clean Outer KPIs (no comparison / delta values shown outside) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            Tổng Cycle Time hiện tại
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCycleTime(boardSummary.totalCt)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Trên {visibleStations.length} công đoạn{' '}
            {project.id === MCO_OUTDOOR_PROJECT_ID || project.id === MCO_PHOD_PROJECT_ID
              ? 'mạch chính MBR'
              : scope === 'mb1' && mb1Stations.length > 0
              ? 'mạch MB1'
              : 'chuyền'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            Công đoạn có CT cao nhất
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">
              {boardSummary.bottleneckCt > 0 ? formatCycleTime(boardSummary.bottleneckCt) : '0s'}
            </span>
            {boardSummary.bottleneckCode && (
              <span className="text-xs font-medium text-slate-500">
                {boardSummary.bottleneckCode}
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Takt Time mục tiêu: <span className="font-mono font-medium text-slate-700">{project.taktTimeSec}s</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            Tổng số thao tác đã khai báo
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {boardSummary.totalElements}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Bấm vào công đoạn để xem và chỉnh sửa
          </div>
        </div>
      </section>

      {/* Clean Station Cards (no comparison / delta values shown on outer view) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {visibleStations.map((st) => {
          const elementCount = st.workElements?.length ?? 0;
          const isOverTakt = project.taktTimeSec > 0 && st.cycleTimeSec > project.taktTimeSec;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setOpenStationId(st.id)}
              className={`group flex flex-col justify-between rounded-xl border bg-white p-4 text-left transition-colors hover:border-blue-400 ${
                isOverTakt ? 'border-red-200' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-slate-900">{st.code}</span>
                  <span className="text-slate-500">{st.keyOutputs || st.type}</span>
                </div>
                <div className="mt-2 line-clamp-2 text-sm font-medium text-slate-900">
                  {st.name}
                </div>
                {st.wiRef && (
                  <div className="mt-1 font-mono text-[11px] text-slate-500">
                    {st.wiRef}
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                <span
                  className={`font-mono text-sm font-semibold tabular-nums ${
                    isOverTakt
                      ? 'text-red-700'
                      : st.cycleTimeSec <= 0
                      ? 'text-slate-400'
                      : 'text-slate-900'
                  }`}
                >
                  {formatCycleTime(st.cycleTimeSec)}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 group-hover:text-blue-700">
                  <span className="font-mono">{elementCount} thao tác</span>
                  <ArrowRight className="h-3 w-3" />
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Process matrix for all supported product PCB variants */}
      {(project.id === INDOORCAM_PROJECT_ID ||
        project.id === MCO_OUTDOOR_PROJECT_ID ||
        project.id === MCO_PHOD_PROJECT_ID ||
        mb1Stations.length > 0) && (
        <IndoorCamFlowTable projectId={project.id} />
      )}

      {/* Station Detail & Comparison Drawer (Comparison data lives exclusively here) */}
      <Drawer
        open={!!activeStation}
        onClose={() => setOpenStationId(null)}
        title={activeStation ? `${activeStation.code} · ${activeStation.name}` : ''}
        subtitle={
          activeStation
            ? `${activeStation.keyOutputs || activeStation.type}${
                activeStation.wiRef ? ` · ${activeStation.wiRef}` : ''
              }`
            : undefined
        }
        widthClass="max-w-4xl"
      >
        {activeStation && activeSummary && (
          <div className="space-y-6">
            {feedback && (
              <div
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800"
              >
                {feedback}
              </div>
            )}

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-500">
                {activeStation.notes || 'Thêm hoặc sửa trực tiếp thời gian thao tác để xem đối chiếu.'}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const id = activeStation.id;
                    setOpenStationId(null);
                    onSelectStationDrawer(id);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Hồ sơ trạm
                </button>
                <button
                  type="button"
                  disabled={activeElements.length === 0}
                  onClick={commitBaseline}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Chốt làm mốc gốc
                </button>
                <button
                  type="button"
                  disabled={activeElements.length === 0}
                  onClick={applyActualToStationCt}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Check className="h-3.5 w-3.5" />
                  Áp dụng vào CT trạm
                </button>
              </div>
            </div>

            {/* Station Comparison KPI Strip */}
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-4">
              <div>
                <div className="text-slate-500">CT / Norm trạm</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {formatCycleTime(activeStation.cycleTimeSec)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Σ Thao tác gốc</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-slate-700 tabular-nums">
                  {activeElements.length > 0
                    ? formatCycleTime(activeSummary.standardTotal)
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Σ Sau sửa / Thực tế</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-blue-800 tabular-nums">
                  {activeElements.length > 0
                    ? formatCycleTime(activeSummary.actualTotal)
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Chênh lệch (Δ)</div>
                <div
                  className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
                    activeSummary.deltaSec < 0
                      ? 'text-emerald-700'
                      : activeSummary.deltaSec > 0
                      ? 'text-red-700'
                      : 'text-slate-900'
                  }`}
                >
                  {activeElements.length === 0
                    ? '—'
                    : activeSummary.deltaSec > 0
                    ? `+${activeSummary.deltaSec}s`
                    : `${activeSummary.deltaSec}s`}
                </div>
              </div>
            </div>

            {/* VA / NVA / Wait Mix */}
            {activeElements.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                  <span className="font-medium text-slate-900">
                    Cơ cấu thời gian thực tế (VA / NVA / Chờ)
                  </span>
                  <div className="flex flex-wrap gap-x-3 font-mono text-[11px] tabular-nums">
                    <span className="text-blue-800">VA {formatCycleTime(activeSummary.vaSec)}</span>
                    <span className="text-amber-700">NVA {formatCycleTime(activeSummary.nvaSec)}</span>
                    <span className="text-slate-600">Chờ {formatCycleTime(activeSummary.waitSec)}</span>
                  </div>
                </div>
                <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  {totalMixSec > 0 && (
                    <>
                      <div
                        className="bg-blue-700"
                        style={{ width: `${(activeSummary.vaSec / totalMixSec) * 100}%` }}
                      />
                      <div
                        className="bg-amber-500"
                        style={{ width: `${(activeSummary.nvaSec / totalMixSec) * 100}%` }}
                      />
                      <div
                        className="bg-slate-400"
                        style={{ width: `${(activeSummary.waitSec / totalMixSec) * 100}%` }}
                      />
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Operation Comparison Chart */}
            <section className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Biểu đồ đối chiếu từng thao tác (Trước sửa vs Sau sửa)
                </h3>
                <div className="flex items-center gap-3 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-3 rounded-full bg-slate-300" />
                    Trước sửa
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-3 rounded-full bg-emerald-600" />
                    Giảm
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-3 rounded-full bg-red-600" />
                    Tăng
                  </span>
                </div>
              </div>
              <WorkElementCompareChart elements={activeElements} />
            </section>

            {/* Inline Work Element Editor Table */}
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="w-10 px-2.5 py-2 font-semibold">#</th>
                    <th className="min-w-[180px] px-2.5 py-2 font-semibold">Tên thao tác</th>
                    <th className="w-24 px-2 py-2 font-semibold">Loại</th>
                    <th className="w-24 px-2 py-2 text-right font-semibold">Gốc (s)</th>
                    <th className="w-24 px-2 py-2 text-right font-semibold">Sau sửa (s)</th>
                    <th className="w-16 px-2 py-2 text-right font-semibold">Δ (s)</th>
                    <th className="min-w-[110px] px-2 py-2 font-semibold">Dụng cụ</th>
                    <th className="w-20 px-2 py-2 text-right font-semibold">Sửa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeElements.map((el, idx) => {
                    const delta = Number((el.actualSec - el.standardSec).toFixed(2));
                    return (
                      <tr key={el.id} className="hover:bg-slate-50/60">
                        <td className="px-2.5 py-1.5 font-mono text-slate-500">{el.seq}</td>
                        <td className="px-2.5 py-1.5">
                          <input
                            type="text"
                            value={el.name}
                            onChange={(e) => handleInlineChange(el.id, { name: e.target.value })}
                            className="w-full rounded border border-transparent bg-transparent px-1 py-1 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={el.category}
                            onChange={(e) =>
                              handleInlineChange(el.id, {
                                category: e.target.value as WorkElementCategory,
                              })
                            }
                            className="w-full rounded border border-transparent bg-transparent px-1 py-1 text-xs text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
                          >
                            {CATEGORIES.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.value}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={el.standardSec}
                            onChange={(e) =>
                              handleInlineChange(el.id, {
                                standardSec: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-right font-mono text-xs text-slate-700 tabular-nums focus:border-blue-700 focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={el.actualSec}
                            onChange={(e) =>
                              handleInlineChange(el.id, {
                                actualSec: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full rounded border border-blue-200 bg-blue-50/30 px-1.5 py-1 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-blue-700 focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td
                          className={`px-2 py-1.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            delta < 0
                              ? 'text-emerald-700'
                              : delta > 0
                              ? 'text-red-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {delta > 0 ? `+${delta}s` : `${delta}s`}
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={el.tool ?? ''}
                            placeholder="—"
                            onChange={(e) => handleInlineChange(el.id, { tool: e.target.value })}
                            className="w-full rounded border border-transparent bg-transparent px-1 py-1 text-xs text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => moveElement(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Lên"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveElement(idx, 1)}
                            disabled={idx === activeElements.length - 1}
                            aria-label="Xuống"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteElement(el.id)}
                            aria-label="Xóa thao tác"
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {activeElements.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                        Chưa có thao tác chi tiết nào. Dùng biểu mẫu ngay bên dưới để thêm dữ liệu.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Quick Add Work Element Form */}
            <form
              onSubmit={handleAddElement}
              className="grid grid-cols-1 gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-4 sm:grid-cols-12"
            >
              <label className="block sm:col-span-5">
                <span className="text-[11px] font-medium text-slate-600">Tên thao tác mới *</span>
                <input
                  type="text"
                  required
                  value={newForm.name}
                  onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
                  placeholder="Ví dụ: Đặt bo MB1 vào jig & kẹp định vị"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-700 focus:outline-none"
                />
              </label>
              <label className="block sm:col-span-3">
                <span className="text-[11px] font-medium text-slate-600">Phân loại</span>
                <select
                  value={newForm.category}
                  onChange={(e) =>
                    setNewForm({ ...newForm, category: e.target.value as WorkElementCategory })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs focus:border-blue-700 focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[11px] font-medium text-slate-600">Gốc (s) *</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={newForm.standardSec}
                  onChange={(e) => setNewForm({ ...newForm, standardSec: e.target.value })}
                  placeholder="0"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-right font-mono text-xs tabular-nums focus:border-blue-700 focus:outline-none"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[11px] font-medium text-slate-600">Sau sửa (s)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={newForm.actualSec}
                  onChange={(e) => setNewForm({ ...newForm, actualSec: e.target.value })}
                  placeholder="= gốc"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-right font-mono text-xs tabular-nums focus:border-blue-700 focus:outline-none"
                />
              </label>
              <label className="block sm:col-span-9">
                <span className="text-[11px] font-medium text-slate-600">Dụng cụ / Jig (tùy chọn)</span>
                <input
                  type="text"
                  value={newForm.tool}
                  onChange={(e) => setNewForm({ ...newForm, tool: e.target.value })}
                  placeholder="Mỏ hàn, tua-vít điện, jig định vị..."
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-700 focus:outline-none"
                />
              </label>
              <div className="flex items-end sm:col-span-3">
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm thao tác
                </button>
              </div>
            </form>
          </div>
        )}
      </Drawer>
    </div>
  );
}
