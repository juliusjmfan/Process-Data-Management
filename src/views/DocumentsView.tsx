import React, { useMemo, useState } from 'react';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  DocStatus,
  NpiPhase,
  NpiProject,
  ProcessDocument,
} from '../types/npi';
import { getProjectPcbOptions } from '../utils/bomHelpers';
import { generateId, isSafeHttpUrl, PHASE_ORDER } from '../utils/processMath';
import { Modal } from '../components/Modal';

interface DocumentsViewProps {
  project: NpiProject;
  onUpdateProject: (updated: NpiProject) => void;
}

const DOC_TYPES: ProcessDocument['docType'][] = [
  'PFD',
  'PFMEA',
  'Control Plan',
  'SOP / WI',
  'MSA Report',
  'FAI Report',
  'Packing Spec',
];
const DOC_STATUSES: DocStatus[] = ['Nháp', 'Đang review', 'Hiệu lực', 'Lỗi thời'];

export function DocumentsView({ project, onUpdateProject }: DocumentsViewProps) {
  const [stageFilter, setStageFilter] = useState<string>('ALL');

  // Doc modal
  const [docModal, setDocModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState<ProcessDocument | null>(null);
  const [docForm, setDocForm] = useState<ProcessDocument>(() => ({
    id: generateId('doc'),
    code: '',
    title: '',
    docType: 'SOP / WI',
    phase: project.phase,
    revision: 'Rev A',
    owner: project.processOwner,
    status: 'Nháp',
    updatedAt: new Date().toISOString().slice(0, 10),
    stage: '',
    externalUrl: '',
  }));

  const stageOptions = useMemo(() => {
    const set = new Set<string>();
    for (const opt of getProjectPcbOptions(project)) {
      for (const st of opt.stages) {
        if (st.name.trim()) set.add(st.name.trim());
      }
    }
    for (const st of project.stations) {
      if (st.name.trim()) set.add(st.name.trim());
    }
    for (const d of project.documents) {
      if (d.stage?.trim()) set.add(d.stage.trim());
    }
    return Array.from(set);
  }, [project]);

  const getDocStageLabel = (doc: ProcessDocument): string => {
    if (doc.stage?.trim()) return doc.stage.trim();
    if (doc.linkedStationId) {
      const station = project.stations.find((s) => s.id === doc.linkedStationId);
      if (station) return station.name;
    }
    return '';
  };

  const filteredDocuments = useMemo(() => {
    if (stageFilter === 'ALL') return project.documents;
    if (stageFilter === 'UNASSIGNED') {
      return project.documents.filter((d) => !getDocStageLabel(d));
    }
    return project.documents.filter((d) => getDocStageLabel(d) === stageFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.documents, project.stations, stageFilter]);

  const openAddDoc = () => {
    setEditingDoc(null);
    setDocForm({
      id: generateId('doc'),
      code: '',
      title: '',
      docType: 'SOP / WI',
      phase: project.phase,
      revision: 'Rev A',
      owner: project.processOwner,
      status: 'Nháp',
      updatedAt: new Date().toISOString().slice(0, 10),
      stage: '',
      externalUrl: '',
    });
    setDocModal(true);
  };

  const openEditDoc = (doc: ProcessDocument) => {
    setEditingDoc(doc);
    setDocForm({
      ...doc,
      stage: getDocStageLabel(doc),
    });
    setDocModal(true);
  };

  const saveDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docForm.code.trim() || !docForm.title.trim()) return;
    const cleanedUrl =
      docForm.externalUrl && isSafeHttpUrl(docForm.externalUrl)
        ? docForm.externalUrl.trim()
        : undefined;
    const trimmedStage = docForm.stage?.trim() || undefined;
    const matchedStation = trimmedStage
      ? project.stations.find(
          (s) => s.name.toLowerCase() === trimmedStage.toLowerCase()
        )
      : undefined;

    const payload: ProcessDocument = {
      ...docForm,
      code: docForm.code.trim().toUpperCase(),
      title: docForm.title.trim(),
      stage: trimmedStage,
      linkedStationId: matchedStation?.id,
      externalUrl: cleanedUrl,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    const nextDocs = editingDoc
      ? project.documents.map((d) => (d.id === editingDoc.id ? payload : d))
      : [payload, ...project.documents];
    onUpdateProject({
      ...project,
      documents: nextDocs,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setDocModal(false);
  };

  const deleteDoc = (id: string) => {
    onUpdateProject({
      ...project,
      documents: project.documents.filter((d) => d.id !== id),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  return (
    <div className="animate-panel-in space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Tài liệu quy trình
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Kiểm soát phiên bản PFD, PFMEA, Control Plan, WI/SOP và báo cáo chất lượng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            aria-label="Lọc theo công đoạn"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
          >
            <option value="ALL">Tất cả công đoạn</option>
            <option value="UNASSIGNED">Chung / Chưa gán công đoạn</option>
            {stageOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={openAddDoc}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm tài liệu
          </button>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Mã tài liệu</th>
                <th className="px-4 py-3 font-semibold min-w-[220px]">Tên tài liệu</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Công đoạn</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Loại</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Giai đoạn</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Phiên bản</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Phụ trách</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Cập nhật</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Trạng thái</th>
                <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-sm text-slate-500">
                    Chưa có tài liệu nào phù hợp.
                  </td>
                </tr>
              ) : (
                filteredDocuments.map((doc) => {
                  const stageLabel = getDocStageLabel(doc);
                  return (
                    <tr key={doc.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {doc.code}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-medium text-slate-900">
                          <span>{doc.title}</span>
                          {doc.externalUrl && isSafeHttpUrl(doc.externalUrl) && (
                            <a
                              href={doc.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-700 hover:text-blue-800"
                              aria-label="Mở liên kết tài liệu"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700 whitespace-nowrap">
                        {stageLabel || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{doc.docType}</td>
                      <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">{doc.phase}</td>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {doc.revision}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{doc.owner}</td>
                      <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                        {doc.updatedAt}
                      </td>
                      <td
                        className={`px-4 py-3 font-medium whitespace-nowrap ${
                          doc.status === 'Hiệu lực'
                            ? 'text-emerald-700'
                            : doc.status === 'Đang review'
                            ? 'text-amber-700'
                            : doc.status === 'Lỗi thời'
                            ? 'text-red-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {doc.status}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditDoc(doc)}
                          aria-label="Sửa"
                          className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteDoc(doc.id)}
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

      {/* Document Modal */}
      <Modal
        open={docModal}
        onClose={() => setDocModal(false)}
        title={editingDoc ? `Chỉnh sửa ${editingDoc.code}` : 'Thêm tài liệu quy trình'}
      >
        <form onSubmit={saveDoc} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Mã tài liệu *</span>
              <input
                type="text"
                required
                value={docForm.code}
                onChange={(e) => setDocForm({ ...docForm, code: e.target.value })}
                placeholder="WI-HUB-040"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Tên tài liệu *</span>
              <input
                type="text"
                required
                value={docForm.title}
                onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <label className="block col-span-2 sm:col-span-1">
              <span className="text-xs font-medium text-slate-700">Công đoạn</span>
              <input
                type="text"
                list="doc-stage-options"
                value={docForm.stage ?? ''}
                onChange={(e) => setDocForm({ ...docForm, stage: e.target.value })}
                placeholder="VD: SMT, ASSEMBLY, PKG..."
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
              <datalist id="doc-stage-options">
                {stageOptions.map((st) => (
                  <option key={st} value={st} />
                ))}
              </datalist>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Loại tài liệu</span>
              <select
                value={docForm.docType}
                onChange={(e) =>
                  setDocForm({
                    ...docForm,
                    docType: e.target.value as ProcessDocument['docType'],
                  })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {DOC_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Giai đoạn</span>
              <select
                value={docForm.phase}
                onChange={(e) => setDocForm({ ...docForm, phase: e.target.value as NpiPhase })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {PHASE_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Phiên bản</span>
              <input
                type="text"
                value={docForm.revision}
                onChange={(e) => setDocForm({ ...docForm, revision: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Trạng thái</span>
              <select
                value={docForm.status}
                onChange={(e) => setDocForm({ ...docForm, status: e.target.value as DocStatus })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {DOC_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Người phụ trách</span>
              <input
                type="text"
                value={docForm.owner}
                onChange={(e) => setDocForm({ ...docForm, owner: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Liên kết URL (tùy chọn https://)</span>
            <input
              type="url"
              value={docForm.externalUrl || ''}
              onChange={(e) => setDocForm({ ...docForm, externalUrl: e.target.value })}
              placeholder="https://..."
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setDocModal(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              {editingDoc ? 'Lưu tài liệu' : 'Thêm tài liệu'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
