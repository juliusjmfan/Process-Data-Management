import React, { useState } from 'react';
import { Download, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  BuildIssue,
  EcnRecord,
  EcnStatus,
  IssueSeverity,
  NpiPhase,
  NpiProject,
  WorkStatus,
} from '../types/npi';
import { downloadCsv, generateId, PHASE_ORDER } from '../utils/processMath';
import { Modal } from '../components/Modal';

interface ChangesViewProps {
  project: NpiProject;
  onUpdateProject: (updated: NpiProject) => void;
}

const ECN_STATUSES: EcnStatus[] = ['Nháp', 'Chờ duyệt', 'Đã phê duyệt', 'Đã triển khai', 'Từ chối'];
const CHANGE_TYPES: EcnRecord['changeType'][] = [
  'Thiết bị / Jig',
  'Thông số quy trình',
  'Tài liệu WI',
  'Vật liệu / BOM',
  'Layout chuyền',
];
const WORK_STATUSES: WorkStatus[] = ['Mở', 'Đang xử lý', 'Đã xác minh', 'Đóng'];

export function ChangesView({ project, onUpdateProject }: ChangesViewProps) {
  const [subTab, setSubTab] = useState<'ecn' | 'issues'>('ecn');

  // ECN state
  const [ecnModalOpen, setEcnModalOpen] = useState(false);
  const [editingEcn, setEditingEcn] = useState<EcnRecord | null>(null);
  const [ecnForm, setEcnForm] = useState<EcnRecord>(() => ({
    id: generateId('ecn'),
    code: `ECN-${new Date().getFullYear()}-${String(project.ecns.length + 1).padStart(3, '0')}`,
    title: '',
    phase: project.phase,
    affectedStationIds: project.stations[0] ? [project.stations[0].id] : [],
    changeType: 'Thông số quy trình',
    impact: 'Trung bình',
    status: 'Nháp',
    effectiveDate: project.phaseTargetDate,
    owner: project.processOwner,
    beforeSummary: '',
    afterSummary: '',
    reason: '',
  }));

  // Issue state
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [editingIssue, setEditingIssue] = useState<BuildIssue | null>(null);
  const [issueForm, setIssueForm] = useState<BuildIssue>(() => ({
    id: generateId('iss'),
    code: `ISS-${project.phase}-${String(project.issues.length + 101)}`,
    title: '',
    phase: project.phase,
    stationId: project.stations[0]?.id ?? '',
    severity: 'Major',
    status: 'Mở',
    owner: project.processOwner,
    dueDate: project.phaseTargetDate,
    qtyAffected: 1,
    rootCause: '',
    containment: '',
    correctiveAction: '',
  }));

  const openAddEcn = () => {
    setEditingEcn(null);
    setEcnForm({
      id: generateId('ecn'),
      code: `ECN-${new Date().getFullYear()}-${String(project.ecns.length + 45).padStart(3, '0')}`,
      title: '',
      phase: project.phase,
      affectedStationIds: project.stations[0] ? [project.stations[0].id] : [],
      changeType: 'Thông số quy trình',
      impact: 'Trung bình',
      status: 'Chờ duyệt',
      effectiveDate: project.phaseTargetDate,
      owner: project.processOwner,
      beforeSummary: '',
      afterSummary: '',
      reason: '',
    });
    setEcnModalOpen(true);
  };

  const openEditEcn = (ecn: EcnRecord) => {
    setEditingEcn(ecn);
    setEcnForm({ ...ecn });
    setEcnModalOpen(true);
  };

  const saveEcn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ecnForm.code.trim() || !ecnForm.title.trim()) return;
    const nextEcns = editingEcn
      ? project.ecns.map((x) => (x.id === editingEcn.id ? ecnForm : x))
      : [ecnForm, ...project.ecns];
    onUpdateProject({
      ...project,
      ecns: nextEcns,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setEcnModalOpen(false);
  };

  const deleteEcn = (id: string) => {
    onUpdateProject({
      ...project,
      ecns: project.ecns.filter((x) => x.id !== id),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const toggleEcnStation = (stId: string) => {
    const exists = ecnForm.affectedStationIds.includes(stId);
    setEcnForm({
      ...ecnForm,
      affectedStationIds: exists
        ? ecnForm.affectedStationIds.filter((id) => id !== stId)
        : [...ecnForm.affectedStationIds, stId],
    });
  };

  const openAddIssue = () => {
    setEditingIssue(null);
    setIssueForm({
      id: generateId('iss'),
      code: `ISS-${project.phase}-${String(project.issues.length + 112)}`,
      title: '',
      phase: project.phase,
      stationId: project.stations[0]?.id ?? '',
      severity: 'Major',
      status: 'Mở',
      owner: project.processOwner,
      dueDate: project.phaseTargetDate,
      qtyAffected: 1,
      rootCause: '',
      containment: '',
      correctiveAction: '',
    });
    setIssueModalOpen(true);
  };

  const openEditIssue = (iss: BuildIssue) => {
    setEditingIssue(iss);
    setIssueForm({ ...iss });
    setIssueModalOpen(true);
  };

  const saveIssue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueForm.code.trim() || !issueForm.title.trim()) return;
    const nextIssues = editingIssue
      ? project.issues.map((x) => (x.id === editingIssue.id ? issueForm : x))
      : [issueForm, ...project.issues];
    onUpdateProject({
      ...project,
      issues: nextIssues,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setIssueModalOpen(false);
  };

  const deleteIssue = (id: string) => {
    onUpdateProject({
      ...project,
      issues: project.issues.filter((x) => x.id !== id),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const exportCsv = () => {
    if (subTab === 'ecn') {
      downloadCsv(
        `${project.code}_ECN.csv`,
        ['Mã ECN', 'Tiêu đề', 'Giai đoạn', 'Loại thay đổi', 'Mức ảnh hưởng', 'Trạng thái', 'Ngày hiệu lực', 'Phụ trách', 'Trước', 'Sau', 'Lý do'],
        project.ecns.map((e) => [
          e.code,
          e.title,
          e.phase,
          e.changeType,
          e.impact,
          e.status,
          e.effectiveDate,
          e.owner,
          e.beforeSummary,
          e.afterSummary,
          e.reason,
        ])
      );
    } else {
      downloadCsv(
        `${project.code}_Build_Issues.csv`,
        ['Mã', 'Tiêu đề', 'Giai đoạn', 'Công đoạn', 'Mức độ', 'Trạng thái', 'SL ảnh hưởng', 'Phụ trách', 'Hạn', 'Nguyên nhân gốc', 'Ngăn chặn tạm', 'Khắc phục'],
        project.issues.map((iss) => [
          iss.code,
          iss.title,
          iss.phase,
          project.stations.find((s) => s.id === iss.stationId)?.code ?? '',
          iss.severity,
          iss.status,
          iss.qtyAffected,
          iss.owner,
          iss.dueDate,
          iss.rootCause,
          iss.containment,
          iss.correctiveAction,
        ])
      );
    }
  };

  return (
    <div className="animate-panel-in space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Quản lý thay đổi (ECN/ECO) & Vấn đề build
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Theo dõi so sánh Trước/Sau của thay đổi quy trình và nhật ký xử lý lỗi trong các đợt EVT/DVT/PVT.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setSubTab('ecn')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                subTab === 'ecn' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              ECN / ECO ({project.ecns.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('issues')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                subTab === 'issues' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Vấn đề Build ({project.issues.length})
            </button>
          </div>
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
            onClick={subTab === 'ecn' ? openAddEcn : openAddIssue}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {subTab === 'ecn' ? 'Tạo ECN mới' : 'Ghi nhận vấn đề'}
          </button>
        </div>
      </div>

      {subTab === 'ecn' ? (
        <div className="space-y-4">
          {project.ecns.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
              Chưa có yêu cầu thay đổi kỹ thuật (ECN) nào.
            </div>
          ) : (
            project.ecns.map((ecn) => {
              const affectedCodes = ecn.affectedStationIds
                .map((id) => project.stations.find((s) => s.id === id)?.code)
                .filter(Boolean)
                .join(', ');
              return (
                <article
                  key={ecn.id}
                  className="rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900">{ecn.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ecn.phase}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ecn.changeType}</span>
                        <span aria-hidden="true">·</span>
                        <span>Ảnh hưởng: {ecn.impact}</span>
                        {affectedCodes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-slate-700">{affectedCodes}</span>
                          </>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-base font-semibold text-slate-900">{ecn.title}</h3>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span
                        className={`text-xs font-semibold ${
                          ecn.status === 'Đã triển khai' || ecn.status === 'Đã phê duyệt'
                            ? 'text-emerald-700'
                            : ecn.status === 'Chờ duyệt'
                            ? 'text-amber-700'
                            : ecn.status === 'Từ chối'
                            ? 'text-red-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {ecn.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditEcn(ecn)}
                        aria-label="Sửa"
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteEcn(ecn.id)}
                        aria-label="Xóa"
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-xs md:grid-cols-2">
                    <div>
                      <div className="font-semibold text-slate-500">Trước thay đổi</div>
                      <p className="mt-1 text-slate-700">{ecn.beforeSummary || '—'}</p>
                    </div>
                    <div>
                      <div className="font-semibold text-blue-700">Sau thay đổi</div>
                      <p className="mt-1 text-slate-900">{ecn.afterSummary || '—'}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span>Lý do: {ecn.reason || '—'}</span>
                    <span className="font-mono">
                      Hiệu lực {ecn.effectiveDate} · {ecn.owner}
                    </span>
                  </div>
                </article>
              );
            })
          )}
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Mã / Trạm</th>
                  <th className="px-4 py-3 font-semibold min-w-[200px]">Mô tả vấn đề</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Mức độ</th>
                  <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">SL lỗi</th>
                  <th className="px-4 py-3 font-semibold min-w-[200px]">Nguyên nhân gốc & Khắc phục</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Phụ trách / Hạn</th>
                  <th className="px-3 py-3 font-semibold whitespace-nowrap">Trạng thái</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {project.issues.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                      Không có vấn đề build nào được ghi nhận.
                    </td>
                  </tr>
                ) : (
                  project.issues.map((iss) => {
                    const st = project.stations.find((s) => s.id === iss.stationId);
                    return (
                      <tr key={iss.id} className="align-top transition-colors hover:bg-slate-50/70">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-mono font-semibold text-slate-900">{iss.code}</div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {st?.code ?? 'N/A'} · {iss.phase}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{iss.title}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            Ngăn chặn: {iss.containment || '—'}
                          </div>
                        </td>
                        <td
                          className={`px-4 py-3 font-semibold whitespace-nowrap ${
                            iss.severity === 'Critical'
                              ? 'text-red-700'
                              : iss.severity === 'Major'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {iss.severity}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-800">
                          {iss.qtyAffected}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-800">{iss.rootCause || '—'}</div>
                          <div className="mt-1 text-[11px] text-blue-800">
                            CAPA: {iss.correctiveAction || '—'}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="text-slate-800">{iss.owner}</div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {iss.dueDate}
                          </div>
                        </td>
                        <td
                          className={`px-3 py-3 font-medium whitespace-nowrap ${
                            iss.status === 'Đóng' || iss.status === 'Đã xác minh'
                              ? 'text-emerald-700'
                              : iss.status === 'Đang xử lý'
                              ? 'text-blue-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {iss.status}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditIssue(iss)}
                            aria-label="Sửa"
                            className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteIssue(iss.id)}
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
      )}

      {/* ECN Modal */}
      <Modal
        open={ecnModalOpen}
        onClose={() => setEcnModalOpen(false)}
        title={editingEcn ? `Chỉnh sửa ${editingEcn.code}` : 'Tạo yêu cầu thay đổi (ECN)'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={saveEcn} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Mã ECN *</span>
              <input
                type="text"
                required
                value={ecnForm.code}
                onChange={(e) => setEcnForm({ ...ecnForm, code: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Tiêu đề thay đổi *</span>
              <input
                type="text"
                required
                value={ecnForm.title}
                onChange={(e) => setEcnForm({ ...ecnForm, title: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Giai đoạn</span>
              <select
                value={ecnForm.phase}
                onChange={(e) => setEcnForm({ ...ecnForm, phase: e.target.value as NpiPhase })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {PHASE_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Loại thay đổi</span>
              <select
                value={ecnForm.changeType}
                onChange={(e) =>
                  setEcnForm({
                    ...ecnForm,
                    changeType: e.target.value as EcnRecord['changeType'],
                  })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {CHANGE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Mức ảnh hưởng</span>
              <select
                value={ecnForm.impact}
                onChange={(e) =>
                  setEcnForm({
                    ...ecnForm,
                    impact: e.target.value as EcnRecord['impact'],
                  })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                <option value="Thấp">Thấp</option>
                <option value="Trung bình">Trung bình</option>
                <option value="Cao">Cao</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Trạng thái</span>
              <select
                value={ecnForm.status}
                onChange={(e) =>
                  setEcnForm({ ...ecnForm, status: e.target.value as EcnStatus })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {ECN_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {project.stations.length > 0 && (
            <div>
              <span className="text-xs font-medium text-slate-700">Công đoạn bị ảnh hưởng</span>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {project.stations.map((s) => {
                  const selected = ecnForm.affectedStationIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleEcnStation(s.id)}
                      className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors ${
                        selected
                          ? 'border-blue-700 bg-blue-50 font-semibold text-blue-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {s.code}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Nội dung Trước thay đổi</span>
              <textarea
                rows={3}
                value={ecnForm.beforeSummary}
                onChange={(e) => setEcnForm({ ...ecnForm, beforeSummary: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Nội dung Sau thay đổi</span>
              <textarea
                rows={3}
                value={ecnForm.afterSummary}
                onChange={(e) => setEcnForm({ ...ecnForm, afterSummary: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Lý do kỹ thuật</span>
            <input
              type="text"
              value={ecnForm.reason}
              onChange={(e) => setEcnForm({ ...ecnForm, reason: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Người đề xuất</span>
              <input
                type="text"
                value={ecnForm.owner}
                onChange={(e) => setEcnForm({ ...ecnForm, owner: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Ngày hiệu lực</span>
              <input
                type="date"
                value={ecnForm.effectiveDate}
                onChange={(e) => setEcnForm({ ...ecnForm, effectiveDate: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setEcnModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              {editingEcn ? 'Lưu ECN' : 'Tạo ECN'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Issue Modal */}
      <Modal
        open={issueModalOpen}
        onClose={() => setIssueModalOpen(false)}
        title={editingIssue ? `Chỉnh sửa ${editingIssue.code}` : 'Ghi nhận vấn đề build'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={saveIssue} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Mã vấn đề *</span>
              <input
                type="text"
                required
                value={issueForm.code}
                onChange={(e) => setIssueForm({ ...issueForm, code: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Tiêu đề *</span>
              <input
                type="text"
                required
                value={issueForm.title}
                onChange={(e) => setIssueForm({ ...issueForm, title: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Công đoạn</span>
              <select
                value={issueForm.stationId}
                onChange={(e) => setIssueForm({ ...issueForm, stationId: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {project.stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Mức độ</span>
              <select
                value={issueForm.severity}
                onChange={(e) =>
                  setIssueForm({ ...issueForm, severity: e.target.value as IssueSeverity })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                <option value="Critical">Critical</option>
                <option value="Major">Major</option>
                <option value="Minor">Minor</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">SL ảnh hưởng</span>
              <input
                type="number"
                min={0}
                value={issueForm.qtyAffected}
                onChange={(e) =>
                  setIssueForm({ ...issueForm, qtyAffected: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Trạng thái</span>
              <select
                value={issueForm.status}
                onChange={(e) =>
                  setIssueForm({ ...issueForm, status: e.target.value as WorkStatus })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {WORK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Nguyên nhân gốc (Root Cause)</span>
            <textarea
              rows={2}
              value={issueForm.rootCause}
              onChange={(e) => setIssueForm({ ...issueForm, rootCause: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Hành động ngăn chặn tạm (Containment)</span>
            <input
              type="text"
              value={issueForm.containment}
              onChange={(e) => setIssueForm({ ...issueForm, containment: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Hành động khắc phục (Corrective Action)</span>
            <input
              type="text"
              value={issueForm.correctiveAction}
              onChange={(e) => setIssueForm({ ...issueForm, correctiveAction: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Người phụ trách</span>
              <input
                type="text"
                value={issueForm.owner}
                onChange={(e) => setIssueForm({ ...issueForm, owner: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Hạn xử lý</span>
              <input
                type="date"
                value={issueForm.dueDate}
                onChange={(e) => setIssueForm({ ...issueForm, dueDate: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setIssueModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              {editingIssue ? 'Lưu vấn đề' : 'Ghi nhận'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
