import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Download,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { NpiProject, ProcessStation, StationType } from '../types/npi';
import {
  calculateLineBalance,
  downloadCsv,
  formatNumber,
  generateId,
} from '../utils/processMath';
import {
  filterEntriesByModel,
  formatCycleTime,
  mapNormingEntriesToStations,
  NormingEntry,
  parseNormingCsv,
} from '../utils/normingCsv';
import { CycleTimeChart } from '../components/ProcessCharts';
import { Modal } from '../components/Modal';
import { Mb1CycleView } from './Mb1CycleView';

const STATION_TYPES: StationType[] = [
  'SMT',
  'Gia công',
  'Lắp ráp',
  'Kiểm tra / Test',
  'Hiệu chuẩn',
  'Đóng gói',
  'Rework',
];

interface PfdViewProps {
  project: NpiProject;
  onUpdateProject: (updated: NpiProject) => void;
  onSelectStation: (stationId: string) => void;
  externalTimeStudyStationId?: string | null;
  onClearExternalTimeStudyStation?: () => void;
}

const emptyStation = (nextSeq: number): ProcessStation => ({
  id: generateId('st'),
  seq: nextSeq,
  code: `OP-${nextSeq * 10}`,
  name: '',
  type: 'Lắp ráp',
  equipment: '',
  fixtureIds: [],
  cycleTimeSec: 30,
  setupTimeMin: 10,
  operators: 1,
  fpyTarget: 99.0,
  fpyActual: 99.0,
  scrapRate: 0.1,
  wipLimit: 15,
  wiRef: '',
  wiRev: 'Rev A',
  keyInputs: '',
  keyOutputs: '',
  notes: '',
});

