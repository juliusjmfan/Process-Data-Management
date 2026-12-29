import React, { useMemo, useState } from 'react';
import { BarChart3, Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { ControlPlanItem, NpiProject } from '../types/npi';
import {
  calculateSpcMetrics,
  downloadCsv,
  formatNumber,
  generateId,
  parseSampleInput,
} from '../utils/processMath';
import { CapabilityHistogram } from '../components/ProcessCharts';
import { Drawer, Modal } from '../components/Modal';

interface ControlPlanViewProps {
  project: NpiProject;
  onUpdateProject: (updated: NpiProject) => void;
}

export function ControlPlanView({ project, onUpdateProject }: ControlPlanViewProps) {
  const [ctqOnly, setCtqOnly] = useState(false);
  const [spcTarget, setSpcTarget] = useState<ControlPlanItem | null>(null);
  const [rawSamples, setRawSamples] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ControlPlanItem | null>(null);
  const [form, setForm] = useState<ControlPlanItem>(() => ({
    id: generateId('cp'),
    stationId: project.stations[0]?.id ?? '',
    charCode: `CTQ-0${project.controlPlan.length + 1}`,
    characteristic: '',
    isCtq: true,
    charType: 'Quy trình',
    unit: 'mm',
    nominal: 10,
    lsl: 9.5,
    usl: 10.5,
    gauge: '',
    sampleSize: '5 pcs',
    frequency: 'Mỗi 2 giờ',
    controlMethod: 'Xbar-R',
    reactionPlan: '',
    samples: [],
  }));

  const rows = useMemo(() => {
    return project.controlPlan
      .filter((item) => (!ctqOnly ? true : item.isCtq))
      .map((item) => ({
        item,
        station: project.stations.find((s) => s.id === item.stationId),
        spc: calculateSpcMetrics(item.samples, item.lsl, item.usl),
      }));
  }, [project.controlPlan, project.stations, ctqOnly]);

  const openSpc = (item: ControlPlanItem) => {
    setSpcTarget(item);
    setRawSamples(item.samples.join(', '));
  };

  const liveSamples = parseSampleInput(rawSamples);
  const liveSpc = spcTarget
    ? calculateSpcMetrics(liveSamples, spcTarget.lsl, spcTarget.usl)
    : null;

  const saveSpcSamples = () => {
    if (!spcTarget) return;
    const nextPlan = project.controlPlan.map((c) =>
      c.id === spcTarget.id ? { ...c, samples: liveSamples } : c
    );
    onUpdateProject({
      ...project,
      controlPlan: nextPlan,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setSpcTarget({ ...spcTarget, samples: liveSamples });
  };

  const openAdd = () => {
    setEditing(null);
    setForm({
      id: generateId('cp'),
      stationId: project.stations[0]?.id ?? '',
      charCode: `CTQ-${String(project.controlPlan.length + 1).padStart(2, '0')}`,
      characteristic: '',
      isCtq: true,
      charType: 'Quy trình',
      unit: 'mm',
      nominal: 10,
      lsl: 9.5,
      usl: 10.5,
      gauge: '',
      sampleSize: '5 pcs',
      frequency: 'Mỗi 2 giờ',
      controlMethod: 'Xbar-R',
      reactionPlan: '',
      samples: [],
    });
    setModalOpen(true);
  };

  const openEdit = (item: ControlPlanItem) => {
    setEditing(item);
    setForm({ ...item });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.characteristic.trim() || !form.stationId) return;

    const lsl = Number(form.lsl);
    const usl = Number(form.usl);
    const nominal = Number(form.nominal);
    const cleaned: ControlPlanItem = {
      ...form,
      charCode: form.charCode.trim().toUpperCase(),
      characteristic: form.characteristic.trim(),
      nominal: Number.isFinite(nominal) ? nominal : 0,
      lsl: Number.isFinite(lsl) ? lsl : 0,
      usl: Number.isFinite(usl) && usl > lsl ? usl : lsl + 1,
    };

    const nextPlan = editing
      ? project.controlPlan.map((c) => (c.id === editing.id ? cleaned : c))
      : [...project.controlPlan, cleaned];

    onUpdateProject({
      ...project,
      controlPlan: nextPlan,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setModalOpen(false);
  };

  const handleDelete = (id: string) => {
    onUpdateProject({
      ...project,
      controlPlan: project.controlPlan.filter((c) => c.id !== id),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const exportCsv = () => {
    downloadCsv(
      `${project.code}_Control_Plan.csv`,
      [
        'Mã CTQ',
        'Công đoạn',
        'Đặc tính',
        'CTQ',
        'Loại',
        'Nominal',
        'LSL',
        'USL',
        'Đơn vị',
        'Thiết bị đo',
        'Cỡ mẫu',
        'Tần suất',
        'Phương pháp kiểm soát',
        'Kế hoạch phản ứng',
        'Số mẫu',
        'Mean',
        'StdDev',
        'Cp',
        'Cpk',
      ],
      rows.map(({ item, station, spc }) => [
        item.charCode,
        station?.code ?? '',
        item.characteristic,
        item.isCtq ? 'Có' : 'Không',
        item.charType,
        item.nominal,
        item.lsl,
        item.usl,
        item.unit,
        item.gauge,
        item.sampleSize,
        item.frequency,
        item.controlMethod,
        item.reactionPlan,
        spc.count,
        spc.count > 0 ? spc.mean.toFixed(4) : '',
        spc.count > 1 ? spc.stdDev.toFixed(4) : '',
        spc.cp !== null ? spc.cp.toFixed(2) : '',
        spc.cpk !== null ? spc.cpk.toFixed(2) : '',
      ])
    );
  };

  return (
    <div className="animate-panel-in space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Kế hoạch kiểm soát (Control Plan) & Phân tích SPC / Cpk
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Quản lý dung sai LSL/USL, phương pháp đo và nhập dữ liệu mẫu để tính ngay Cp, Cpk và Histogram.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCtqOnly((prev) => !prev)}
            className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              ctqOnly
                ? 'border-blue-700 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {ctqOnly ? 'Đang lọc: Chỉ CTQ' : 'Hiển thị: Tất cả'}
          </button>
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
            Thêm thông số kiểm soát
          </button>
        </div>
      </div>

      {/* Control Plan Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Mã / Trạm</th>
                <th className="px-4 py-3 font-semibold min-w-[200px]">Đặc tính kiểm soát</th>
                <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Dung sai (LSL / Nom / USL)</th>
                <th className="px-4 py-3 font-semibold min-w-[160px]">Thiết bị đo & Lấy mẫu</th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">n</th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">Mean</th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">Cp</th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">Cpk</th>
                <th className="px-4 py-3 font-semibold min-w-[170px]">Phản ứng (Reaction Plan)</th>
                <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-sm text-slate-500">
                    Chưa có đặc tính nào trong Control Plan.
                  </td>
                </tr>
              ) : (
                rows.map(({ item, station, spc }) => {
                  const cpkClass =
                    spc.cpk === null
                      ? 'text-slate-400'
                      : spc.cpk >= 1.33
                      ? 'text-emerald-700'
                      : spc.cpk >= 1.0
                      ? 'text-amber-700'
                      : 'text-red-700';

                  return (
                    <tr key={item.id} className="align-top transition-colors hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-900">
                          {item.charCode}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {station?.code ?? 'N/A'} {item.isCtq ? '· CTQ' : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{item.characteristic}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {item.charType} · {item.controlMethod}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-800">
                        {item.lsl} / <span className="font-semibold">{item.nominal}</span> / {item.usl}{' '}
                        <span className="text-slate-500">{item.unit}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800">{item.gauge || '—'}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {item.sampleSize} · {item.frequency}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700">
                        {spc.count}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-800">
                        {spc.count > 0 ? formatNumber(spc.mean, 3) : '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-800">
                        {formatNumber(spc.cp, 2)}
                      </td>
                      <td className={`px-3 py-3 text-right font-mono font-semibold tabular-nums ${cpkClass}`}>
                        {formatNumber(spc.cpk, 2)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{item.reactionPlan || '—'}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openSpc(item)}
                          className="mr-1.5 inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                        >
                          <BarChart3 className="h-3 w-3" />
                          SPC
                        </button>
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SPC Analyzer Slide-Over Drawer */}
      <Drawer
        open={!!spcTarget}
        onClose={() => setSpcTarget(null)}
        title={spcTarget ? `Phân tích SPC · ${spcTarget.charCode}` : ''}
        subtitle={
          spcTarget
            ? `${spcTarget.characteristic} (${spcTarget.lsl} – ${spcTarget.usl} ${spcTarget.unit})`
            : ''
        }
        widthClass="max-w-2xl"
      >
        {spcTarget && liveSpc && (
          <div className="space-y-6">
            {/* Live capability KPI strip */}
            <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
              <div>
                <div className="text-[11px] text-slate-500">Cpk (Chuẩn ≥ 1.33)</div>
                <div
                  className={`mt-0.5 font-mono text-xl font-semibold tabular-nums ${
                    liveSpc.cpk === null
                      ? 'text-slate-400'
                      : liveSpc.cpk >= 1.33
                      ? 'text-emerald-700'
                      : liveSpc.cpk >= 1.0
                      ? 'text-amber-700'
                      : 'text-red-700'
                  }`}
                >
                  {formatNumber(liveSpc.cpk, 3)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Cp</div>
                <div className="mt-0.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  {formatNumber(liveSpc.cp, 3)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Mean / σ</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {liveSpc.count > 0 ? formatNumber(liveSpc.mean, 3) : '—'}
                </div>
                <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                  σ = {liveSpc.count > 1 ? formatNumber(liveSpc.stdDev, 4) : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Vượt dung sai (OOS)</div>
                <div
                  className={`mt-0.5 font-mono text-xl font-semibold tabular-nums ${
                    liveSpc.outOfSpecCount > 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {liveSpc.outOfSpecCount}/{liveSpc.count}
                </div>
                <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                  Yield {formatNumber(liveSpc.yieldEstimate, 1)}%
                </div>
              </div>
            </div>

            {/* Histogram */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-2 text-xs font-semibold text-slate-800">
                Biểu đồ phân bố mẫu & Đường chuẩn Gauss
              </div>
              <CapabilityHistogram
                samples={liveSamples}
                lsl={spcTarget.lsl}
                usl={spcTarget.usl}
                nominal={spcTarget.nominal}
                unit={spcTarget.unit}
              />
            </div>

            {/* Detail stats */}
            <div className="grid grid-cols-4 gap-3 text-xs">
              <div className="border-t border-slate-200 pt-2">
                <div className="text-slate-500">Cpu</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatNumber(liveSpc.cpu, 3)}
                </div>
              </div>
              <div className="border-t border-slate-200 pt-2">
                <div className="text-slate-500">Cpl</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatNumber(liveSpc.cpl, 3)}
                </div>
              </div>
              <div className="border-t border-slate-200 pt-2">
                <div className="text-slate-500">Min</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                  {liveSpc.count > 0 ? formatNumber(liveSpc.min, 3) : '—'}
                </div>
              </div>
              <div className="border-t border-slate-200 pt-2">
                <div className="text-slate-500">Max</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                  {liveSpc.count > 0 ? formatNumber(liveSpc.max, 3) : '—'}
                </div>
              </div>
            </div>

            {/* Sample Data Editor */}
            <div>
              <label className="block">
                <span className="text-xs font-semibold text-slate-800">
                  Dữ liệu đo mẫu (ngăn cách bằng dấu phẩy, khoảng trắng hoặc xuống dòng)
                </span>
                <textarea
                  rows={5}
                  value={rawSamples}
                  onChange={(e) => setRawSamples(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                  placeholder="Ví dụ: 0.35, 0.36, 0.34, 0.35..."
                />
              </label>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Đã nhận diện <strong className="font-mono">{liveSamples.length}</strong> giá trị hợp lệ.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRawSamples(spcTarget.samples.join(', '))}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Hoàn tác
                  </button>
                  <button
                    type="button"
                    onClick={saveSpcSamples}
                    className="rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                  >
                    Lưu bộ mẫu
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Add/Edit Control Plan Item Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Chỉnh sửa ${editing.charCode}` : 'Thêm thông số Control Plan'}
        subtitle="Thiết lập giới hạn kỹ thuật (LSL/Nominal/USL) và kế hoạch phản ứng."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Mã đặc tính *</span>
              <input
                type="text"
                required
                value={form.charCode}
                onChange={(e) => setForm({ ...form, charCode: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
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
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Tên đặc tính kiểm soát *</span>
            <input
              type="text"
              required
              value={form.characteristic}
              onChange={(e) => setForm({ ...form, characteristic: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">LSL</span>
              <input
                type="number"
                step="any"
                value={form.lsl}
                onChange={(e) => setForm({ ...form, lsl: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Nominal</span>
              <input
                type="number"
                step="any"
                value={form.nominal}
                onChange={(e) => setForm({ ...form, nominal: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">USL</span>
              <input
                type="number"
                step="any"
                value={form.usl}
                onChange={(e) => setForm({ ...form, usl: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Đơn vị</span>
              <input
                type="text"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.isCtq}
                onChange={(e) => setForm({ ...form, isCtq: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <span className="font-medium text-slate-800">Đánh dấu là CTQ (Critical to Quality)</span>
            </label>
            <div className="flex items-center gap-3">
              <span className="text-slate-600">Loại:</span>
              {(['Sản phẩm', 'Quy trình'] as const).map((tp) => (
                <label key={tp} className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    name="charType"
                    checked={form.charType === tp}
                    onChange={() => setForm({ ...form, charType: tp })}
                    className="text-blue-700"
                  />
                  <span>{tp}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Thiết bị đo / Gauge</span>
              <input
                type="text"
                value={form.gauge}
                onChange={(e) => setForm({ ...form, gauge: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Cỡ mẫu</span>
              <input
                type="text"
                value={form.sampleSize}
                onChange={(e) => setForm({ ...form, sampleSize: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Tần suất</span>
              <input
                type="text"
                value={form.frequency}
                onChange={(e) => setForm({ ...form, frequency: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Phương pháp kiểm soát</span>
            <input
              type="text"
              value={form.controlMethod}
              onChange={(e) => setForm({ ...form, controlMethod: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Kế hoạch phản ứng (Reaction Plan)</span>
            <textarea
              rows={2}
              value={form.reactionPlan}
              onChange={(e) => setForm({ ...form, reactionPlan: e.target.value })}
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
              {editing ? 'Lưu thay đổi' : 'Thêm đặc tính'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
