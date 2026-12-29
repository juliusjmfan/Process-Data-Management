import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckSquare,
  Square,
  Plus,
} from 'lucide-react';
import { NavigationTab, NpiPhase, NpiProject } from '../types/npi';
import {
  calculateActionPriority,
  calculateLineBalance,
  calculateRpn,
  calculateSpcMetrics,
  formatNumber,
  PHASE_LABELS,
  PHASE_ORDER,
} from '../utils/processMath';
import { formatCycleTime } from '../utils/normingCsv';
import { CycleTimeChart } from '../components/ProcessCharts';

interface OverviewViewProps {
  project: NpiProject;
  onUpdateProject: (updated: NpiProject) => void;
  onNavigate: (tab: NavigationTab) => void;
  onSelectStation: (stationId: string) => void;
}

export function OverviewView({
  project,
  onUpdateProject,
  onNavigate,
  onSelectStation,
}: OverviewViewProps) {
  const [selectedGatePhase, setSelectedGatePhase] = useState<NpiPhase>(project.phase);

  const balance = calculateLineBalance(project.stations, project.taktTimeSec);

  const cpks = project.controlPlan
    .map((cp) => ({
      item: cp,
      spc: calculateSpcMetrics(cp.samples, cp.lsl, cp.usl),
    }))
    .filter((entry) => entry.spc.cpk !== null);

  const minCpkEntry =
    cpks.length > 0
      ? cpks.reduce((lowest, cur) =>
          (cur.spc.cpk ?? Infinity) < (lowest.spc.cpk ?? Infinity) ? cur : lowest
        )
      : null;

  const openPfmea = project.pfmea.filter((f) => f.status !== 'Đóng');
  const maxRpnEntry =
    openPfmea.length > 0
      ? openPfmea.reduce((top, cur) =>
          calculateRpn(cur.severity, cur.occurrence, cur.detection) >
          calculateRpn(top.severity, top.occurrence, top.detection)
            ? cur
            : top
        )
      : null;

  const maxRpnVal = maxRpnEntry
    ? calculateRpn(maxRpnEntry.severity, maxRpnEntry.occurrence, maxRpnEntry.detection)
    : 0;
  const maxAp = maxRpnEntry
    ? calculateActionPriority(
        maxRpnEntry.severity,
        maxRpnEntry.occurrence,
        maxRpnEntry.detection
      )
    : 'L';

  const currentPhaseIdx = PHASE_ORDER.indexOf(project.phase);
  const phaseCriteria = project.gateCriteria.filter((c) => c.phase === selectedGatePhase);

  const toggleCriterion = (criterionId: string) => {
    const nextCriteria = project.gateCriteria.map((c) =>
      c.id === criterionId ? { ...c, completed: !c.completed } : c
    );
    onUpdateProject({
      ...project,
      gateCriteria: nextCriteria,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const setProjectPhase = (phase: NpiPhase) => {
    onUpdateProject({
      ...project,
      phase,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setSelectedGatePhase(phase);
  };

  const addQuickCriterion = () => {
    const label = `Tiêu chí xác nhận ${selectedGatePhase} mới`;
    const newItem = {
      id: `gc-${Date.now()}`,
      phase: selectedGatePhase,
      category: 'Quy trình',
      label,
      target: '100% hoàn tất',
      completed: false,
      owner: project.processOwner,
    };
    onUpdateProject({
      ...project,
      gateCriteria: [...project.gateCriteria, newItem],
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  return (
    <div className="animate-panel-in space-y-6">
      {/* Project Intro Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="max-w-3xl space-y-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <span className="font-mono font-medium text-slate-700">{project.code}</span>
              <span aria-hidden="true">·</span>
              <span>{project.productFamily}</span>
              <span aria-hidden="true">·</span>
              <span>{project.customerOrLine}</span>
              <span aria-hidden="true">·</span>
              <span>Phụ trách: {project.processOwner}</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {project.name}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">{project.summary}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs lg:border-t-0 lg:pt-0">
            <div>
              <div className="text-slate-500">Giai đoạn hiện tại</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-blue-700">
                {project.phase}
              </div>
            </div>
            <div className="h-7 w-px bg-slate-200" aria-hidden="true" />
            <div>
              <div className="text-slate-500">Mốc kết thúc</div>
              <div className="mt-0.5 font-mono text-sm font-medium text-slate-900 tabular-nums">
                {project.phaseTargetDate}
              </div>
            </div>
            <div className="h-7 w-px bg-slate-200" aria-hidden="true" />
            <div>
              <div className="text-slate-500">Cỡ lô chạy thử</div>
              <div className="mt-0.5 font-mono text-sm font-medium text-slate-900 tabular-nums">
                {project.pilotBuildQty} pcs
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-column Process KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">RTY / Hiệu suất FPY chuyền</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                balance.rolledThroughputYieldPct >= project.targetFpy
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}
            >
              {formatNumber(balance.rolledThroughputYieldPct, 1)}%
            </span>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              / mục tiêu {project.targetFpy.toFixed(1)}%
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Tính trên {project.stations.length} công đoạn nối tiếp
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Năng suất lý thuyết (UPH)</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {balance.theoreticalUph}
            </span>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              / Takt {project.taktTimeSec}s
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Hiệu suất cân bằng:{' '}
            <span className="font-mono font-medium text-slate-700 tabular-nums">
              {formatNumber(balance.lineEfficiencyPct, 1)}%
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Chỉ số Cpk thấp nhất (CTQ)</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                !minCpkEntry
                  ? 'text-slate-400'
                  : (minCpkEntry.spc.cpk ?? 0) >= 1.33
                  ? 'text-emerald-700'
                  : (minCpkEntry.spc.cpk ?? 0) >= 1.0
                  ? 'text-amber-700'
                  : 'text-red-700'
              }`}
            >
              {minCpkEntry ? formatNumber(minCpkEntry.spc.cpk, 2) : '—'}
            </span>
            <span className="text-xs text-slate-500">/ chuẩn ≥ 1.33</span>
          </div>
          <div className="mt-1 truncate text-xs text-slate-500">
            {minCpkEntry
              ? `${minCpkEntry.item.charCode} · ${minCpkEntry.item.characteristic}`
              : 'Chưa có mẫu đo SPC'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">RPN đang mở cao nhất (PFMEA)</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                maxRpnVal >= 120
                  ? 'text-red-700'
                  : maxRpnVal >= 80
                  ? 'text-amber-700'
                  : 'text-emerald-700'
              }`}
            >
              {maxRpnEntry ? maxRpnVal : 0}
            </span>
            <span className="text-xs text-slate-500">
              {maxRpnEntry ? `AP: ${maxAp}` : '0 mục mở'}
            </span>
          </div>
          <div className="mt-1 truncate text-xs text-slate-500">
            {openPfmea.length} chế độ lỗi đang theo dõi
          </div>
        </div>
      </section>

      {/* Main Split: Stage-Gate Readiness + Cycle Time Chart */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Stage-Gate Tracker */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Tiến độ Stage-Gate quy trình
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Chọn giai đoạn để xem và xác nhận các tiêu chí đóng cổng (Gate Exit Criteria).
              </p>
            </div>
            <button
              type="button"
              onClick={addQuickCriterion}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm tiêu chí
            </button>
          </div>

          {/* Horizontal Phase Selector */}
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PHASE_ORDER.map((ph, idx) => {
              const items = project.gateCriteria.filter((c) => c.phase === ph);
              const doneCount = items.filter((c) => c.completed).length;
              const isSelected = selectedGatePhase === ph;
              const isCurrent = project.phase === ph;
              const isPast = idx < currentPhaseIdx;

              return (
                <button
                  key={ph}
                  type="button"
                  onClick={() => setSelectedGatePhase(ph)}
                  className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'border-blue-700 bg-blue-50/60 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-mono text-xs font-semibold">{ph}</span>
                    {isPast && <Check className="h-3.5 w-3.5 text-emerald-700" />}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                    {doneCount}/{items.length} đạt
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    {isCurrent ? 'Hiện tại' : isPast ? 'Đã qua' : 'Sắp tới'}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Gate Checklist */}
          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800">
                {PHASE_LABELS[selectedGatePhase]}
              </div>
              {selectedGatePhase !== project.phase && (
                <button
                  type="button"
                  onClick={() => setProjectPhase(selectedGatePhase)}
                  className="text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline whitespace-nowrap shrink-0"
                >
                  Đặt làm giai đoạn hiện tại
                </button>
              )}
            </div>

            {phaseCriteria.length === 0 ? (
              <p className="py-4 text-xs text-slate-500">
                Chưa có tiêu chí nào cho giai đoạn {selectedGatePhase}.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {phaseCriteria.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start gap-3 py-2.5 transition-colors hover:bg-slate-50/70"
                  >
                    <button
                      type="button"
                      onClick={() => toggleCriterion(c.id)}
                      className="mt-0.5 shrink-0 text-slate-500 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-700"
                      aria-label={c.completed ? 'Đánh dấu chưa đạt' : 'Đánh dấu đã đạt'}
                    >
                      {c.completed ? (
                        <CheckSquare className="h-4 w-4 text-emerald-700" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm font-medium ${
                          c.completed ? 'text-slate-500 line-through' : 'text-slate-900'
                        }`}
                      >
                        {c.label}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span>{c.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Chỉ tiêu: {c.target}</span>
                        <span aria-hidden="true">·</span>
                        <span>{c.owner}</span>
                      </div>
                      {c.note && !c.completed && (
                        <div className="mt-1 text-xs text-amber-800">{c.note}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Line Balancing Chart */}
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 xl:col-span-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Biểu đồ cân bằng chuyền (Cycle Time vs Takt)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Nhấn vào cột công đoạn để mở hồ sơ chi tiết thông số & tài liệu.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pfd')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Mở Lưu đồ PFD
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 flex-1">
            <CycleTimeChart
              stations={project.stations}
              taktTimeSec={project.taktTimeSec}
              onSelectStation={onSelectStation}
            />
          </div>

          <div className="mt-4 grid grid-cols-3 gap-4 border-t border-slate-100 pt-4 text-xs">
            <div>
              <div className="text-slate-500">Điểm nghẽn (Bottleneck)</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900">
                {balance.bottleneckStation
                  ? `${balance.bottleneckStation.code} (${formatCycleTime(balance.bottleneckEffectiveCt)})`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Tổng Cycle Time</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                {formatCycleTime(balance.totalCycleTimeSec)} · {balance.totalOperators} op
              </div>
            </div>
            <div>
              <div className="text-slate-500">Tổn thất cân bằng</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                {formatNumber(balance.balanceLossPct, 1)}%
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Split: Recent ECNs & Open Issues */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Thay đổi kỹ thuật (ECN) gần đây</h2>
            <button
              type="button"
              onClick={() => onNavigate('changes')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Xem tất cả
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {project.ecns.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">Chưa có bản ghi ECN nào.</p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {project.ecns.slice(0, 4).map((ecn) => (
                <div key={ecn.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold text-slate-800">
                      {ecn.code}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        ecn.status === 'Đã triển khai' || ecn.status === 'Đã phê duyệt'
                          ? 'text-emerald-700'
                          : ecn.status === 'Chờ duyệt'
                          ? 'text-amber-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {ecn.status}
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-medium text-slate-900">{ecn.title}</div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {ecn.changeType} · {ecn.phase} · Hiệu lực {ecn.effectiveDate}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Vấn đề sản xuất (Build Issues)</h2>
            <button
              type="button"
              onClick={() => onNavigate('changes')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Mở nhật ký
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {project.issues.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">Không có vấn đề build nào đang mở.</p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {project.issues.slice(0, 4).map((iss) => {
                const st = project.stations.find((s) => s.id === iss.stationId);
                return (
                  <div key={iss.id} className="py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs font-semibold text-slate-800">
                        {iss.code} · {st?.code ?? 'N/A'}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          iss.severity === 'Critical'
                            ? 'text-red-700'
                            : iss.severity === 'Major'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {iss.severity} · {iss.status}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-medium text-slate-900">{iss.title}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      Ảnh hưởng {iss.qtyAffected} pcs · Hạn {iss.dueDate} · {iss.owner}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
