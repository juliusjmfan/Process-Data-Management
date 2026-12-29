import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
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
  BomDocumentMeta,
  BomItem,
  MaterialCategory,
  NpiProject,
} from '../types/npi';
import {
  downloadBomTemplateCsv,
  exportBomCsv,
  formatBomQty,
  getProjectPcbOptions,
  MATERIAL_CATEGORIES,
  parseBomCsv,
} from '../utils/bomHelpers';
import { generateId } from '../utils/processMath';
import {
  deleteStoredFile,
  formatFileSize,
  getFileKindLabel,
  getStoredFile,
  isPreviewableMime,
  saveStoredFile,
} from '../utils/fileStorage';
import { Modal } from '../components/Modal';

interface BomViewProps {
  project: NpiProject;
  onUpdateProject: (updated: NpiProject) => void;
  onNotify?: (msg: string) => void;
}

type BomViewMode = 'by-pcb' | 'flat' | 'rollup';

const UNIT_SUGGESTIONS = ['pcs', 'bộ', 'g', 'ml', 'mm', 'm', 'cuộn', 'tờ', 'hộp'];
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export function BomView({ project, onUpdateProject, onNotify }: BomViewProps) {
  const pcbOptions = useMemo(() => getProjectPcbOptions(project), [project]);
  const bomItems = useMemo(() => project.bomItems ?? [], [project.bomItems]);

  const [viewMode, setViewMode] = useState<BomViewMode>('by-pcb');
  const [pcbFilter, setPcbFilter] = useState<string>('ALL');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedPcbs, setExpandedPcbs] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const opt of pcbOptions) {
      if (opt.isMain) init[opt.pcb] = true;
    }
    if (Object.keys(init).length === 0 && pcbOptions[0]) {
      init[pcbOptions[0].pcb] = true;
    }
    return init;
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BomItem | null>(null);
  const [form, setForm] = useState<BomItem>(() => ({
    id: generateId('bom'),
    pcb: pcbOptions[0]?.pcb ?? project.name,
    stage: pcbOptions[0]?.stages[0]?.name ?? 'SMT',
    partNumber: '',
    name: '',
    category: 'Linh kiện điện tử',
    qtyPerUnit: 1,
    unit: 'pcs',
    supplier: '',
    specCode: '',
    note: '',
    documents: [],
  }));
  const modalDocInputRef = useRef<HTMLInputElement | null>(null);

  // Reference document manager modal state (item-level or rollup part-level)
  const [docModalTarget, setDocModalTarget] = useState<
    | { kind: 'item'; itemId: string }
    | { kind: 'part'; partKey: string; partNumber: string; name: string }
    | null
  >(null);
  const [docNote, setDocNote] = useState('');
  const [isDraggingDoc, setIsDraggingDoc] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const docModalInputRef = useRef<HTMLInputElement | null>(null);

  const [previewDoc, setPreviewDoc] = useState<{
    meta: BomDocumentMeta;
    url: string;
    kind: 'image' | 'pdf';
  } | null>(null);

  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    items: BomItem[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewDoc?.url) {
        URL.revokeObjectURL(previewDoc.url);
      }
    };
  }, [previewDoc]);

  const allKnownStages = useMemo(() => {
    const set = new Set<string>();
    for (const opt of pcbOptions) {
      for (const s of opt.stages) set.add(s.name);
    }
    for (const item of bomItems) {
      if (item.stage) set.add(item.stage);
    }
    return Array.from(set);
  }, [bomItems, pcbOptions]);

  const allKnownPcbs = useMemo(() => {
    const set = new Set<string>();
    for (const opt of pcbOptions) set.add(opt.pcb);
    for (const item of bomItems) {
      if (item.pcb) set.add(item.pcb);
    }
    return Array.from(set);
  }, [bomItems, pcbOptions]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bomItems.filter((item) => {
      if (pcbFilter !== 'ALL' && item.pcb !== pcbFilter) return false;
      if (stageFilter !== 'ALL' && item.stage !== stageFilter) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (q) {
        const docNames = (item.documents ?? []).map((d) => d.name).join(' ');
        const hay = `${item.pcb} ${item.stage} ${item.partNumber} ${item.name} ${item.category} ${item.supplier ?? ''} ${item.specCode ?? ''} ${item.note ?? ''} ${docNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bomItems, pcbFilter, stageFilter, categoryFilter, searchQuery]);

  const kpis = useMemo(() => {
    const uniqueParts = new Set<string>();
    const coveredPcbs = new Set<string>();
    const coveredStages = new Set<string>();
    const uniqueDocIds = new Set<string>();

    for (const item of bomItems) {
      uniqueParts.add(`${item.partNumber.toUpperCase()}|${item.unit}`);
      coveredPcbs.add(item.pcb);
      coveredStages.add(`${item.pcb}|${item.stage}`);
      for (const doc of item.documents ?? []) {
        uniqueDocIds.add(doc.id);
      }
    }
    return {
      totalLines: bomItems.length,
      uniqueParts: uniqueParts.size,
      coveredPcbs: coveredPcbs.size,
      coveredStages: coveredStages.size,
      totalDocs: uniqueDocIds.size,
    };
  }, [bomItems]);

  const groupedByPcb = useMemo(() => {
    const itemsByPcbStage = new Map<string, Map<string, BomItem[]>>();
    for (const item of filteredItems) {
      let stageMap = itemsByPcbStage.get(item.pcb);
      if (!stageMap) {
        stageMap = new Map<string, BomItem[]>();
        itemsByPcbStage.set(item.pcb, stageMap);
      }
      const list = stageMap.get(item.stage) ?? [];
      list.push(item);
      stageMap.set(item.stage, list);
    }

    const result: {
      pcb: string;
      group: string;
      isMain: boolean;
      totalItems: number;
      stageGroups: { seq: number | null; stage: string; items: BomItem[] }[];
    }[] = [];

    const handledPcbs = new Set<string>();

    for (const opt of pcbOptions) {
      if (pcbFilter !== 'ALL' && opt.pcb !== pcbFilter) continue;
      handledPcbs.add(opt.pcb);
      const stageMap = itemsByPcbStage.get(opt.pcb);
      const handledStages = new Set<string>();
      const stageGroups: { seq: number | null; stage: string; items: BomItem[] }[] = [];

      for (const st of opt.stages) {
        if (stageFilter !== 'ALL' && st.name !== stageFilter) continue;
        const items = stageMap?.get(st.name) ?? [];
        handledStages.add(st.name);
        stageGroups.push({ seq: st.seq, stage: st.name, items });
      }

      if (stageMap) {
        for (const [stName, items] of stageMap.entries()) {
          if (handledStages.has(stName)) continue;
          if (stageFilter !== 'ALL' && stName !== stageFilter) continue;
          stageGroups.push({ seq: null, stage: stName, items });
        }
      }

      const totalItems = stageGroups.reduce((acc, g) => acc + g.items.length, 0);
      const q = searchQuery.trim().toLowerCase();
      if (q && totalItems === 0 && !opt.pcb.toLowerCase().includes(q)) continue;
      if (categoryFilter !== 'ALL' && totalItems === 0) continue;

      result.push({
        pcb: opt.pcb,
        group: opt.group,
        isMain: Boolean(opt.isMain),
        totalItems,
        stageGroups,
      });
    }

    for (const [pcbName, stageMap] of itemsByPcbStage.entries()) {
      if (handledPcbs.has(pcbName)) continue;
      const stageGroups = Array.from(stageMap.entries()).map(([stage, items]) => ({
        seq: null,
        stage,
        items,
      }));
      result.push({
        pcb: pcbName,
        group: 'Khác',
        isMain: false,
        totalItems: stageGroups.reduce((acc, g) => acc + g.items.length, 0),
        stageGroups,
      });
    }

    return result;
  }, [pcbOptions, filteredItems, pcbFilter, stageFilter, categoryFilter, searchQuery]);

  const rollupRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        partNumber: string;
        name: string;
        category: MaterialCategory;
        unit: string;
        totalNetPerUnit: number;
        pcbs: Set<string>;
        stages: Set<string>;
        suppliers: Set<string>;
        docsById: Map<string, BomDocumentMeta>;
      }
    >();

    for (const item of filteredItems) {
      const key = `${item.partNumber.trim().toUpperCase()}|${item.unit.trim().toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.totalNetPerUnit += item.qtyPerUnit;
        existing.pcbs.add(item.pcb);
        existing.stages.add(item.stage);
        if (item.supplier) existing.suppliers.add(item.supplier);
        for (const doc of item.documents ?? []) {
          existing.docsById.set(doc.id, doc);
        }
      } else {
        const docsById = new Map<string, BomDocumentMeta>();
        for (const doc of item.documents ?? []) {
          docsById.set(doc.id, doc);
        }
        map.set(key, {
          key,
          partNumber: item.partNumber,
          name: item.name,
          category: item.category,
          unit: item.unit,
          totalNetPerUnit: item.qtyPerUnit,
          pcbs: new Set([item.pcb]),
          stages: new Set([item.stage]),
          suppliers: new Set(item.supplier ? [item.supplier] : []),
          docsById,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.partNumber.localeCompare(b.partNumber)
    );
  }, [filteredItems]);

  const activeDocItem = useMemo(() => {
    if (docModalTarget?.kind !== 'item') return null;
    return bomItems.find((b) => b.id === docModalTarget.itemId) ?? null;
  }, [bomItems, docModalTarget]);

  const activeModalDocs: BomDocumentMeta[] = useMemo(() => {
    if (!docModalTarget) return [];
    if (docModalTarget.kind === 'item') {
      return activeDocItem?.documents ?? [];
    }
    const map = new Map<string, BomDocumentMeta>();
    for (const item of bomItems) {
      const k = `${item.partNumber.trim().toUpperCase()}|${item.unit.trim().toLowerCase()}`;
      if (k !== docModalTarget.partKey) continue;
      for (const doc of item.documents ?? []) {
        map.set(doc.id, doc);
      }
    }
    return Array.from(map.values());
  }, [activeDocItem, bomItems, docModalTarget]);

  const safeCleanupUnusedBlobs = async (candidateIds: string[], remainingItems: BomItem[]) => {
    const usedIds = new Set<string>();
    for (const item of remainingItems) {
      for (const doc of item.documents ?? []) {
        usedIds.add(doc.id);
      }
    }
    for (const id of candidateIds) {
      if (!usedIds.has(id)) {
        try {
          await deleteStoredFile(id);
        } catch {
          // Ignore missing IndexedDB blob
        }
      }
    }
  };

  const openAddModal = (presetPcb?: string, presetStage?: string) => {
    const targetPcb = presetPcb ?? pcbOptions[0]?.pcb ?? project.name;
    const matchedOpt = pcbOptions.find((o) => o.pcb === targetPcb);
    const targetStage = presetStage ?? matchedOpt?.stages[0]?.name ?? 'SMT';
    setEditingItem(null);
    setDocError(null);
    setForm({
      id: generateId('bom'),
      pcb: targetPcb,
      stage: targetStage,
      partNumber: '',
      name: '',
      category: 'Linh kiện điện tử',
      qtyPerUnit: 1,
      unit: 'pcs',
      supplier: '',
      specCode: '',
      note: '',
      documents: [],
    });
    setModalOpen(true);
  };

  const openEditModal = (item: BomItem) => {
    setEditingItem(item);
    setDocError(null);
    setForm({
      ...item,
      documents: item.documents ? [...item.documents] : [],
    });
    setModalOpen(true);
  };

  const closeItemModal = () => {
    if (!editingItem && (form.documents?.length ?? 0) > 0) {
      const unsavedIds = (form.documents ?? []).map((d) => d.id);
      void safeCleanupUnusedBlobs(unsavedIds, bomItems);
    }
    setModalOpen(false);
  };

  const handleDuplicate = (item: BomItem) => {
    const copy: BomItem = {
      ...item,
      id: generateId('bom'),
      documents: item.documents ? [...item.documents] : [],
    };
    onUpdateProject({
      ...project,
      bomItems: [copy, ...bomItems],
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    onNotify?.(`Đã nhân bản vật liệu ${item.partNumber}.`);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.partNumber.trim() || !form.name.trim() || !form.pcb.trim() || !form.stage.trim()) {
      return;
    }
    const payload: BomItem = {
      ...form,
      pcb: form.pcb.trim(),
      stage: form.stage.trim(),
      partNumber: form.partNumber.trim().toUpperCase(),
      name: form.name.trim(),
      qtyPerUnit: Math.max(0, Number(form.qtyPerUnit) || 0),
      unit: form.unit.trim() || 'pcs',
      supplier: form.supplier?.trim() || undefined,
      specCode: form.specCode?.trim() || undefined,
      note: form.note?.trim() || undefined,
      documents: form.documents ?? [],
    };

    const nextItems = editingItem
      ? bomItems.map((b) => (b.id === editingItem.id ? payload : b))
      : [payload, ...bomItems];

    if (editingItem) {
      const prevIds = (editingItem.documents ?? []).map((d) => d.id);
      const nextIds = new Set((payload.documents ?? []).map((d) => d.id));
      const removed = prevIds.filter((id) => !nextIds.has(id));
      if (removed.length > 0) {
        void safeCleanupUnusedBlobs(removed, nextItems);
      }
    }

    onUpdateProject({
      ...project,
      bomItems: nextItems,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setExpandedPcbs((prev) => ({ ...prev, [payload.pcb]: true }));
    setModalOpen(false);
    onNotify?.(
      editingItem
        ? `Đã cập nhật vật liệu ${payload.partNumber}.`
        : `Đã thêm ${payload.partNumber} vào ${payload.pcb} · ${payload.stage}.`
    );
  };

  const handleDeleteItem = (item: BomItem) => {
    const nextItems = bomItems.filter((b) => b.id !== item.id);
    const removedIds = (item.documents ?? []).map((d) => d.id);
    if (removedIds.length > 0) {
      void safeCleanupUnusedBlobs(removedIds, nextItems);
    }
    onUpdateProject({
      ...project,
      bomItems: nextItems,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    onNotify?.(`Đã xóa vật liệu ${item.partNumber}.`);
  };

  const uploadDocsToTarget = async (files: FileList | File[]) => {
    if (!docModalTarget) return;
    const list = Array.from(files);
    if (list.length === 0) return;
    setDocError(null);
    setUploadingDoc(true);
    const added: BomDocumentMeta[] = [];
    const errors: string[] = [];
    const today = new Date().toISOString().slice(0, 10);

    try {
      for (const file of list) {
        if (file.size > MAX_FILE_SIZE_BYTES) {
          errors.push(`"${file.name}" vượt giới hạn 25 MB (${formatFileSize(file.size)}).`);
          continue;
        }
        const id = generateId('bomdoc');
        await saveStoredFile(id, file);
        added.push({
          id,
          name: file.name,
          size: file.size,
          mimeType: file.type || 'application/octet-stream',
          uploadedAt: today,
          note: docNote.trim() || undefined,
        });
      }

      if (added.length > 0) {
        const nextItems = bomItems.map((item) => {
          if (docModalTarget.kind === 'item') {
            if (item.id !== docModalTarget.itemId) return item;
            return { ...item, documents: [...added, ...(item.documents ?? [])] };
          }
          const k = `${item.partNumber.trim().toUpperCase()}|${item.unit.trim().toLowerCase()}`;
          if (k !== docModalTarget.partKey) return item;
          return { ...item, documents: [...added, ...(item.documents ?? [])] };
        });

        onUpdateProject({
          ...project,
          bomItems: nextItems,
          updatedAt: today,
        });
        setDocNote('');
        onNotify?.(`Đã tải lên ${added.length} tài liệu tham khảo.`);
      }
      if (errors.length > 0) {
        setDocError(errors.join(' '));
      }
    } catch (err) {
      setDocError(
        err instanceof Error ? err.message : 'Không thể lưu tài liệu vào trình duyệt.'
      );
    } finally {
      setUploadingDoc(false);
    }
  };

  const uploadDocsToForm = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    setDocError(null);
    setUploadingDoc(true);
    const added: BomDocumentMeta[] = [];
    const errors: string[] = [];
    const today = new Date().toISOString().slice(0, 10);

    try {
      for (const file of list) {
        if (file.size > MAX_FILE_SIZE_BYTES) {
          errors.push(`"${file.name}" vượt giới hạn 25 MB (${formatFileSize(file.size)}).`);
          continue;
        }
        const id = generateId('bomdoc');
        await saveStoredFile(id, file);
        added.push({
          id,
          name: file.name,
          size: file.size,
          mimeType: file.type || 'application/octet-stream',
          uploadedAt: today,
        });
      }

      if (added.length > 0) {
        setForm((prev) => ({
          ...prev,
          documents: [...added, ...(prev.documents ?? [])],
        }));
      }
      if (errors.length > 0) {
        setDocError(errors.join(' '));
      }
    } catch (err) {
      setDocError(
        err instanceof Error ? err.message : 'Không thể lưu tài liệu vào trình duyệt.'
      );
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDeleteDocFromTarget = async (doc: BomDocumentMeta) => {
    if (!docModalTarget) return;
    setDocError(null);
    const nextItems = bomItems.map((item) => {
      if (docModalTarget.kind === 'item') {
        if (item.id !== docModalTarget.itemId) return item;
        return {
          ...item,
          documents: (item.documents ?? []).filter((d) => d.id !== doc.id),
        };
      }
      const k = `${item.partNumber.trim().toUpperCase()}|${item.unit.trim().toLowerCase()}`;
      if (k !== docModalTarget.partKey) return item;
      return {
        ...item,
        documents: (item.documents ?? []).filter((d) => d.id !== doc.id),
      };
    });

    await safeCleanupUnusedBlobs([doc.id], nextItems);
    if (previewDoc?.meta.id === doc.id) {
      URL.revokeObjectURL(previewDoc.url);
      setPreviewDoc(null);
    }
    onUpdateProject({
      ...project,
      bomItems: nextItems,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    onNotify?.(`Đã xóa tài liệu "${doc.name}".`);
  };

  const handleDownloadBomDoc = async (doc: BomDocumentMeta) => {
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

  const handlePreviewBomDoc = async (doc: BomDocumentMeta) => {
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

  const openItemDocModal = (item: BomItem) => {
    setDocError(null);
    setDocNote('');
    setDocModalTarget({ kind: 'item', itemId: item.id });
  };

  const openPartDocModal = (key: string, partNumber: string, name: string) => {
    setDocError(null);
    setDocNote('');
    setDocModalTarget({ kind: 'part', partKey: key, partNumber, name });
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const items = parseBomCsv(String(reader.result ?? ''));
        setPendingImport({ fileName: file.name, items });
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'Không thể đọc tệp CSV BOM.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const applyImport = (mode: 'append' | 'replace') => {
    if (!pendingImport) return;
    const nextItems =
      mode === 'replace'
        ? pendingImport.items
        : [...pendingImport.items, ...bomItems];
    if (mode === 'replace') {
      const removedIds = bomItems.flatMap((b) => (b.documents ?? []).map((d) => d.id));
      if (removedIds.length > 0) {
        void safeCleanupUnusedBlobs(removedIds, nextItems);
      }
    }
    onUpdateProject({
      ...project,
      bomItems: nextItems,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    const nextExp: Record<string, boolean> = { ...expandedPcbs };
    for (const item of pendingImport.items) {
      nextExp[item.pcb] = true;
    }
    setExpandedPcbs(nextExp);
    onNotify?.(
      `Đã nhập ${pendingImport.items.length} dòng vật liệu từ ${pendingImport.fileName}.`
    );
    setPendingImport(null);
  };

  const selectedFormPcbStages = useMemo(() => {
    const found = pcbOptions.find((o) => o.pcb === form.pcb);
    return found?.stages.map((s) => s.name) ?? [];
  }, [form.pcb, pcbOptions]);

  const togglePcbExpand = (pcb: string) => {
    setExpandedPcbs((prev) => ({ ...prev, [pcb]: !prev[pcb] }));
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    for (const g of groupedByPcb) next[g.pcb] = true;
    setExpandedPcbs(next);
  };

  const collapseAll = () => {
    setExpandedPcbs({});
  };

  return (
    <div className="animate-panel-in space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Bill of Material (BOM)
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Thống kê nguyên vật liệu theo từng công đoạn của từng mạch thuộc dự án{' '}
            <span className="font-mono font-medium text-slate-700">{project.code}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openAddModal()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm vật liệu
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 text-slate-500" />
            Nhập CSV BOM
          </button>
          <button
            type="button"
            onClick={() => downloadBomTemplateCsv(project)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            File mẫu CSV
          </button>
          <button
            type="button"
            disabled={bomItems.length === 0}
            onClick={() => {
              exportBomCsv(project, filteredItems);
              onNotify?.('Đã xuất tệp CSV Bill of Material.');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            Xuất CSV
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={handleCsvUpload}
      />

      {importError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {importError}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Tổng dòng BOM</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {kpis.totalLines}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {kpis.uniqueParts} mã VL · {kpis.totalDocs} tài liệu đính kèm
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Mạch đã khai báo</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {kpis.coveredPcbs}
            <span className="ml-1 text-sm font-normal text-slate-400">
              / {pcbOptions.length}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Đồng bộ từ danh mục PCB Process Flow
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Cặp Mạch · Công đoạn</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {kpis.coveredStages}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Đã có ít nhất 1 vật liệu gắn kèm
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Tài liệu tham khảo</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {kpis.totalDocs}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Tệp đính kèm theo linh kiện
          </div>
        </div>
      </div>

      {/* Controls & Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
          <div className="inline-flex w-fit rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(
              [
                { id: 'by-pcb', label: 'Theo mạch & công đoạn' },
                { id: 'flat', label: 'Bảng tổng hợp' },
                { id: 'rollup', label: 'Thống kê vật liệu' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`rounded-md px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                  viewMode === tab.id
                    ? 'bg-white text-blue-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã VL, tên, NCC, tài liệu..."
                className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none"
              />
            </div>

            <select
              value={pcbFilter}
              onChange={(e) => setPcbFilter(e.target.value)}
              aria-label="Lọc theo PCB"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
            >
              <option value="ALL">Tất cả mạch ({allKnownPcbs.length})</option>
              {allKnownPcbs.map((pcb) => (
                <option key={pcb} value={pcb}>
                  {pcb}
                </option>
              ))}
            </select>

            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              aria-label="Lọc theo công đoạn"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
            >
              <option value="ALL">Tất cả công đoạn</option>
              {allKnownStages.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Lọc theo nhóm vật liệu"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
            >
              <option value="ALL">Tất cả nhóm VL</option>
              {MATERIAL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {viewMode === 'by-pcb' && (
              <div className="flex items-center gap-1 border-l border-slate-200 pl-2 text-[11px]">
                <button
                  type="button"
                  onClick={expandAll}
                  className="rounded px-2 py-1 font-medium text-slate-600 hover:bg-slate-100"
                >
                  Mở hết
                </button>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="rounded px-2 py-1 font-medium text-slate-600 hover:bg-slate-100"
                >
                  Thu gọn
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mode 1: Grouped by PCB -> Process Stage */}
      {viewMode === 'by-pcb' && (
        <div className="space-y-3">
          {groupedByPcb.map((pcbGroup) => {
            const isOpen = Boolean(expandedPcbs[pcbGroup.pcb]);
            return (
              <section
                key={pcbGroup.pcb}
                className={`overflow-hidden rounded-xl border ${
                  pcbGroup.isMain
                    ? 'border-blue-300 bg-white'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div
                  onClick={() => togglePcbExpand(pcbGroup.pcb)}
                  className={`flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3 transition-colors ${
                    pcbGroup.isMain
                      ? 'bg-blue-50/50 hover:bg-blue-50/80'
                      : 'bg-slate-50/70 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-500" />
                    )}
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {pcbGroup.pcb}
                    </span>
                    <span className="text-[11px] text-slate-500">· {pcbGroup.group}</span>
                    {pcbGroup.isMain && (
                      <span className="text-[11px] font-semibold text-blue-700">
                        · Mạch chính
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {pcbGroup.stageGroups.length} công đoạn · {pcbGroup.totalItems} vật liệu
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openAddModal(
                          pcbGroup.pcb,
                          pcbGroup.stageGroups[0]?.stage ?? 'SMT'
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                    >
                      <Plus className="h-3 w-3" />
                      Thêm VL
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="divide-y divide-slate-100 border-t border-slate-200">
                    {pcbGroup.stageGroups.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-slate-500">
                        Mạch này chưa có công đoạn đánh dấu trong Flow Chart. Bạn vẫn có thể bấm{' '}
                        <strong className="font-semibold text-slate-700">Thêm VL</strong> để nhập vật liệu thủ công.
                      </div>
                    ) : (
                      pcbGroup.stageGroups.map((sg) => (
                        <div key={`${pcbGroup.pcb}-${sg.stage}`} className="px-4 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs">
                              {sg.seq !== null && (
                                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-slate-800 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                                  {sg.seq}
                                </span>
                              )}
                              <span className="font-semibold text-slate-900">
                                {sg.stage}
                              </span>
                              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                ({sg.items.length} VL)
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => openAddModal(pcbGroup.pcb, sg.stage)}
                              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                            >
                              <Plus className="h-3 w-3" />
                              Thêm vào {sg.stage}
                            </button>
                          </div>

                          {sg.items.length > 0 && (
                            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
                              <table className="w-full text-left text-xs">
                                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                  <tr>
                                    <th className="px-3 py-2 font-semibold whitespace-nowrap">Mã VL</th>
                                    <th className="px-3 py-2 font-semibold min-w-[200px]">Tên vật liệu</th>
                                    <th className="px-3 py-2 font-semibold whitespace-nowrap">Nhóm</th>
                                    <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">Định mức</th>
                                    <th className="px-3 py-2 text-center font-semibold whitespace-nowrap">Tài liệu</th>
                                    <th className="px-3 py-2 font-semibold whitespace-nowrap">NCC / Ghi chú</th>
                                    <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">Thao tác</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {sg.items.map((item) => {
                                    const docCount = item.documents?.length ?? 0;
                                    return (
                                      <tr key={item.id} className="hover:bg-slate-50/70">
                                        <td className="px-3 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap">
                                          {item.partNumber}
                                        </td>
                                        <td className="px-3 py-2 font-medium text-slate-800">
                                          {item.name}
                                        </td>
                                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                                          {item.category}
                                        </td>
                                        <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                                          {formatBomQty(item.qtyPerUnit)}
                                        </td>
                                        <td className="px-3 py-2 text-center whitespace-nowrap">
                                          <button
                                            type="button"
                                            onClick={() => openItemDocModal(item)}
                                            title="Upload / xem tài liệu tham khảo"
                                            className={`inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                                              docCount > 0
                                                ? 'text-blue-700 hover:bg-blue-50'
                                                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                                            }`}
                                          >
                                            <Paperclip className="h-3 w-3" />
                                            {docCount}
                                          </button>
                                        </td>
                                        <td className="px-3 py-2 text-slate-500">
                                          {[item.supplier, item.note].filter(Boolean).join(' · ') || '—'}
                                        </td>
                                        <td className="px-3 py-2 text-right whitespace-nowrap">
                                          <button
                                            type="button"
                                            onClick={() => openEditModal(item)}
                                            aria-label="Sửa"
                                            className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                                          >
                                            <Pencil className="h-3.5 w-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleDuplicate(item)}
                                            aria-label="Nhân bản"
                                            className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                          >
                                            <Copy className="h-3.5 w-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteItem(item)}
                                            aria-label="Xóa"
                                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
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
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Mode 2: Flat Full Table */}
      {viewMode === 'flat' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">PCB / Mạch</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Công đoạn</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Mã VL</th>
                  <th className="px-4 py-3 font-semibold min-w-[200px]">Tên vật liệu</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Nhóm</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Định mức</th>
                  <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Tài liệu</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Nhà cung cấp</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                      Chưa có vật liệu nào phù hợp. Bấm <strong className="font-semibold text-slate-700">Thêm vật liệu</strong> hoặc <strong className="font-semibold text-slate-700">Nhập CSV BOM</strong> để bắt đầu.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const docCount = item.documents?.length ?? 0;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono text-slate-800 whitespace-nowrap">
                          {item.pcb}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                          {item.stage}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {item.partNumber}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {item.name}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                          {item.category}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                          {formatBomQty(item.qtyPerUnit)}
                        </td>
                        <td className="px-4 py-2.5 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openItemDocModal(item)}
                            title="Upload / xem tài liệu tham khảo"
                            className={`inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                              docCount > 0
                                ? 'text-blue-700 hover:bg-blue-50'
                                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                            }`}
                          >
                            <Paperclip className="h-3 w-3" />
                            {docCount}
                          </button>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                          {item.supplier || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label="Sửa"
                            className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item)}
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

      {/* Mode 3: Part Number Rollup Summary */}
      {viewMode === 'rollup' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Mã vật liệu</th>
                  <th className="px-4 py-3 font-semibold min-w-[210px]">Tên vật liệu</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Nhóm</th>
                  <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Số mạch</th>
                  <th className="px-4 py-3 font-semibold min-w-[160px]">Công đoạn sử dụng</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Tổng định mức</th>
                  <th className="px-4 py-3 text-center font-semibold whitespace-nowrap">Tài liệu</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">NCC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rollupRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                      Chưa có dữ liệu vật liệu để tổng hợp.
                    </td>
                  </tr>
                ) : (
                  rollupRows.map((row) => {
                    const docCount = row.docsById.size;
                    return (
                      <tr key={row.key} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {row.partNumber}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{row.name}</td>
                        <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                          {row.category}
                        </td>
                        <td className="px-4 py-2.5 text-center font-mono tabular-nums text-slate-700">
                          {row.pcbs.size}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {Array.from(row.stages).join(', ')}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {formatBomQty(row.totalNetPerUnit)}
                        </td>
                        <td className="px-4 py-2.5 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openPartDocModal(row.key, row.partNumber, row.name)}
                            title="Upload / xem tài liệu tham khảo cho mã linh kiện này"
                            className={`inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                              docCount > 0
                                ? 'text-blue-700 hover:bg-blue-50'
                                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                            }`}
                          >
                            <Paperclip className="h-3 w-3" />
                            {docCount}
                          </button>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                          {row.suppliers.size > 0 ? Array.from(row.suppliers).join(', ') : '—'}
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

      {/* Add / Edit BOM Item Modal (includes inline Reference Document Upload) */}
      <Modal
        open={modalOpen}
        onClose={closeItemModal}
        title={editingItem ? `Chỉnh sửa ${editingItem.partNumber}` : 'Thêm vật liệu vào BOM'}
        subtitle="Gắn nguyên vật liệu trực tiếp với mã PCB, công đoạn và tài liệu tham khảo."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveItem} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Mạch / PCB *</span>
              <input
                type="text"
                list="bom-pcb-options"
                required
                value={form.pcb}
                onChange={(e) => {
                  const nextPcb = e.target.value;
                  const match = pcbOptions.find((o) => o.pcb === nextPcb);
                  setForm({
                    ...form,
                    pcb: nextPcb,
                    stage:
                      match && !match.stages.some((s) => s.name === form.stage)
                        ? match.stages[0]?.name ?? form.stage
                        : form.stage,
                  });
                }}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-700 focus:outline-none"
              />
              <datalist id="bom-pcb-options">
                {pcbOptions.map((o) => (
                  <option key={o.pcb} value={o.pcb} />
                ))}
              </datalist>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Công đoạn *</span>
              <input
                type="text"
                list="bom-stage-options"
                required
                value={form.stage}
                onChange={(e) => setForm({ ...form, stage: e.target.value })}
                placeholder="VD: SMT, DIP, ASSEMBLY, PKG"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-blue-700 focus:outline-none"
              />
              <datalist id="bom-stage-options">
                {(selectedFormPcbStages.length > 0
                  ? selectedFormPcbStages
                  : allKnownStages
                ).map((st) => (
                  <option key={st} value={st} />
                ))}
              </datalist>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Mã vật liệu (P/N) *</span>
              <input
                type="text"
                required
                value={form.partNumber}
                onChange={(e) => setForm({ ...form, partNumber: e.target.value })}
                placeholder="VD: RES-0402-10K"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Tên / Quy cách vật liệu *</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="VD: Điện trở 10kΩ 1% 0402"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <label className="block col-span-2">
              <span className="text-xs font-medium text-slate-700">Nhóm vật liệu</span>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as MaterialCategory })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-blue-700 focus:outline-none"
              >
                {MATERIAL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Định mức *</span>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={form.qtyPerUnit}
                onChange={(e) =>
                  setForm({ ...form, qtyPerUnit: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-mono text-xs tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Đơn vị</span>
              <input
                type="text"
                list="bom-unit-options"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs focus:border-blue-700 focus:outline-none"
              />
              <datalist id="bom-unit-options">
                {UNIT_SUGGESTIONS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Nhà cung cấp</span>
              <input
                type="text"
                value={form.supplier ?? ''}
                onChange={(e) => setForm({ ...form, supplier: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Mã Spec</span>
              <input
                type="text"
                value={form.specCode ?? ''}
                onChange={(e) => setForm({ ...form, specCode: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Ghi chú kỹ thuật</span>
            <textarea
              rows={2}
              value={form.note ?? ''}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-blue-700 focus:outline-none"
            />
          </label>

          {/* Attached Reference Documents directly inside Add/Edit Modal */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-800">
                  Tài liệu tham khảo đính kèm ({form.documents?.length ?? 0})
                </div>
                <div className="text-[11px] text-slate-500">
                  Datasheet, bản vẽ kích thước, chứng nhận RoHS/COA, ảnh mẫu (tối đa 25 MB/tệp)
                </div>
              </div>
              <button
                type="button"
                disabled={uploadingDoc}
                onClick={() => modalDocInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploadingDoc ? 'Đang tải...' : 'Tải tài liệu lên'}
              </button>
              <input
                ref={modalDocInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void uploadDocsToForm(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
            </div>

            {docError && modalOpen && (
              <div className="mt-2 rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-800">
                {docError}
              </div>
            )}

            {(form.documents?.length ?? 0) > 0 && (
              <ul className="mt-2.5 divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
                {(form.documents ?? []).map((doc) => {
                  const canPreview = isPreviewableMime(doc.mimeType, doc.name) !== null;
                  return (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate font-medium text-slate-800">{doc.name}</span>
                        <span className="font-mono text-[10px] text-slate-400 whitespace-nowrap">
                          ({formatFileSize(doc.size)})
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {canPreview && (
                          <button
                            type="button"
                            onClick={() => void handlePreviewBomDoc(doc)}
                            aria-label="Xem trước"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDownloadBomDoc(doc)}
                          aria-label="Tải xuống"
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setForm((prev) => ({
                              ...prev,
                              documents: (prev.documents ?? []).filter((d) => d.id !== doc.id),
                            }));
                          }}
                          aria-label="Gỡ tệp"
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={closeItemModal}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              {editingItem ? 'Lưu thay đổi' : 'Thêm vật liệu'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reference Document Manager Modal per Component / Part Number */}
      <Modal
        open={Boolean(docModalTarget)}
        onClose={() => {
          setDocModalTarget(null);
          setDocError(null);
        }}
        title={
          docModalTarget?.kind === 'item' && activeDocItem
            ? `Tài liệu tham khảo · ${activeDocItem.partNumber}`
            : docModalTarget?.kind === 'part'
            ? `Tài liệu tham khảo · ${docModalTarget.partNumber}`
            : 'Tài liệu tham khảo linh kiện'
        }
        subtitle={
          docModalTarget?.kind === 'item' && activeDocItem
            ? `${activeDocItem.name} (${activeDocItem.pcb} · ${activeDocItem.stage})`
            : docModalTarget?.kind === 'part'
            ? `${docModalTarget.name} (áp dụng cho toàn bộ dòng mã này)`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {docModalTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <label className="block sm:col-span-5">
                <span className="text-[11px] font-medium text-slate-600">
                  Ghi chú tài liệu (tùy chọn)
                </span>
                <input
                  type="text"
                  value={docNote}
                  onChange={(e) => setDocNote(e.target.value)}
                  placeholder="VD: Datasheet Rev B, RoHS, Ảnh mẫu..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </label>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingDoc(true);
                }}
                onDragLeave={() => setIsDraggingDoc(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingDoc(false);
                  if (e.dataTransfer.files?.length) {
                    void uploadDocsToTarget(e.dataTransfer.files);
                  }
                }}
                onClick={() => docModalInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    docModalInputRef.current?.click();
                  }
                }}
                className={`flex cursor-pointer items-center justify-center gap-3 rounded-lg border border-dashed px-4 py-2.5 text-center transition-colors sm:col-span-7 ${
                  isDraggingDoc
                    ? 'border-blue-600 bg-blue-50'
                    : 'border-slate-300 bg-slate-50/70 hover:border-blue-500 hover:bg-blue-50/30'
                }`}
              >
                <Upload className="h-4 w-4 shrink-0 text-blue-700" />
                <div className="text-left text-xs">
                  <div className="font-medium text-slate-800">
                    {uploadingDoc
                      ? 'Đang lưu tệp...'
                      : 'Kéo thả hoặc nhấn để tải tài liệu tham khảo'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    PDF, hình ảnh, Excel, Word, STEP/CAD (tối đa 25 MB/tệp)
                  </div>
                </div>
              </div>
              <input
                ref={docModalInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void uploadDocsToTarget(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
            </div>

            {docError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {docError}
              </div>
            )}

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold min-w-[200px]">Tên tài liệu</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Định dạng</th>
                    <th className="px-3 py-2.5 font-semibold min-w-[140px]">Ghi chú</th>
                    <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Dung lượng</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Ngày tải</th>
                    <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeModalDocs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                        Chưa có tài liệu tham khảo nào cho linh kiện này.
                      </td>
                    </tr>
                  ) : (
                    activeModalDocs.map((doc) => {
                      const canPreview = isPreviewableMime(doc.mimeType, doc.name) !== null;
                      return (
                        <tr key={doc.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                              <span className="font-medium text-slate-900 break-all">
                                {doc.name}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {getFileKindLabel(doc.mimeType, doc.name)}
                          </td>
                          <td className="px-3 py-2 text-slate-600">{doc.note || '—'}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {formatFileSize(doc.size)}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-600 whitespace-nowrap">
                            {doc.uploadedAt}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {canPreview && (
                              <button
                                type="button"
                                onClick={() => void handlePreviewBomDoc(doc)}
                                aria-label="Xem trước"
                                title="Xem trước"
                                className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDownloadBomDoc(doc)}
                              aria-label="Tải xuống"
                              title="Tải xuống"
                              className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteDocFromTarget(doc)}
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
          </div>
        )}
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
                onClick={() => void handleDownloadBomDoc(previewDoc.meta)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                <Download className="h-3.5 w-3.5" />
                Tải xuống
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* CSV Import Confirmation Modal */}
      <Modal
        open={Boolean(pendingImport)}
        onClose={() => setPendingImport(null)}
        title="Xác nhận nhập CSV Bill of Material"
        subtitle={
          pendingImport
            ? `Tệp: ${pendingImport.fileName} · ${pendingImport.items.length} dòng vật liệu hợp lệ`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {pendingImport && (
          <div className="space-y-4">
            <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">PCB</th>
                    <th className="px-3 py-2 font-semibold">Công đoạn</th>
                    <th className="px-3 py-2 font-semibold">Mã VL</th>
                    <th className="px-3 py-2 font-semibold">Tên vật liệu</th>
                    <th className="px-3 py-2 text-right font-semibold">Định mức</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingImport.items.slice(0, 100).map((it) => (
                    <tr key={it.id}>
                      <td className="px-3 py-1.5 font-mono text-slate-700 whitespace-nowrap">
                        {it.pcb}
                      </td>
                      <td className="px-3 py-1.5 text-slate-700 whitespace-nowrap">
                        {it.stage}
                      </td>
                      <td className="px-3 py-1.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {it.partNumber}
                      </td>
                      <td className="px-3 py-1.5 text-slate-800">{it.name}</td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatBomQty(it.qtyPerUnit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pendingImport.items.length > 100 && (
              <p className="text-[11px] text-slate-500">
                Đang xem trước 100 / {pendingImport.items.length} dòng.
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => applyImport('append')}
                className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-medium text-blue-800 hover:bg-blue-100"
              >
                Cộng thêm vào BOM hiện tại
              </button>
              <button
                type="button"
                onClick={() => applyImport('replace')}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                Thay thế toàn bộ BOM
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
