import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  FixtureAsset,
  FixtureDocumentMeta,
  FixtureStatus,
  NpiProject,
} from '../types/npi';
import { generateId } from '../utils/processMath';
import { getProjectPcbOptions } from '../utils/bomHelpers';
import {
  deleteStoredFile,
  formatFileSize,
  getFileKindLabel,
  getStoredFile,
  isPreviewableMime,
  saveStoredFile,
} from '../utils/fileStorage';
import { Modal } from '../components/Modal';

interface FixturesViewProps {
  project: NpiProject;
  onUpdateProject: (updated: NpiProject) => void;
}

const FIXTURE_STATUSES: FixtureStatus[] = [
  'Đạt chuẩn',
  'Chờ hiệu chuẩn',
  'Đang chế tạo',
  'Bảo trì',
];

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export function FixturesView({ project, onUpdateProject }: FixturesViewProps) {
  const stageOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of project.stations) {
      if (s.name.trim()) set.add(s.name.trim());
    }
    for (const opt of getProjectPcbOptions(project)) {
      for (const st of opt.stages) {
        if (st.name.trim()) set.add(st.name.trim());
      }
    }
    for (const fx of project.fixtures) {
      if (fx.stage?.trim()) set.add(fx.stage.trim());
    }
    return Array.from(set);
  }, [project]);

  const getFixtureStageName = (fx: FixtureAsset): string => {
    if (fx.stage?.trim()) return fx.stage.trim();
    const st = project.stations.find((s) => s.id === fx.stationId);
    return st?.name ?? '';
  };

  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [fxSearch, setFxSearch] = useState('');

  const fixtureCountByStage = useMemo(() => {
    const map = new Map<string, number>();
    for (const fx of project.fixtures) {
      const name = fx.stage?.trim() || project.stations.find((s) => s.id === fx.stationId)?.name || '';
      const key = name || '__UNASSIGNED__';
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [project.fixtures, project.stations]);

  const filteredFixtures = useMemo(() => {
    const q = fxSearch.trim().toLowerCase();
    return project.fixtures.filter((fx) => {
      const stageName = fx.stage?.trim() || project.stations.find((s) => s.id === fx.stationId)?.name || '';
      if (stageFilter === '__UNASSIGNED__' && stageName) return false;
      if (stageFilter !== 'ALL' && stageFilter !== '__UNASSIGNED__' && stageName !== stageFilter) {
        return false;
      }
      if (!q) return true;
      const hay = `${fx.code} ${fx.name} ${stageName} ${fx.maker} ${fx.status}`.toLowerCase();
      return hay.includes(q);
    });
  }, [fxSearch, project.fixtures, project.stations, stageFilter]);

  const [fxModal, setFxModal] = useState(false);
  const [editingFx, setEditingFx] = useState<FixtureAsset | null>(null);
  const [fxForm, setFxForm] = useState<FixtureAsset>(() => ({
    id: generateId('fx'),
    code: '',
    name: '',
    stationId: project.stations[0]?.id ?? '',
    stage: project.stations[0]?.name ?? stageOptions[0] ?? '',
    maker: '',
    qtyRequired: 1,
    qtyAvailable: 1,
    nextCalibration: project.phaseTargetDate,
    status: 'Đạt chuẩn',
  }));

  // Document storage state
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadTargetFixtureId, setUploadTargetFixtureId] = useState<string>('');
  const [uploadNote, setUploadNote] = useState('');
  const [docSearch, setDocSearch] = useState('');
  const [docFixtureFilter, setDocFixtureFilter] = useState<string>('ALL');
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docStatus, setDocStatus] = useState<string | null>(null);

  const [previewDoc, setPreviewDoc] = useState<{
    meta: FixtureDocumentMeta;
    url: string;
    kind: 'image' | 'pdf';
  } | null>(null);

  const fixtureDocs = useMemo(
    () => project.fixtureDocuments ?? [],
    [project.fixtureDocuments]
  );

  useEffect(() => {
    if (!docStatus) return;
    const t = window.setTimeout(() => setDocStatus(null), 3200);
    return () => window.clearTimeout(t);
  }, [docStatus]);

  useEffect(() => {
    return () => {
      if (previewDoc?.url) {
        URL.revokeObjectURL(previewDoc.url);
      }
    };
  }, [previewDoc]);

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return fixtureDocs.filter((doc) => {
      if (docFixtureFilter === 'SHARED' && doc.fixtureId) return false;
      if (
        docFixtureFilter !== 'ALL' &&
        docFixtureFilter !== 'SHARED' &&
        doc.fixtureId !== docFixtureFilter
      ) {
        return false;
      }
      if (!q) return true;
      const fx = project.fixtures.find((f) => f.id === doc.fixtureId);
      const hay = `${doc.name} ${doc.note ?? ''} ${fx?.code ?? ''} ${fx?.name ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [docFixtureFilter, docSearch, fixtureDocs, project.fixtures]);

  const docCountByFixture = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of fixtureDocs) {
      if (!d.fixtureId) continue;
      map.set(d.fixtureId, (map.get(d.fixtureId) ?? 0) + 1);
    }
    return map;
  }, [fixtureDocs]);

  const openAddFx = () => {
    setEditingFx(null);
    setFxForm({
      id: generateId('fx'),
      code: '',
      name: '',
      stationId: project.stations[0]?.id ?? '',
      stage: stageOptions[0] ?? project.stations[0]?.name ?? '',
      maker: '',
      qtyRequired: 1,
      qtyAvailable: 1,
      nextCalibration: project.phaseTargetDate,
      status: 'Đạt chuẩn',
    });
    setFxModal(true);
  };

  const openEditFx = (fx: FixtureAsset) => {
    setEditingFx(fx);
    setFxForm({
      ...fx,
      stage: getFixtureStageName(fx) || stageOptions[0] || '',
    });
    setFxModal(true);
  };

  const saveFx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fxForm.code.trim() || !fxForm.name.trim()) return;
    const stageName = fxForm.stage?.trim() || undefined;
    const matchedStation = stageName
      ? project.stations.find(
          (s) => s.name.toLowerCase() === stageName.toLowerCase()
        )
      : undefined;
    const payload: FixtureAsset = {
      ...fxForm,
      code: fxForm.code.trim().toUpperCase(),
      name: fxForm.name.trim(),
      stage: stageName,
      stationId: matchedStation?.id ?? fxForm.stationId,
      qtyRequired: Math.max(0, Math.round(Number(fxForm.qtyRequired) || 0)),
      qtyAvailable: Math.max(0, Math.round(Number(fxForm.qtyAvailable) || 0)),
    };
    const nextFx = editingFx
      ? project.fixtures.map((f) => (f.id === editingFx.id ? payload : f))
      : [payload, ...project.fixtures];
    onUpdateProject({
      ...project,
      fixtures: nextFx,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setFxModal(false);
  };

  const deleteFx = (id: string) => {
    const nextDocs = fixtureDocs.map((d) =>
      d.fixtureId === id ? { ...d, fixtureId: undefined } : d
    );
    onUpdateProject({
      ...project,
      fixtures: project.fixtures.filter((f) => f.id !== id),
      fixtureDocuments: nextDocs,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    setDocError(null);
    setUploading(true);
    const added: FixtureDocumentMeta[] = [];
    const errors: string[] = [];
    const today = new Date().toISOString().slice(0, 10);

    try {
      for (const file of list) {
        if (file.size > MAX_FILE_SIZE_BYTES) {
          errors.push(`"${file.name}" vượt giới hạn 25 MB (${formatFileSize(file.size)}).`);
          continue;
        }
        const id = generateId('fxdoc');
        await saveStoredFile(id, file);
        added.push({
          id,
          name: file.name,
          size: file.size,
          mimeType: file.type || 'application/octet-stream',
          uploadedAt: today,
          fixtureId: uploadTargetFixtureId || undefined,
          note: uploadNote.trim() || undefined,
        });
      }

      if (added.length > 0) {
        onUpdateProject({
          ...project,
          fixtureDocuments: [...added, ...fixtureDocs],
          updatedAt: today,
        });
        setUploadNote('');
        setDocStatus(`Đã lưu ${added.length} tài liệu vào kho dụng cụ.`);
      }
      if (errors.length > 0) {
        setDocError(errors.join(' '));
      }
    } catch (err) {
      setDocError(
        err instanceof Error ? err.message : 'Không thể lưu tài liệu vào trình duyệt.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadDoc = async (doc: FixtureDocumentMeta) => {
    setDocError(null);
    try {
      const blob = await getStoredFile(doc.id);
      if (!blob) {
        setDocError(`Không tìm thấy dữ liệu tệp "${doc.name}" trong bộ nhớ trình duyệt.`);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Không thể tải tệp xuống.');
    }
  };

  const handlePreviewDoc = async (doc: FixtureDocumentMeta) => {
    const kind = isPreviewableMime(doc.mimeType, doc.name);
    if (!kind) return;
    setDocError(null);
    try {
      const blob = await getStoredFile(doc.id);
      if (!blob) {
        setDocError(`Không tìm thấy dữ liệu tệp "${doc.name}" trong bộ nhớ trình duyệt.`);
        return;
      }
      if (previewDoc?.url) {
        URL.revokeObjectURL(previewDoc.url);
      }
      const typedBlob =
        kind === 'pdf' && blob.type !== 'application/pdf'
          ? new Blob([blob], { type: 'application/pdf' })
          : blob;
      const url = URL.createObjectURL(typedBlob);
      setPreviewDoc({ meta: doc, url, kind });
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Không thể mở xem trước tệp.');
    }
  };

  const handleDeleteDoc = async (doc: FixtureDocumentMeta) => {
    setDocError(null);
    try {
      await deleteStoredFile(doc.id);
    } catch {
      // Remove metadata even if IndexedDB blob is already missing
    }
    if (previewDoc?.meta.id === doc.id) {
      URL.revokeObjectURL(previewDoc.url);
      setPreviewDoc(null);
    }
    onUpdateProject({
      ...project,
      fixtureDocuments: fixtureDocs.filter((d) => d.id !== doc.id),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setDocStatus(`Đã xóa tài liệu "${doc.name}".`);
  };

  const focusFixtureDocs = (fixtureId: string) => {
    setDocFixtureFilter(fixtureId);
    setUploadTargetFixtureId(fixtureId);
    const el = document.getElementById('fixture-doc-library');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="animate-panel-in space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Dụng cụ (Fixture / Jig)
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Quản lý số lượng sẵn có, lịch hiệu chuẩn và lưu trữ tài liệu / bản vẽ đồ gá theo dự án.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5 text-slate-500" />
            Tải tài liệu lên
          </button>
          <button
            type="button"
            onClick={openAddFx}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm đồ gá
          </button>
        </div>
      </div>

      {/* Fixture List Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-200 bg-slate-50/60 px-4 py-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={fxSearch}
                onChange={(e) => setFxSearch(e.target.value)}
                placeholder="Tìm mã đồ gá, tên, NCC..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              aria-label="Lọc dụng cụ theo công đoạn"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
            >
              <option value="ALL">Tất cả công đoạn ({project.fixtures.length})</option>
              {(fixtureCountByStage.get('__UNASSIGNED__') ?? 0) > 0 && (
                <option value="__UNASSIGNED__">
                  Chưa gán công đoạn ({fixtureCountByStage.get('__UNASSIGNED__')})
                </option>
              )}
              {stageOptions.map((stName) => {
                const count = fixtureCountByStage.get(stName) ?? 0;
                return (
                  <option key={stName} value={stName}>
                    {stName}{count > 0 ? ` (${count})` : ''}
                  </option>
                );
              })}
            </select>

            {(stageFilter !== 'ALL' || fxSearch.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setStageFilter('ALL');
                  setFxSearch('');
                }}
                className="rounded px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
              >
                Xóa lọc
              </button>
            )}
          </div>

          <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
            Hiển thị {filteredFixtures.length} / {project.fixtures.length} dụng cụ
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Mã đồ gá</th>
                <th className="px-4 py-3 font-semibold min-w-[200px]">Tên Fixture / Jig</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Công đoạn</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Nhà cung cấp</th>
                <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Sẵn có / Cần</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Hiệu chuẩn tiếp</th>
                <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Tài liệu</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Trạng thái</th>
                <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredFixtures.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                    {project.fixtures.length === 0
                      ? 'Chưa có danh sách Jig / Fixture nào. Bạn vẫn có thể tải tài liệu dụng cụ lưu trữ ở khu vực bên dưới.'
                      : 'Không tìm thấy dụng cụ nào phù hợp với bộ lọc công đoạn.'}
                  </td>
                </tr>
              ) : (
                filteredFixtures.map((fx) => {
                  const stageName = getFixtureStageName(fx);
                  const qtyShort = fx.qtyAvailable < fx.qtyRequired;
                  const attachedCount = docCountByFixture.get(fx.id) ?? 0;
                  return (
                    <tr key={fx.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {fx.code}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{fx.name}</td>
                      <td className="px-4 py-3 font-medium text-slate-700 whitespace-nowrap">
                        {stageName || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{fx.maker || '—'}</td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          qtyShort ? 'text-amber-700' : 'text-slate-900'
                        }`}
                      >
                        {fx.qtyAvailable}/{fx.qtyRequired}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                        {fx.nextCalibration}
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => focusFixtureDocs(fx.id)}
                          className={`inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                            attachedCount > 0
                              ? 'text-blue-700 hover:bg-blue-50'
                              : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                          }`}
                          title="Xem hoặc tải tài liệu cho đồ gá này"
                        >
                          <Paperclip className="h-3 w-3" />
                          {attachedCount}
                        </button>
                      </td>
                      <td
                        className={`px-4 py-3 font-medium whitespace-nowrap ${
                          fx.status === 'Đạt chuẩn'
                            ? 'text-emerald-700'
                            : fx.status === 'Bảo trì'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {fx.status}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditFx(fx)}
                          aria-label="Sửa"
                          className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteFx(fx.id)}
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

      {/* Fixture Document Archive Section */}
      <section
        id="fixture-doc-library"
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Kho tài liệu dụng cụ
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Lưu trữ bản vẽ Fixture/Jig, chứng nhận hiệu chuẩn, báo cáo GR&amp;R, ảnh hướng dẫn trực tiếp trên trình duyệt (tối đa 25 MB/tệp).
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {fixtureDocs.length} tệp đã lưu
          </span>
        </div>

        {/* Upload Bar & Dropzone */}
        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-6">
            <label className="block">
              <span className="text-[11px] font-medium text-slate-600">
                Gắn với dụng cụ
              </span>
              <select
                value={uploadTargetFixtureId}
                onChange={(e) => setUploadTargetFixtureId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                <option value="">Tài liệu dụng cụ dùng chung</option>
                {project.fixtures.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} · {f.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-slate-600">
                Ghi chú (tùy chọn)
              </span>
              <input
                type="text"
                value={uploadNote}
                onChange={(e) => setUploadNote(e.target.value)}
                placeholder="VD: Chứng nhận hiệu chuẩn 2027..."
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void handleFilesSelected(e.dataTransfer.files);
              }
            }}
            onClick={() => uploadInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                uploadInputRef.current?.click();
              }
            }}
            className={`flex cursor-pointer items-center justify-center gap-3 rounded-lg border border-dashed px-4 py-3 text-center transition-colors lg:col-span-6 ${
              isDragging
                ? 'border-blue-600 bg-blue-50'
                : 'border-slate-300 bg-slate-50/70 hover:border-blue-500 hover:bg-blue-50/30'
            }`}
          >
            <Upload className="h-4 w-4 shrink-0 text-blue-700" />
            <div className="text-left text-xs">
              <div className="font-medium text-slate-800">
                {uploading
                  ? 'Đang lưu tệp...'
                  : 'Kéo thả hoặc nhấn để chọn tài liệu tải lên'}
              </div>
              <div className="text-[11px] text-slate-500">
                Hỗ trợ PDF, hình ảnh, Excel, Word, CSV, CAD/ZIP
              </div>
            </div>
          </div>
        </div>

        <input
          ref={uploadInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleFilesSelected(e.target.files);
            }
            e.target.value = '';
          }}
        />

        {docError && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
            {docError}
          </div>
        )}
        {docStatus && (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
            {docStatus}
          </div>
        )}

        {/* Filter Bar */}
        <div className="mt-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={docSearch}
              onChange={(e) => setDocSearch(e.target.value)}
              placeholder="Tìm tên tệp, mã đồ gá, ghi chú..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <select
            value={docFixtureFilter}
            onChange={(e) => setDocFixtureFilter(e.target.value)}
            aria-label="Lọc tài liệu theo dụng cụ"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
          >
            <option value="ALL">Tất cả tài liệu ({fixtureDocs.length})</option>
            <option value="SHARED">
              Tài liệu dùng chung ({fixtureDocs.filter((d) => !d.fixtureId).length})
            </option>
            {project.fixtures.map((f) => (
              <option key={f.id} value={f.id}>
                {f.code} · {f.name} ({docCountByFixture.get(f.id) ?? 0})
              </option>
            ))}
          </select>
        </div>

        {/* Uploaded Files Table */}
        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold min-w-[220px]">Tên tài liệu</th>
                <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Định dạng</th>
                <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Dụng cụ liên kết</th>
                <th className="px-4 py-2.5 font-semibold min-w-[160px]">Ghi chú</th>
                <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">Dung lượng</th>
                <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Ngày tải lên</th>
                <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                    {fixtureDocs.length === 0
                      ? 'Chưa có tài liệu dụng cụ nào được tải lên.'
                      : 'Không tìm thấy tài liệu phù hợp với bộ lọc.'}
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => {
                  const linkedFx = project.fixtures.find((f) => f.id === doc.fixtureId);
                  const canPreview = isPreviewableMime(doc.mimeType, doc.name) !== null;
                  return (
                    <tr key={doc.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                          <span className="font-medium text-slate-900 break-all">
                            {doc.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] font-medium text-slate-600 whitespace-nowrap">
                        {getFileKindLabel(doc.mimeType, doc.name)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {linkedFx ? (
                          <span className="font-mono text-slate-800">{linkedFx.code}</span>
                        ) : (
                          <span className="text-slate-400">Dùng chung</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{doc.note || '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatFileSize(doc.size)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                        {doc.uploadedAt}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {canPreview && (
                          <button
                            type="button"
                            onClick={() => void handlePreviewDoc(doc)}
                            aria-label="Xem trước"
                            title="Xem trước"
                            className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDownloadDoc(doc)}
                          aria-label="Tải xuống"
                          title="Tải xuống"
                          className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteDoc(doc)}
                          aria-label="Xóa tài liệu"
                          title="Xóa tài liệu"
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

      {/* Add / Edit Fixture Modal */}
      <Modal
        open={fxModal}
        onClose={() => setFxModal(false)}
        title={editingFx ? `Chỉnh sửa ${editingFx.code}` : 'Thêm Fixture / Jig mới'}
      >
        <form onSubmit={saveFx} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Mã đồ gá *</span>
              <input
                type="text"
                required
                value={fxForm.code}
                onChange={(e) => setFxForm({ ...fxForm, code: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Tên đồ gá / Thiết bị *</span>
              <input
                type="text"
                required
                value={fxForm.name}
                onChange={(e) => setFxForm({ ...fxForm, name: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Công đoạn</span>
              <select
                value={fxForm.stage ?? ''}
                onChange={(e) => setFxForm({ ...fxForm, stage: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {stageOptions.length === 0 && <option value="">—</option>}
                {stageOptions.map((stName) => (
                  <option key={stName} value={stName}>
                    {stName}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Nhà cung cấp</span>
              <input
                type="text"
                value={fxForm.maker}
                onChange={(e) => setFxForm({ ...fxForm, maker: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Trạng thái</span>
              <select
                value={fxForm.status}
                onChange={(e) =>
                  setFxForm({ ...fxForm, status: e.target.value as FixtureStatus })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                {FIXTURE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">SL cần</span>
              <input
                type="number"
                min={0}
                value={fxForm.qtyRequired}
                onChange={(e) => setFxForm({ ...fxForm, qtyRequired: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">SL sẵn có</span>
              <input
                type="number"
                min={0}
                value={fxForm.qtyAvailable}
                onChange={(e) => setFxForm({ ...fxForm, qtyAvailable: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Hiệu chuẩn tiếp</span>
              <input
                type="date"
                value={fxForm.nextCalibration}
                onChange={(e) => setFxForm({ ...fxForm, nextCalibration: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setFxModal(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              {editingFx ? 'Lưu đồ gá' : 'Thêm đồ gá'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Preview Document Modal (Image / PDF) */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => {
          if (previewDoc?.url) URL.revokeObjectURL(previewDoc.url);
          setPreviewDoc(null);
        }}
        title={previewDoc?.meta.name ?? 'Xem trước tài liệu'}
        subtitle={
          previewDoc
            ? `${formatFileSize(previewDoc.meta.size)} · Tải lên ${previewDoc.meta.uploadedAt}`
            : undefined
        }
        maxWidthClass="max-w-4xl"
      >
        {previewDoc && (
          <div className="space-y-4">
            {previewDoc.kind === 'image' ? (
              <div className="flex max-h-[70vh] items-center justify-center overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2">
                <img
                  src={previewDoc.url}
                  alt={previewDoc.meta.name}
                  className="max-h-[66vh] w-auto object-contain"
                />
              </div>
            ) : (
              <iframe
                src={previewDoc.url}
                title={previewDoc.meta.name}
                className="h-[70vh] w-full rounded-lg border border-slate-200 bg-slate-50"
              />
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadDoc(previewDoc.meta)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                <Download className="h-3.5 w-3.5" />
                Tải xuống
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
