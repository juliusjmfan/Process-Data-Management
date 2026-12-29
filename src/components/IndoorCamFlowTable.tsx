import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Download, GitCommitHorizontal, Search } from 'lucide-react';
import {
  INDOORCAM_BOARD_FLOWS,
  INDOORCAM_NORMING_COLUMNS,
  INDOORCAM_NORMING_ROWS,
  INDOORCAM_PROCESS_COLUMNS,
} from '../data/indoorCamFlow';
import {
  MCO_NORMING_COLUMNS,
  MCO_OUTDOOR_BOARD_FLOWS,
  MCO_OUTDOOR_NORMING_ROWS,
  MCO_PHOD_BOARD_FLOWS,
  MCO_PHOD_NORMING_ROWS,
  MCO_PROCESS_COLUMNS,
} from '../data/motionCamOutdoorFlow';
import {
  MCO_OUTDOOR_PROJECT_ID,
  MCO_PHOD_PROJECT_ID,
} from '../data/seedProjects';
import { downloadCsv } from '../utils/processMath';
import { formatCycleTime } from '../utils/normingCsv';

interface GenericBoardFlow {
  product: string;
  pcb: string;
  group: string;
  steps: Record<string, number>;
  note?: string;
}

interface GenericNormingRow {
  product: string;
  pcb: string;
  group: string;
  cycleTimes: Record<string, number>;
  specCode?: string;
  note?: string;
}

interface FlowDatasetConfig {
  exportPrefix: string;
  sourceDesc: string;
  searchPlaceholder: string;
  mainPcbs: string[];
  groups: string[];
  processColumns: string[];
  flows: GenericBoardFlow[];
  normingColumns: string[];
  normingRows: GenericNormingRow[];
}

function getDatasetConfig(projectId?: string): FlowDatasetConfig {
  if (projectId === MCO_OUTDOOR_PROJECT_ID) {
    return {
      exportPrefix: 'MotionCam_Outdoor',
      sourceDesc: `Sơ đồ luồng công đoạn của ${MCO_OUTDOOR_BOARD_FLOWS.length} mã mạch MotionCam Outdoor (${MCO_PROCESS_COLUMNS.length} công đoạn hoạt động) · Định mức (s) từ ManufacturingPlan CSV.`,
      searchPlaceholder: 'Tìm mã PCB (VD: MBR, OVB, PIR, FLB)...',
      mainPcbs: ['MCO.001.MBR.001v13 [8XX]', 'MCO.001.MBR.001v13 [9XX]'],
      groups: ['ALL', 'MBR', 'OVB', 'PIR', 'FLB'],
      processColumns: MCO_PROCESS_COLUMNS,
      flows: MCO_OUTDOOR_BOARD_FLOWS,
      normingColumns: MCO_NORMING_COLUMNS,
      normingRows: MCO_OUTDOOR_NORMING_ROWS,
    };
  }
  if (projectId === MCO_PHOD_PROJECT_ID) {
    return {
      exportPrefix: 'MotionCam_Outdoor_PhOD',
      sourceDesc: `Sơ đồ luồng công đoạn của ${MCO_PHOD_BOARD_FLOWS.length} mã mạch MotionCam Outdoor (PhOD) (${MCO_PROCESS_COLUMNS.length} công đoạn hoạt động) · Định mức (s) từ ManufacturingPlan CSV.`,
      searchPlaceholder: 'Tìm mã PCB (VD: MBR, OVB, PIR, FLB)...',
      mainPcbs: ['MCO.002.MBR.001v1', 'MCO.002.MBR.001v1_[9XX]'],
      groups: ['ALL', 'MBR', 'OVB', 'PIR', 'FLB'],
      processColumns: MCO_PROCESS_COLUMNS,
      flows: MCO_PHOD_BOARD_FLOWS,
      normingColumns: MCO_NORMING_COLUMNS,
      normingRows: MCO_PHOD_NORMING_ROWS,
    };
  }
  return {
    exportPrefix: 'IndoorCam',
    sourceDesc: `Sơ đồ luồng công đoạn của ${INDOORCAM_BOARD_FLOWS.length} mã mạch / cụm từ tệp IndoorCam_Information (${INDOORCAM_PROCESS_COLUMNS.length} công đoạn hoạt động).`,
    searchPlaceholder: 'Tìm mã PCB (VD: MB1, PW1, IRL)...',
    mainPcbs: ['HC.001.MB1.001v9'],
    groups: ['ALL', 'MB1', 'PW1', 'IRL', 'MIC', 'Khác'],
    processColumns: INDOORCAM_PROCESS_COLUMNS,
    flows: INDOORCAM_BOARD_FLOWS,
    normingColumns: INDOORCAM_NORMING_COLUMNS,
    normingRows: INDOORCAM_NORMING_ROWS,
  };
}

