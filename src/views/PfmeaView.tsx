import React, { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { ActionPriority, NpiProject, PfmeaItem, WorkStatus } from '../types/npi';
import {
  calculateActionPriority,
  calculateRpn,
  downloadCsv,
  generateId,
} from '../utils/processMath';
import { RiskMatrixChart } from '../components/ProcessCharts';
import { Modal } from '../components/Modal';

interface PfmeaViewProps {
  project: NpiProject;
  onUpdateProject: (updated: NpiProject) => void;
}

const WORK_STATUSES: WorkStatus[] = ['Mở', 'Đang xử lý', 'Đã xác minh', 'Đóng'];

export function PfmeaView({ project, onUpdateProject }: PfmeaViewProps) {
  const [search, setSearch] = useState('');
  const [apFilter, setApFilter] = useState<'ALL' | ActionPriority>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | WorkStatus>('ALL');
  const [stationFilter, setStationFilter] = useState<string>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PfmeaItem | null>(null);
  const [form, setForm] = useState<PfmeaItem>(() => ({
    id: generateId('fm'),
    stationId: project.stations[0]?.id ?? '',
    processFunction: '',
    failureMode: '',
    failureEffect: '',
    severity: 6,
    potentialCause: '',
    preventionControl: '',
    occurrence: 4,
    detectionControl: '',
    detection: 4,
    recommendedAction: '',
    owner: project.processOwner,
    targetDate: project.phaseTargetDate,
    status: 'Mở',
  }));

  const enriched = useMemo(() => {
    return project.pfmea
      .map((item) => {
        const station = project.stations.find((s) => s.id === item.stationId);
        const rpn = calculateRpn(item.severity, item.occurrence, item.detection);
        const ap = calculateActionPriority(item.severity, item.occurrence, item.detection);
        const hasRevised =
          item.revisedSeverity !== undefined &&
          item.revisedOccurrence !== undefined &&
          item.revisedDetection !== undefined;
        const revisedRpn = hasRevised
          ? calculateRpn(
              item.revisedSeverity!,
              item.revisedOccurrence!,
              item.revisedDetection!
            )
          : null;
        return { item, station, rpn, ap, revisedRpn };
      })
      .filter(({ item, station, ap }) => {
        if (apFilter !== 'ALL' && ap !== apFilter) return false;
        if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
        if (stationFilter !== 'ALL' && item.stationId !== stationFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          const hit =
            item.failureMode.toLowerCase().includes(q) ||
            item.processFunction.toLowerCase().includes(q) ||
            item.potentialCause.toLowerCase().includes(q) ||
            item.owner.toLowerCase().includes(q) ||
            (station?.code.toLowerCase().includes(q) ?? false);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.rpn - a.rpn);
  }, [project.pfmea, project.stations, apFilter, statusFilter, stationFilter, search]);

  const highCount = project.pfmea.filter(
    (f) => calculateActionPriority(f.severity, f.occurrence, f.detection) === 'H'
  ).length;
  const medCount = project.pfmea.filter(
    (f) => calculateActionPriority(f.severity, f.occurrence, f.detection) === 'M'
  ).length;
  const openHighCount = project.pfmea.filter(
    (f) =>
      f.status !== 'Đóng' &&
      calculateActionPriority(f.severity, f.occurrence, f.detection) === 'H'
  ).length;

  const openAdd = () => {
    setEditing(null);
    setForm({
      id: generateId('fm'),
      stationId: project.stations[0]?.id ?? '',
      processFunction: '',
      failureMode: '',
      failureEffect: '',
      severity: 6,
      potentialCause: '',
      preventionControl: '',
      occurrence: 4,
      detectionControl: '',
      detection: 4,
      recommendedAction: '',
      owner: project.processOwner,
      targetDate: project.phaseTargetDate,
      status: 'Mở',
    });
    setModalOpen(true);
  };

  const openEdit = (item: PfmeaItem) => {
    setEditing(item);
    setForm({ ...item });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.failureMode.trim() || !form.stationId) return;

    const clamp10 = (v: number) => Math.min(10, Math.max(1, Math.round(Number(v) || 1)));
    const cleaned: PfmeaItem = {
      ...form,
      severity: clamp10(form.severity),
      occurrence: clamp10(form.occurrence),
      detection: clamp10(form.detection),
      revisedSeverity:
        form.revisedSeverity !== undefined && String(form.revisedSeverity) !== ''
          ? clamp10(form.revisedSeverity)
          : undefined,
      revisedOccurrence:
        form.revisedOccurrence !== undefined && String(form.revisedOccurrence) !== ''
          ? clamp10(form.revisedOccurrence)
          : undefined,
      revisedDetection:
        form.revisedDetection !== undefined && String(form.revisedDetection) !== ''
          ? clamp10(form.revisedDetection)
          : undefined,
    };

    const nextPfmea = editing
      ? project.pfmea.map((f) => (f.id === editing.id ? cleaned : f))
      : [cleaned, ...project.pfmea];

    onUpdateProject({
      ...project,
      pfmea: nextPfmea,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setModalOpen(false);
  };

  const handleDelete = (id: string) => {
    onUpdateProject({
      ...project,
      pfmea: project.pfmea.filter((f) => f.id !== id),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const exportCsv = () => {
    downloadCsv(
      `${project.code}_PFMEA.csv`,
      [
        'Công đoạn',
        'Chức năng quy trình',
        'Chế độ lỗi (Failure Mode)',
        'Ảnh hưởng',
        'S',
        'Nguyên nhân',
        'Phòng ngừa hiện tại',
        'O',
        'Phát hiện hiện tại',
        'D',
        'RPN',
        'AP',
        'Hành động khuyến nghị',
        'Phụ trách',
        'Hạn',
        'Trạng thái',
        "S'",
        "O'",
        "D'",
        "RPN'",
      ],
      enriched.map(({ item, station, rpn, ap, revisedRpn }) => [
        station?.code ?? '',
        item.processFunction,
        item.failureMode,
        item.failureEffect,
        item.severity,
        item.potentialCause,
        item.preventionControl,
        item.occurrence,
        item.detectionControl,
        item.detection,
        rpn,
        ap,
        item.recommendedAction,
        item.owner,
        item.targetDate,
        item.status,
        item.revisedSeverity ?? '',
        item.revisedOccurrence ?? '',
        item.revisedDetection ?? '',
        revisedRpn ?? '',
      ])
    );
  };

  const liveRpn = calculateRpn(form.severity, form.occurrence, form.detection);
  const liveAp = calculateActionPriority(form.severity, form.occurrence, form.detection);

  return (
    <div className="animate-panel-in space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Phân tích rủi ro quá trình (PFMEA · AIAG-VDA)
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Tự động tính RPN (S×O×D) và mức độ ưu tiên hành động AP (H / M / L) cho từng chế độ lỗi.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất CSV
          </button>
          <button
            type="button"
            onClick={openAdd}
            disabled={project.stations.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm chế độ lỗi
          </button>
        </div>
      </div>

      {/* Risk Summary + SxO Matrix */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-4 xl:col-span-7 xl:items-center">
          <div>
            <div className="text-xs text-slate-500">Tổng chế độ lỗi</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {project.pfmea.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Ưu tiên Cao (AP = H)</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-red-700 tabular-nums">
              {highCount}
            </div>
            <div className="text-[11px] text-slate-500">{openHighCount} đang mở</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Ưu tiên TB (AP = M)</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
              {medCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Đã đóng</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {project.pfmea.filter((f) => f.status === 'Đóng').length}
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5">
          <RiskMatrixChart items={project.pfmea} />
        </section>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 md:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm lỗi, nguyên nhân, phụ trách..."
            className="w-full rounded-md border border-slate-200 py-1.5 pr-3 pl-9 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5 text-xs">
            {(['ALL', 'H', 'M', 'L'] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setApFilter(level)}
                className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  apFilter === level
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {level === 'ALL' ? 'Mọi AP' : `AP: ${level}`}
              </button>
            ))}
          </div>

          <select
            value={stationFilter}
            onChange={(e) => setStationFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-700 focus:outline-none"
          >
            <option value="ALL">Tất cả công đoạn</option>
            {project.stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} · {s.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | WorkStatus)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-700 focus:outline-none"
          >
            <option value="ALL">Mọi trạng thái</option>
            {WORK_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* PFMEA Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Trạm</th>
                <th className="px-4 py-3 font-semibold min-w-[210px]">Chế độ lỗi & Ảnh hưởng</th>
                <th className="px-4 py-3 font-semibold min-w-[190px]">Nguyên nhân & Kiểm soát</th>
                <th className="px-2 py-3 text-center font-semibold">S</th>
                <th className="px-2 py-3 text-center font-semibold">O</th>
                <th className="px-2 py-3 text-center font-semibold">D</th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">RPN</th>
                <th className="px-3 py-3 text-center font-semibold whitespace-nowrap">AP</th>
                <th className="px-4 py-3 font-semibold min-w-[190px]">Hành động & RPN'</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">Trạng thái</th>
                <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {enriched.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-500">
                    Không có mục PFMEA nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                enriched.map(({ item, station, rpn, ap, revisedRpn }) => (
                  <tr key={item.id} className="align-top transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                      {station?.code ?? 'N/A'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{item.failureMode}</div>
                      <div className="mt-0.5 text-slate-600">{item.failureEffect}</div>
                      <div className="mt-1 text-[11px] text-slate-400">
                        Chức năng: {item.processFunction}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{item.potentialCause}</div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Phòng ngừa: {item.preventionControl || '—'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        Phát hiện: {item.detectionControl || '—'}
                      </div>
                    </td>
                    <td className="px-2 py-3 text-center font-mono tabular-nums text-slate-900">
                      {item.severity}
                    </td>
                    <td className="px-2 py-3 text-center font-mono tabular-nums text-slate-900">
                      {item.occurrence}
                    </td>
                    <td className="px-2 py-3 text-center font-mono tabular-nums text-slate-900">
                      {item.detection}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        rpn >= 120
                          ? 'text-red-700'
                          : rpn >= 80
                          ? 'text-amber-700'
                          : 'text-slate-800'
                      }`}
                    >
                      {rpn}
                    </td>
                    <td
                      className={`px-3 py-3 text-center font-mono font-bold whitespace-nowrap ${
                        ap === 'H'
                          ? 'text-red-700'
                          : ap === 'M'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {ap}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{item.recommendedAction || '—'}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                        <span>{item.owner}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{item.targetDate}</span>
                        {revisedRpn !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-emerald-700">
                              RPN': {revisedRpn}
                            </span>
                          </>
                        )}
                      </div>
                    </td>
                    <td
                      className={`px-3 py-3 font-medium whitespace-nowrap ${
                        item.status === 'Đóng' || item.status === 'Đã xác minh'
                          ? 'text-emerald-700'
                          : item.status === 'Đang xử lý'
                          ? 'text-blue-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {item.status}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        aria-label="Sửa"
                        className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        aria-label="Xóa"
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Chỉnh sửa mục PFMEA' : 'Thêm chế độ lỗi PFMEA'}
        subtitle={`Xem trước tự động — RPN: ${liveRpn} · Mức ưu tiên AP: ${liveAp}`}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Công đoạn *</span>
              <select
                required
                value={form.stationId}
                onChange={(e) => setForm({ ...form, stationId: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {project.stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Chức năng quy trình</span>
              <input
                type="text"
                value={form.processFunction}
                onChange={(e) => setForm({ ...form, processFunction: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Chế độ lỗi (Failure Mode) *</span>
              <input
                type="text"
                required
                value={form.failureMode}
                onChange={(e) => setForm({ ...form, failureMode: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Ảnh hưởng (Failure Effect)</span>
              <input
                type="text"
                value={form.failureEffect}
                onChange={(e) => setForm({ ...form, failureEffect: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Nguyên nhân tiềm ẩn</span>
            <input
              type="text"
              value={form.potentialCause}
              onChange={(e) => setForm({ ...form, potentialCause: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Kiểm soát phòng ngừa</span>
              <input
                type="text"
                value={form.preventionControl}
                onChange={(e) => setForm({ ...form, preventionControl: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Kiểm soát phát hiện</span>
              <input
                type="text"
                value={form.detectionControl}
                onChange={(e) => setForm({ ...form, detectionControl: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-5">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">S (1-10)</span>
              <input
                type="number"
                min={1}
                max={10}
                value={form.severity}
                onChange={(e) => setForm({ ...form, severity: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">O (1-10)</span>
              <input
                type="number"
                min={1}
                max={10}
                value={form.occurrence}
                onChange={(e) => setForm({ ...form, occurrence: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">D (1-10)</span>
              <input
                type="number"
                min={1}
                max={10}
                value={form.detection}
                onChange={(e) => setForm({ ...form, detection: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <div>
              <div className="text-xs font-medium text-slate-500">RPN</div>
              <div
                className={`mt-2 font-mono text-lg font-semibold tabular-nums ${
                  liveRpn >= 120 ? 'text-red-700' : liveRpn >= 80 ? 'text-amber-700' : 'text-slate-900'
                }`}
              >
                {liveRpn}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Action Priority</div>
              <div
                className={`mt-2 font-mono text-lg font-bold ${
                  liveAp === 'H' ? 'text-red-700' : liveAp === 'M' ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {liveAp}
              </div>
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Hành động khuyến nghị (CAPA)</span>
            <textarea
              rows={2}
              value={form.recommendedAction}
              onChange={(e) => setForm({ ...form, recommendedAction: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Người phụ trách</span>
              <input
                type="text"
                value={form.owner}
                onChange={(e) => setForm({ ...form, owner: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Hạn hoàn thành</span>
              <input
                type="date"
                value={form.targetDate}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Trạng thái</span>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as WorkStatus })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {WORK_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <div className="mb-2 text-xs font-semibold text-slate-700">
              Đánh giá lại sau hành động (Tùy chọn)
            </div>
            <div className="grid grid-cols-3 gap-4">
              <label className="block">
                <span className="text-xs text-slate-600">S'</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={form.revisedSeverity ?? ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      revisedSeverity: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-600">O'</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={form.revisedOccurrence ?? ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      revisedOccurrence: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-600">D'</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={form.revisedDetection ?? ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      revisedDetection: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
                />
              </label>
            </div>
          </div>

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
              {editing ? 'Lưu thay đổi' : 'Thêm mục PFMEA'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