export function PfdView({
  project,
  onUpdateProject,
  onSelectStation,
  externalTimeStudyStationId = null,
  onClearExternalTimeStudyStation,
}: PfdViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProcessStation | null>(null);
  const [form, setForm] = useState<ProcessStation>(() =>
    emptyStation(project.stations.length + 1)
  );
  const [viewMode, setViewMode] = useState<'flow' | 'table'>('flow');
  const [onlyPositiveCt, setOnlyPositiveCt] = useState(false);

  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [parsedEntries, setParsedEntries] = useState<NormingEntry[]>([]);
  const [modelQuery, setModelQuery] = useState('');
  const [modelOptions, setModelOptions] = useState<string[]>([]);
  const [includeZeroNorm, setIncludeZeroNorm] = useState(true);

  const hasZeroCtStations = project.stations.some((s) => s.cycleTimeSec <= 0);
  const visibleStations = useMemo(
    () =>
      onlyPositiveCt
        ? project.stations.filter((s) => s.cycleTimeSec > 0)
        : project.stations,
    [onlyPositiveCt, project.stations]
  );

  const matchedImportEntries = useMemo(
    () => filterEntriesByModel(parsedEntries, modelQuery),
    [parsedEntries, modelQuery]
  );

  const balance = calculateLineBalance(project.stations, project.taktTimeSec);

  const handleNormingFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const result = parseNormingCsv(String(reader.result || ''));
        setParsedEntries(result.entries);
        setModelOptions(result.modelLabels);
        const preferred =
          result.modelLabels.find((l) => l.toLowerCase() === 'indoorcam') ||
          result.modelLabels.find((l) =>
            project.name.toLowerCase().includes(l.toLowerCase())
          ) ||
          result.modelLabels[0] ||
          '';
        setModelQuery(preferred);
        setImportOpen(true);
      } catch (err) {
        setImportError(
          err instanceof Error ? err.message : 'Không thể đọc tệp CSV định mức.'
        );
        setParsedEntries([]);
        setImportOpen(true);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const applyNormingImport = () => {
    const nextStations = mapNormingEntriesToStations(matchedImportEntries, {
      includeZeroNorm,
    });
    if (nextStations.length === 0) return;
    const maxCt = Math.max(...nextStations.map((s) => s.cycleTimeSec), 0);
    const suggestedTakt = maxCt > 0 ? Math.max(project.taktTimeSec, Math.ceil(maxCt + 5)) : project.taktTimeSec;
    onUpdateProject({
      ...project,
      stations: nextStations,
      taktTimeSec: suggestedTakt,
      dailyDemand:
        suggestedTakt > 0
          ? Math.max(1, Math.round((project.shiftHours * 3600) / suggestedTakt))
          : project.dailyDemand,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setOnlyPositiveCt(false);
    setImportOpen(false);
  };

  const openAdd = () => {
    setEditing(null);
    setForm(emptyStation(project.stations.length + 1));
    setModalOpen(true);
  };

  const openEdit = (st: ProcessStation, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditing(st);
    setForm({ ...st });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) return;

    const cleaned: ProcessStation = {
      ...form,
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      cycleTimeSec: Math.max(0, Number(form.cycleTimeSec) || 0),
      setupTimeMin: Math.max(0, Number(form.setupTimeMin) || 0),
      operators: Math.max(1, Math.round(Number(form.operators) || 1)),
      fpyTarget: Math.min(100, Math.max(0, Number(form.fpyTarget) || 0)),
      fpyActual: Math.min(100, Math.max(0, Number(form.fpyActual) || 0)),
      scrapRate: Math.min(100, Math.max(0, Number(form.scrapRate) || 0)),
      wipLimit: Math.max(0, Math.round(Number(form.wipLimit) || 0)),
    };

    const nextStations = editing
      ? project.stations.map((s) => (s.id === editing.id ? cleaned : s))
      : [...project.stations, cleaned];

    onUpdateProject({
      ...project,
      stations: nextStations.map((s, idx) => ({ ...s, seq: idx + 1 })),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setModalOpen(false);
  };

  const moveStation = (index: number, delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const target = index + delta;
    if (target < 0 || target >= project.stations.length) return;
    const copy = [...project.stations];
    const temp = copy[index];
    copy[index] = copy[target];
    copy[target] = temp;
    onUpdateProject({
      ...project,
      stations: copy.map((s, idx) => ({ ...s, seq: idx + 1 })),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const deleteStation = (stationId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextStations = project.stations
      .filter((s) => s.id !== stationId)
      .map((s, idx) => ({ ...s, seq: idx + 1 }));
    onUpdateProject({
      ...project,
      stations: nextStations,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const updateTaktFromDemand = (demand: number, shiftHours: number) => {
    const safeDemand = Math.max(1, demand);
    const safeShift = Math.max(0.5, shiftHours);
    const computedTakt = Math.round((safeShift * 3600) / safeDemand);
    onUpdateProject({
      ...project,
      dailyDemand: safeDemand,
      shiftHours: safeShift,
      taktTimeSec: computedTakt,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const exportPfd = () => {
    downloadCsv(
      `${project.code}_PFD.csv`,
      [
        'Thứ tự',
        'Mã công đoạn',
        'Tên công đoạn',
        'Loại',
        'Thiết bị',
        'Cycle Time (s)',
        'Nhân sự',
        'CT hiệu dụng (s)',
        'Setup (phút)',
        'FPY mục tiêu (%)',
        'FPY thực tế (%)',
        'Scrap (%)',
        'WIP Limit',
        'Mã WI',
        'Rev WI',
      ],
      project.stations.map((s) => [
        s.seq,
        s.code,
        s.name,
        s.type,
        s.equipment,
        s.cycleTimeSec,
        s.operators,
        (s.cycleTimeSec / Math.max(1, s.operators)).toFixed(1),
        s.setupTimeMin,
        s.fpyTarget,
        s.fpyActual,
        s.scrapRate,
        s.wipLimit,
        s.wiRef,
        s.wiRev,
      ])
    );
  };

  return (
    <div className="animate-panel-in space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Lưu đồ quy trình (PFD) & Cân bằng chuyền
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Thiết lập chuỗi công đoạn, kiểm soát Cycle Time so với Takt Time và liên kết tài liệu WI / PFMEA / CTQ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setViewMode('flow')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'flow'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sơ đồ luồng
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bảng chi tiết
            </button>
          </div>
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={handleNormingFileChange}
          />
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Nhập định mức CSV
          </button>
          <button
            type="button"
            onClick={exportPfd}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất CSV
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm công đoạn
          </button>
        </div>
      </div>

      {/* Takt & Line Balancing Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Thông số Takt Time & Công suất
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Takt = (Giờ làm việc hữu ích × 3600) / Sản lượng mục tiêu.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Sản lượng/ca</span>
                <input
                  type="number"
                  min={1}
                  value={project.dailyDemand}
                  onChange={(e) =>
                    updateTaktFromDemand(Number(e.target.value), project.shiftHours)
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Giờ ca (h)</span>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={project.shiftHours}
                  onChange={(e) =>
                    updateTaktFromDemand(project.dailyDemand, Number(e.target.value))
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Takt (s/pc)</span>
                <input
                  type="number"
                  min={1}
                  value={project.taktTimeSec}
                  onChange={(e) =>
                    onUpdateProject({
                      ...project,
                      taktTimeSec: Math.max(1, Number(e.target.value) || 1),
                      updatedAt: new Date().toISOString().slice(0, 10),
                    })
                  }
                  className="mt-1 w-full rounded-md border border-amber-300 bg-amber-50/60 px-2.5 py-1.5 font-mono text-sm font-semibold text-amber-900 tabular-nums focus:border-amber-600 focus:outline-none"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
              <div>
                <div className="text-slate-500">Hiệu suất cân bằng (LBE)</div>
                <div
                  className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
                    balance.lineEfficiencyPct >= 85 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {formatNumber(balance.lineEfficiencyPct, 1)}%
                </div>
              </div>
              <div>
                <div className="text-slate-500">UPH lý thuyết / Nhân sự</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {balance.theoreticalUph} pcs/h · {balance.totalOperators} op
                </div>
              </div>
              <div>
                <div className="text-slate-500">Điểm nghẽn hiện tại</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                  {balance.bottleneckStation
                    ? `${balance.bottleneckStation.code} (${formatNumber(
                        balance.bottleneckEffectiveCt,
                        1
                      )}s)`
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Trạm vượt Takt Time</div>
                <div
                  className={`mt-0.5 font-mono text-sm font-semibold ${
                    balance.overTaktStations.length > 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {balance.overTaktStations.length > 0
                    ? balance.overTaktStations.map((s) => s.code).join(', ')
                    : 'Không có'}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <CycleTimeChart
              stations={visibleStations}
              taktTimeSec={project.taktTimeSec}
              onSelectStation={onSelectStation}
            />
          </div>
        </div>
      </section>

      {hasZeroCtStations && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            Một số công đoạn trong quy trình có Cycle Time = <span className="font-mono font-semibold text-slate-900">0s</span> (chưa có định mức trong tệp Norming CSV).
          </span>
          <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 whitespace-nowrap">
            <input
              type="checkbox"
              checked={onlyPositiveCt}
              onChange={(e) => setOnlyPositiveCt(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
            Chỉ hiện trạm CT &gt; 0
          </label>
        </div>
      )}

      {/* Flow Diagram or Table */}
      {viewMode === 'flow' ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Chuỗi công đoạn ({visibleStations.length}/{project.stations.length} trạm)
            </h2>
            <span className="text-xs text-slate-500">
              Nhấn vào từng trạm để xem thông số CTQ, PFMEA và dụng cụ liên quan
            </span>
          </div>

          {visibleStations.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 py-12 text-center">
              <p className="text-sm text-slate-600">Chưa có công đoạn nào phù hợp bộ lọc.</p>
              <button
                type="button"
                onClick={openAdd}
                className="mt-3 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                Thêm công đoạn đầu tiên
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visibleStations.map((st) => {
                const idx = project.stations.findIndex((s) => s.id === st.id);
                const effCt = st.cycleTimeSec / Math.max(1, st.operators);
                const isBottleneck = effCt > project.taktTimeSec;
                const pfmeaCount = project.pfmea.filter((f) => f.stationId === st.id).length;
                const ctqCount = project.controlPlan.filter((c) => c.stationId === st.id).length;

                return (
                  <div
                    key={st.id}
                    onClick={() => onSelectStation(st.id)}
                    className={`group relative flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition-colors ${
                      isBottleneck
                        ? 'border-red-300 bg-red-50/20 hover:border-red-400'
                        : 'border-slate-200 bg-white hover:border-blue-400'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-900">
                            {st.code}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-slate-500">{st.type}</span>
                        </div>
                        <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={(e) => moveStation(idx, -1, e)}
                            disabled={idx === 0}
                            aria-label="Di chuyển lên"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => moveStation(idx, 1, e)}
                            disabled={idx === project.stations.length - 1}
                            aria-label="Di chuyển xuống"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => openEdit(st, e)}
                            aria-label="Sửa công đoạn"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => deleteStation(st.id, e)}
                            aria-label="Xóa công đoạn"
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <h3 className="mt-2 text-sm font-semibold text-slate-900">{st.name}</h3>
                      <p className="mt-1 truncate text-xs text-slate-500">
                        {st.equipment || 'Chưa khai báo thiết bị'}
                      </p>

                      <div className="mt-3 grid grid-cols-3 gap-2 border-y border-slate-100 py-2.5 text-xs">
                        <div>
                          <div className="text-[11px] text-slate-500">CT hiệu dụng</div>
                          <div
                            className={`font-mono font-semibold tabular-nums ${
                              isBottleneck
                                ? 'text-red-700'
                                : effCt <= 0
                                ? 'text-slate-400'
                                : 'text-slate-900'
                            }`}
                          >
                            {formatCycleTime(effCt)} {isBottleneck ? '(Nghẽn)' : ''}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">FPY thực tế</div>
                          <div
                            className={`font-mono font-semibold tabular-nums ${
                              st.fpyActual >= st.fpyTarget ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {st.fpyActual.toFixed(1)}%
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Nhân sự</div>
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {st.operators} op
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate font-mono">
                        {st.wiRef ? `${st.wiRef} ${st.wiRev}` : 'Chưa gán WI'}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 font-mono">
                        {ctqCount} CTQ · {pfmeaCount} FMEA
                        <ArrowRight className="h-3 w-3 text-slate-400" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Mã</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Công đoạn</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Loại</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Thiết bị</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">CT (s)</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">OP</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">CT hiệu dụng</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">FPY %</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Scrap %</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">WI / Rev</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleStations.map((st) => {
                  const effCt = st.cycleTimeSec / Math.max(1, st.operators);
                  const isOver = effCt > project.taktTimeSec;
                  return (
                    <tr
                      key={st.id}
                      onClick={() => onSelectStation(st.id)}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {st.code}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{st.name}</td>
                      <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{st.type}</td>
                      <td className="max-w-[200px] truncate px-4 py-2.5 text-slate-600">
                        {st.equipment || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {st.cycleTimeSec}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {st.operators}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                          isOver
                            ? 'text-red-700'
                            : effCt <= 0
                            ? 'text-slate-400'
                            : 'text-slate-900'
                        }`}
                      >
                        {formatCycleTime(effCt)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono font-medium tabular-nums ${
                          st.fpyActual >= st.fpyTarget ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {st.fpyActual.toFixed(1)}%
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {st.scrapRate.toFixed(2)}%
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                        {st.wiRef ? `${st.wiRef} ${st.wiRev}` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => openEdit(st, e)}
                          className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                          aria-label="Sửa"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => deleteStation(st.id, e)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          aria-label="Xóa"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Embedded Process Detail & PCB Process Flow */}
      <Mb1CycleView
        project={project}
        onUpdateProject={onUpdateProject}
        onSelectStationDrawer={onSelectStation}
        embedded
        externalOpenStationId={externalTimeStudyStationId}
        onClearExternalOpenStation={onClearExternalTimeStudyStation}
      />

      {/* Add / Edit Station Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Chỉnh sửa công đoạn ${editing.code}` : 'Thêm công đoạn mới'}
        subtitle="Khai báo định mức thời gian, chất lượng FPY và thông tin đầu vào/đầu ra."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Mã công đoạn *</span>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="OP-80"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Tên công đoạn *</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ví dụ: Kiểm tra rò rỉ khí nén IP67"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Loại công đoạn</span>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as StationType })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {STATION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Máy móc / Thiết bị chính</span>
              <input
                type="text"
                value={form.equipment}
                onChange={(e) => setForm({ ...form, equipment: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Cycle Time (s)</span>
              <input
                type="number"
                min={0}
                step="any"
                value={form.cycleTimeSec}
                onChange={(e) => setForm({ ...form, cycleTimeSec: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Số công nhân</span>
              <input
                type="number"
                min={1}
                value={form.operators}
                onChange={(e) => setForm({ ...form, operators: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">FPY mục tiêu (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={form.fpyTarget}
                onChange={(e) => setForm({ ...form, fpyTarget: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">FPY thực tế (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={form.fpyActual}
                onChange={(e) => setForm({ ...form, fpyActual: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Scrap (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={0.05}
                value={form.scrapRate}
                onChange={(e) => setForm({ ...form, scrapRate: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Setup (phút)</span>
              <input
                type="number"
                min={0}
                value={form.setupTimeMin}
                onChange={(e) => setForm({ ...form, setupTimeMin: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">WIP Limit</span>
              <input
                type="number"
                min={0}
                value={form.wipLimit}
                onChange={(e) => setForm({ ...form, wipLimit: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Phiên bản WI</span>
              <input
                type="text"
                value={form.wiRev}
                onChange={(e) => setForm({ ...form, wiRev: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Mã hướng dẫn công việc (WI/SOP)</span>
            <input
              type="text"
              value={form.wiRef}
              onChange={(e) => setForm({ ...form, wiRef: e.target.value })}
              placeholder="WI-HUB-080"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Đầu vào chính (Inputs)</span>
              <textarea
                rows={2}
                value={form.keyInputs}
                onChange={(e) => setForm({ ...form, keyInputs: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Đầu ra kiểm soát (Outputs)</span>
              <textarea
                rows={2}
                value={form.keyOutputs}
                onChange={(e) => setForm({ ...form, keyOutputs: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Ghi chú kỹ thuật</span>
            <textarea
              rows={2}
              value={form.notes || ''}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              {editing ? 'Lưu thay đổi' : 'Thêm công đoạn'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Import Production Norming CSV Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Nhập Cycle Time từ CSV Production Norming"
        subtitle={importFileName ? `Tệp: ${importFileName}` : 'Chọn model cần cập nhật vào PFD hiện tại.'}
        maxWidthClass="max-w-3xl"
      >
        {importError ? (
          <div className="space-y-4">
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {importError}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Đóng
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700">
                  Lọc theo Model (cột product label)
                </span>
                <input
                  type="text"
                  list="norming-model-options"
                  value={modelQuery}
                  onChange={(e) => setModelQuery(e.target.value)}
                  placeholder="Ví dụ: IndoorCam, DoorProtect..."
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
                <datalist id="norming-model-options">
                  {modelOptions.map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>
              </label>
              <label className="flex items-end pb-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={includeZeroNorm}
                  onChange={(e) => setIncludeZeroNorm(e.target.checked)}
                  className="mr-2 h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                />
                Bao gồm dòng Norm = 0
              </label>
            </div>

            <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Model</th>
                    <th className="px-3 py-2 font-semibold">Công đoạn (Norm name)</th>
                    <th className="px-3 py-2 font-semibold">Tên bán thành phẩm</th>
                    <th className="px-3 py-2 font-semibold">Spec</th>
                    <th className="px-3 py-2 text-right font-semibold">Norm (s)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(includeZeroNorm
                    ? matchedImportEntries
                    : matchedImportEntries.filter((e) => e.cycleTimeSec > 0)
                  ).map((entry, idx) => (
                    <tr key={`${entry.specCode}-${entry.productNameEn}-${idx}`}>
                      <td className="px-3 py-2 font-mono text-slate-600 whitespace-nowrap">
                        {entry.productLabel}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                        {entry.normName || entry.stage}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {entry.productNameEn}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-500 whitespace-nowrap">
                        {entry.specCode || '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        {formatCycleTime(entry.cycleTimeSec)}
                      </td>
                    </tr>
                  ))}
                  {(includeZeroNorm
                    ? matchedImportEntries
                    : matchedImportEntries.filter((e) => e.cycleTimeSec > 0)
                  ).length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-slate-500">
                        Không tìm thấy dòng định mức phù hợp với "{modelQuery}".
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <span className="text-xs text-slate-500">
                Thao tác này sẽ thay thế danh sách công đoạn của dự án{' '}
                <strong className="font-semibold text-slate-800">{project.code}</strong> bằng{' '}
                <strong className="font-mono font-semibold text-slate-800">
                  {
                    (includeZeroNorm
                      ? matchedImportEntries
                      : matchedImportEntries.filter((e) => e.cycleTimeSec > 0)
                    ).length
                  }
                </strong>{' '}
                dòng đã xem trước.
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={
                    (includeZeroNorm
                      ? matchedImportEntries
                      : matchedImportEntries.filter((e) => e.cycleTimeSec > 0)
                    ).length === 0
                  }
                  onClick={applyNormingImport}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40"
                >
                  Cập nhật Cycle Time
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