function getOrderedSteps(flow: GenericBoardFlow): { seq: number; name: string }[] {
  return Object.entries(flow.steps)
    .map(([name, seq]) => ({ name, seq }))
    .sort((a, b) => a.seq - b.seq);
}

function isInspectionOrTestStep(stepName: string): boolean {
  const upper = stepName.toUpperCase();
  return (
    upper.includes('QC') ||
    upper.includes('TEST') ||
    upper.includes('FOCUS') ||
    upper.includes('CALIB') ||
    upper.includes('LONG')
  );
}

interface IndoorCamFlowTableProps {
  projectId?: string;
}

export function IndoorCamFlowTable({ projectId }: IndoorCamFlowTableProps) {
  const dataset = useMemo(() => getDatasetConfig(projectId), [projectId]);
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'flowchart' | 'matrix' | 'norming'>('flowchart');

  useEffect(() => {
    setGroupFilter('ALL');
    setQuery('');
  }, [projectId]);

  const normingByPcb = useMemo(() => {
    const map = new Map<string, GenericNormingRow>();
    for (const row of dataset.normingRows) {
      map.set(row.pcb, row);
    }
    return map;
  }, [dataset.normingRows]);

  const filteredFlows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.flows.filter((flow) => {
      if (groupFilter !== 'ALL' && flow.group !== groupFilter) return false;
      if (!q) return true;
      return (
        flow.pcb.toLowerCase().includes(q) ||
        flow.group.toLowerCase().includes(q)
      );
    });
  }, [dataset.flows, groupFilter, query]);

  const filteredNorming = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.normingRows.filter((row) => {
      if (groupFilter !== 'ALL' && row.group !== groupFilter) return false;
      if (!q) return true;
      return (
        row.pcb.toLowerCase().includes(q) ||
        row.group.toLowerCase().includes(q) ||
        (row.specCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [dataset.normingRows, groupFilter, query]);

  const exportFlowCsv = () => {
    if (viewMode === 'norming') {
      downloadCsv(
        `${dataset.exportPrefix}_Norming_CycleTime.csv`,
        ['Product', 'Loại', 'PCB / Cụm', 'Tổng (s)', ...dataset.normingColumns],
        filteredNorming.map((row) => {
          const total = Object.values(row.cycleTimes).reduce((a, b) => a + b, 0);
          return [
            row.product,
            row.group,
            row.pcb,
            Number(total.toFixed(2)),
            ...dataset.normingColumns.map((col) =>
              row.cycleTimes[col] !== undefined ? row.cycleTimes[col] : ''
            ),
          ];
        })
      );
      return;
    }
    downloadCsv(
      `${dataset.exportPrefix}_Board_Process_Flow.csv`,
      ['Product', 'Loại', 'PCB / Cụm', 'Số bước', ...dataset.processColumns],
      filteredFlows.map((flow) => [
        flow.product,
        flow.group,
        flow.pcb,
        Object.keys(flow.steps).length,
        ...dataset.processColumns.map((col) => flow.steps[col] ?? ''),
      ])
    );
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            PCB Process Flow
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {dataset.sourceDesc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setViewMode('flowchart')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'flowchart'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Flow Chart
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'matrix'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bảng ma trận
            </button>
            <button
              type="button"
              onClick={() => setViewMode('norming')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'norming'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Định mức (s)
            </button>
          </div>
          <button
            type="button"
            onClick={exportFlowCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất CSV
          </button>
        </div>
      </div>

      {/* Filters & Legend */}
      <div className="mt-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1">
          {dataset.groups.map((g) => {
            const source =
              viewMode === 'norming' ? dataset.normingRows : dataset.flows;
            const count =
              g === 'ALL' ? source.length : source.filter((f) => f.group === g).length;
            const active = groupFilter === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setGroupFilter(g)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-blue-700 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {g === 'ALL' ? 'Tất cả' : g}{' '}
                <span className="font-mono text-[11px] opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        <label className="relative block w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={dataset.searchPlaceholder}
            className="w-full rounded-md border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
          />
        </label>
      </div>

      {/* Legend for Flow Chart mode */}
      {viewMode === 'flowchart' && (
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs border border-blue-300 bg-blue-50" />
            Sản xuất / Lắp ráp / Đóng gói
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs border border-teal-300 bg-teal-50" />
            Kiểm tra / Test / Hiệu chuẩn / QC
          </span>
          <span className="inline-flex items-center gap-1.5">
            <GitCommitHorizontal className="h-3.5 w-3.5 text-amber-600" />
            Nhảy số thứ tự bước theo bảng gốc
          </span>
        </div>
      )}

      {/* Content */}
      {viewMode === 'flowchart' ? (
        <div className="mt-4 space-y-3">
          {filteredFlows.map((flow) => {
            const ordered = getOrderedSteps(flow);
            const isMain = dataset.mainPcbs.includes(flow.pcb);
            const normRow = normingByPcb.get(flow.pcb);

            // Empty-step boards render as a compact single-line hairline card
            if (ordered.length === 0) {
              return (
                <div
                  key={`${flow.product}-${flow.pcb}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 py-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-700">
                      {flow.pcb}
                    </span>
                    <span className="text-[11px] text-slate-400">· {flow.group}</span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {flow.note || 'Chưa có công đoạn đánh dấu trong bảng gốc.'}
                  </span>
                </div>
              );
            }

            return (
              <div
                key={`${flow.product}-${flow.pcb}`}
                className={`overflow-hidden rounded-xl border transition-colors ${
                  isMain
                    ? 'border-blue-300 bg-blue-50/20'
                    : 'border-slate-200 bg-white'
                }`}
              >
                {/* Card Header */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
                    isMain
                      ? 'border-blue-200/80 bg-blue-50/50'
                      : 'border-slate-100 bg-slate-50/70'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {flow.pcb}
                    </span>
                    <span className="text-[11px] text-slate-500">· {flow.group}</span>
                    {isMain && (
                      <span className="text-[11px] font-semibold text-blue-700">
                        · Mạch chính hiện tại
                      </span>
                    )}
                    {normRow?.specCode && (
                      <span className="font-mono text-[11px] text-slate-400">
                        · Spec {normRow.specCode}
                      </span>
                    )}
                  </div>

                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {ordered.length} bước
                  </span>
                </div>

                {/* Flow Chart Diagram */}
                <div className="p-4">
                  <div
                    className="flex flex-wrap items-center gap-y-3"
                    role="list"
                    aria-label={`Flow chart quy trình cho ${flow.pcb}`}
                  >
                    {ordered.map((step, idx) => {
                      const isTest = isInspectionOrTestStep(step.name);
                      const prevSeq = idx > 0 ? ordered[idx - 1].seq : null;
                      const hasGap = prevSeq !== null && step.seq > prevSeq + 1;

                      return (
                        <React.Fragment key={`${flow.pcb}-${step.seq}-${step.name}`}>
                          {idx > 0 && (
                            <div
                              className="flex shrink-0 items-center px-1.5"
                              aria-hidden="true"
                              title={
                                hasGap
                                  ? `Nhảy từ bước ${prevSeq} sang bước ${step.seq} theo bảng gốc`
                                  : undefined
                              }
                            >
                              {hasGap ? (
                                <GitCommitHorizontal className="h-4 w-4 text-amber-600" />
                              ) : (
                                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                              )}
                            </div>
                          )}

                          <div
                            role="listitem"
                            className={`flex min-w-[84px] items-center gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                              isTest
                                ? 'border-teal-200 bg-teal-50/40'
                                : isMain
                                ? 'border-blue-200 bg-blue-50/45'
                                : 'border-slate-200 bg-slate-50/60'
                            }`}
                          >
                            <span
                              className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded px-1 font-mono text-[10px] font-bold tabular-nums ${
                                isTest
                                  ? 'bg-teal-700 text-white'
                                  : isMain
                                  ? 'bg-blue-700 text-white'
                                  : 'bg-slate-700 text-white'
                              }`}
                            >
                              {step.seq}
                            </span>
                            <span className="text-[11px] font-semibold leading-tight text-slate-900 whitespace-nowrap">
                              {step.name}
                            </span>
                          </div>
                        </React.Fragment>
                      );
                    })}
                  </div>

                  {flow.note && (
                    <p className="mt-2.5 text-[11px] text-slate-500">{flow.note}</p>
                  )}
                </div>
              </div>
            );
          })}

          {filteredFlows.length === 0 && (
            <div className="rounded-lg border border-slate-200 px-4 py-8 text-center text-xs text-slate-500">
              Không tìm thấy mã mạch phù hợp với "{query}".
            </div>
          )}
        </div>
      ) : viewMode === 'matrix' ? (
        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="sticky left-0 z-10 min-w-[220px] border-r border-slate-200 bg-slate-50 px-3 py-2.5 font-semibold whitespace-nowrap">
                  PCB / Cụm mạch
                </th>
                <th className="border-r border-slate-200 px-2.5 py-2.5 text-center font-semibold whitespace-nowrap">
                  Bước
                </th>
                {dataset.processColumns.map((col) => (
                  <th
                    key={col}
                    className="min-w-[82px] px-2 py-2.5 text-center text-[11px] font-semibold leading-tight whitespace-nowrap"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredFlows.map((flow) => {
                const isMain = dataset.mainPcbs.includes(flow.pcb);
                const stepCount = Object.keys(flow.steps).length;
                return (
                  <tr
                    key={`${flow.product}-${flow.pcb}`}
                    className={`transition-colors ${
                      isMain
                        ? 'bg-blue-50/40 hover:bg-blue-50/70'
                        : 'bg-white hover:bg-slate-50/70'
                    }`}
                  >
                    <td
                      className={`sticky left-0 z-10 border-r border-slate-200 px-3 py-2 whitespace-nowrap ${
                        isMain ? 'bg-blue-50/80' : 'bg-white'
                      }`}
                    >
                      <div className="font-mono text-xs font-semibold text-slate-900">
                        {flow.pcb}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {flow.group}
                        {isMain ? ' · Mạch chính hiện tại' : ''}
                      </div>
                    </td>
                    <td className="border-r border-slate-200 px-2.5 py-2 text-center font-mono font-semibold text-slate-700 tabular-nums">
                      {stepCount}
                    </td>
                    {dataset.processColumns.map((col) => {
                      const step = flow.steps[col];
                      return (
                        <td
                          key={col}
                          className="px-2 py-2 text-center font-mono tabular-nums"
                        >
                          {step !== undefined ? (
                            <span
                              className={`inline-flex h-6 min-w-6 items-center justify-center rounded px-1.5 text-[11px] font-semibold ${
                                isMain
                                  ? 'bg-blue-700 text-white'
                                  : 'bg-slate-100 text-slate-900'
                              }`}
                            >
                              {step}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {filteredFlows.length === 0 && (
                <tr>
                  <td
                    colSpan={dataset.processColumns.length + 2}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Không tìm thấy mã mạch phù hợp với "{query}".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="sticky left-0 z-10 min-w-[235px] border-r border-slate-200 bg-slate-50 px-3 py-2.5 font-semibold whitespace-nowrap">
                  PCB / Cụm mạch
                </th>
                <th className="border-r border-slate-200 px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                  Tổng CT (s)
                </th>
                {dataset.normingColumns.map((col) => (
                  <th
                    key={col}
                    className="min-w-[88px] px-2.5 py-2.5 text-right text-[11px] font-semibold leading-tight whitespace-nowrap"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredNorming.map((row) => {
                const isMain = dataset.mainPcbs.includes(row.pcb);
                const totalSec = Object.values(row.cycleTimes).reduce((a, b) => a + b, 0);
                const hasAny = Object.keys(row.cycleTimes).length > 0;
                return (
                  <tr
                    key={`${row.product}-${row.pcb}`}
                    className={`transition-colors ${
                      isMain
                        ? 'bg-blue-50/40 hover:bg-blue-50/70'
                        : 'bg-white hover:bg-slate-50/70'
                    }`}
                  >
                    <td
                      className={`sticky left-0 z-10 border-r border-slate-200 px-3 py-2 whitespace-nowrap ${
                        isMain ? 'bg-blue-50/80' : 'bg-white'
                      }`}
                    >
                      <div className="font-mono text-xs font-semibold text-slate-900">
                        {row.pcb}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {row.group}
                        {row.specCode ? ` · Spec ${row.specCode}` : ''}
                        {isMain ? ' · Mạch chính' : ''}
                      </div>
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {hasAny ? formatCycleTime(totalSec) : '—'}
                    </td>
                    {dataset.normingColumns.map((col) => {
                      const val = row.cycleTimes[col];
                      return (
                        <td
                          key={col}
                          className={`px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap ${
                            val === undefined
                              ? 'text-slate-300'
                              : val === 0
                              ? 'text-slate-400'
                              : isMain
                              ? 'font-semibold text-blue-900'
                              : 'font-medium text-slate-900'
                          }`}
                        >
                          {val !== undefined ? formatCycleTime(val) : '—'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {filteredNorming.length === 0 && (
                <tr>
                  <td
                    colSpan={dataset.normingColumns.length + 2}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Không tìm thấy mã mạch phù hợp với "{query}".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
