import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarRange,
  ChevronRight,
  Download,
  FileText,
  GitBranch,
  Layers,
  LayoutDashboard,
  Menu,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  Upload,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { NavigationTab, NpiPhase, NpiProject } from './types/npi';
import { createDefaultGateCriteria } from './data/seedProjects';
import {
  loadProjectsFromStorage,
  resetStorageToSeed,
  saveProjectsToStorage,
} from './utils/storage';
import { downloadJson, generateId, PHASE_ORDER } from './utils/processMath';
import { OverviewView } from './views/OverviewView';
import { PfdView } from './views/PfdView';
import { PfmeaView } from './views/PfmeaView';
import { ControlPlanView } from './views/ControlPlanView';
import { ChangesView } from './views/ChangesView';
import { DocumentsView } from './views/DocumentsView';
import { FixturesView } from './views/FixturesView';
import { ProductionPlanView } from './views/ProductionPlanView';
import { BomView } from './views/BomView';
import { StationDrawer } from './components/StationDrawer';
import { Modal } from './components/Modal';

const NAV_ITEMS: { id: NavigationTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Tổng quan & Gate', icon: LayoutDashboard },
  { id: 'pfd', label: 'Lưu đồ PFD & Chuyền', icon: Workflow },
  { id: 'production-plan', label: 'Kế hoạch chạy hàng', icon: CalendarRange },
  { id: 'bom', label: 'Bill of Material', icon: Layers },
  { id: 'pfmea', label: 'PFMEA (Rủi ro)', icon: AlertTriangle },
  { id: 'control-plan', label: 'Control Plan & SPC', icon: BarChart3 },
  { id: 'changes', label: 'ECN & Vấn đề Build', icon: GitBranch },
  { id: 'documents', label: 'Tài liệu quy trình', icon: FileText },
  { id: 'fixtures', label: 'Dụng cụ & Fixture', icon: Wrench },
];

export default function App() {
  const [projects, setProjects] = useState<NpiProject[]>(() => loadProjectsFromStorage());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    const loaded = loadProjectsFromStorage();
    return loaded[0]?.id ?? '';
  });
  const [activeTab, setActiveTab] = useState<NavigationTab>('pfd');
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [timeStudyStationId, setTimeStudyStationId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [newPrjForm, setNewPrjForm] = useState({
    code: `NPI-${new Date().getFullYear()}-025`,
    name: '',
    productFamily: 'Thiết bị điện tử',
    customerOrLine: 'Line A1',
    phase: 'EVT' as NpiPhase,
    phaseTargetDate: '2027-03-31',
    processOwner: '',
    taktTimeSec: 40,
    shiftHours: 7.5,
    dailyDemand: 675,
    pilotBuildQty: 200,
    targetFpy: 98.0,
    summary: '',
  });

  useEffect(() => {
    saveProjectsToStorage(projects);
  }, [projects]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null;

  const selectedStation =
    activeProject && selectedStationId
      ? activeProject.stations.find((s) => s.id === selectedStationId) ?? null
      : null;

  const handleUpdateProject = (updated: NpiProject) => {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrjForm.name.trim() || !newPrjForm.code.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    const created: NpiProject = {
      id: generateId('prj'),
      code: newPrjForm.code.trim().toUpperCase(),
      name: newPrjForm.name.trim(),
      productFamily: newPrjForm.productFamily.trim() || 'Chung',
      customerOrLine: newPrjForm.customerOrLine.trim() || 'Line mới',
      phase: newPrjForm.phase,
      phaseTargetDate: newPrjForm.phaseTargetDate,
      processOwner: newPrjForm.processOwner.trim() || 'Chưa phân công',
      taktTimeSec: Math.max(1, Number(newPrjForm.taktTimeSec) || 40),
      shiftHours: Math.max(0.5, Number(newPrjForm.shiftHours) || 7.5),
      dailyDemand: Math.max(1, Number(newPrjForm.dailyDemand) || 500),
      pilotBuildQty: Math.max(1, Number(newPrjForm.pilotBuildQty) || 100),
      targetFpy: Math.min(100, Math.max(0, Number(newPrjForm.targetFpy) || 98)),
      summary: newPrjForm.summary.trim() || 'Dự án NPI mới tạo.',
      createdAt: today,
      updatedAt: today,
      gateCriteria: createDefaultGateCriteria(newPrjForm.phase),
      stations: [
        {
          id: generateId('st'),
          seq: 1,
          code: 'OP-10',
          name: 'Lắp ráp cơ bản',
          type: 'Lắp ráp',
          equipment: 'Bàn thao tác ESD',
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
        },
      ],
      pfmea: [],
      controlPlan: [],
      ecns: [],
      issues: [],
      documents: [],
      fixtures: [],
    };
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setActiveTab('overview');
    setNewProjectOpen(false);
    setToast(`Đã tạo dự án ${created.code}`);
  };

  const handleDeleteActiveProject = () => {
    if (!activeProject || projects.length <= 1) {
      setDeleteConfirmOpen(false);
      return;
    }
    const next = projects.filter((p) => p.id !== activeProject.id);
    setProjects(next);
    setActiveProjectId(next[0].id);
    setDeleteConfirmOpen(false);
    setToast(`Đã xóa dự án ${activeProject.code}`);
  };

  const handleExportBackup = () => {
    downloadJson(
      `ProcFlow_NPI_Backup_${new Date().toISOString().slice(0, 10)}.json`,
      projects
    );
    setToast('Đã xuất file sao lưu JSON.');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (
          Array.isArray(parsed) &&
          parsed.length > 0 &&
          parsed.every((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
        ) {
          setProjects(parsed as NpiProject[]);
          setActiveProjectId(parsed[0].id);
          setActiveTab('overview');
          setToast(`Đã nhập thành công ${parsed.length} dự án.`);
        } else {
          setToast('Tệp JSON không đúng định dạng ProcFlow NPI.');
        }
      } catch {
        setToast('Không thể đọc tệp JSON. Vui lòng kiểm tra lại.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetSeed = () => {
    const reset = resetStorageToSeed();
    setProjects(reset);
    setActiveProjectId(reset[0].id);
    setActiveTab('overview');
    setToast('Đã khôi phục dữ liệu mẫu mặc định.');
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? '';

  return (
    <div className="flex min-h-screen bg-[#F6F7F9] text-[#111827]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-14 items-center border-b border-slate-200 px-5">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            ProcFlow NPI
          </span>
        </div>

        {/* Project Switcher */}
        <div className="border-b border-slate-100 p-4">
          <label className="block text-[11px] font-medium text-slate-500">
            Dự án đang chọn
          </label>
          <select
            value={activeProject?.id ?? ''}
            onChange={(e) => {
              setActiveProjectId(e.target.value);
              setSelectedStationId(null);
              setTimeStudyStationId(null);
            }}
            className="mt-1.5 w-full truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name}
              </option>
            ))}
          </select>
          {activeProject && (
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-mono font-medium text-blue-700">
                Phase: {activeProject.phase}
              </span>
              {projects.length > 1 && (
                <button
                  type="button"
                  onClick={() => setDeleteConfirmOpen(true)}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-red-700"
                >
                  <Trash2 className="h-3 w-3" />
                  Xóa
                </button>
              )}
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 p-3" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Data Backup Controls */}
        <div className="space-y-1 border-t border-slate-200 p-3 text-xs">
          <div className="px-2 pb-1 text-[11px] text-slate-400">
            Dữ liệu lưu cục bộ trên trình duyệt
          </div>
          <button
            type="button"
            onClick={handleExportBackup}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <Download className="h-3.5 w-3.5 text-slate-400" />
            Sao lưu JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <Upload className="h-3.5 w-3.5 text-slate-400" />
            Nhập tệp JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <Printer className="h-3.5 w-3.5 text-slate-400" />
            In báo cáo Gate
          </button>
          <button
            type="button"
            onClick={handleResetSeed}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
            Khôi phục dữ liệu mẫu
          </button>
        </div>
      </aside>

      {/* Hidden File Input for JSON Import */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportBackup}
      />

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="flex h-full w-72 flex-col bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
              <span className="font-display text-base font-bold text-slate-900">
                ProcFlow NPI
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Đóng menu"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="border-b border-slate-100 p-4">
              <select
                value={activeProject?.id ?? ''}
                onChange={(e) => {
                  setActiveProjectId(e.target.value);
                  setSelectedStationId(null);
                  setTimeStudyStationId(null);
                  setMobileMenuOpen(false);
                }}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-900"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </select>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                      isActive ? 'bg-blue-50 text-blue-800' : 'text-slate-700'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb — 1 Primary Action */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs lg:px-8">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden truncate font-mono text-xs text-slate-500 sm:inline">
              {activeProject?.code}
            </span>
            <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-400 sm:inline" />
            <span className="truncate font-semibold text-slate-900">{activeNavLabel}</span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setNewProjectOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Dự án mới
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-8">
          {activeProject && (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  key={activeProject.id}
                  project={activeProject}
                  onUpdateProject={handleUpdateProject}
                  onNavigate={setActiveTab}
                  onSelectStation={setSelectedStationId}
                />
              )}
              {activeTab === 'pfd' && (
                <PfdView
                  key={activeProject.id}
                  project={activeProject}
                  onUpdateProject={handleUpdateProject}
                  onSelectStation={setSelectedStationId}
                  externalTimeStudyStationId={timeStudyStationId}
                  onClearExternalTimeStudyStation={() => setTimeStudyStationId(null)}
                />
              )}
              {activeTab === 'production-plan' && (
                <ProductionPlanView onNotify={setToast} />
              )}
              {activeTab === 'bom' && (
                <BomView
                  key={activeProject.id}
                  project={activeProject}
                  onUpdateProject={handleUpdateProject}
                  onNotify={setToast}
                />
              )}
              {activeTab === 'pfmea' && (
                <PfmeaView
                  key={activeProject.id}
                  project={activeProject}
                  onUpdateProject={handleUpdateProject}
                />
              )}
              {activeTab === 'control-plan' && (
                <ControlPlanView
                  key={activeProject.id}
                  project={activeProject}
                  onUpdateProject={handleUpdateProject}
                />
              )}
              {activeTab === 'changes' && (
                <ChangesView
                  key={activeProject.id}
                  project={activeProject}
                  onUpdateProject={handleUpdateProject}
                />
              )}
              {activeTab === 'documents' && (
                <DocumentsView
                  key={activeProject.id}
                  project={activeProject}
                  onUpdateProject={handleUpdateProject}
                />
              )}
              {activeTab === 'fixtures' && (
                <FixturesView
                  key={activeProject.id}
                  project={activeProject}
                  onUpdateProject={handleUpdateProject}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Unified Station Process Sheet Drawer */}
      {activeProject && (
        <StationDrawer
          project={activeProject}
          station={selectedStation}
          onClose={() => setSelectedStationId(null)}
          onOpenTimeStudy={() => {
            const targetId = selectedStationId;
            setSelectedStationId(null);
            setTimeStudyStationId(targetId);
            setActiveTab('pfd');
          }}
        />
      )}

      {/* New Project Modal */}
      <Modal
        open={newProjectOpen}
        onClose={() => setNewProjectOpen(false)}
        title="Tạo dự án NPI mới"
        subtitle="Hệ thống sẽ tự động tạo bộ tiêu chí Stage-Gate chuẩn cho dự án."
      >
        <form onSubmit={handleCreateProject} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Mã dự án *</span>
              <input
                type="text"
                required
                value={newPrjForm.code}
                onChange={(e) => setNewPrjForm({ ...newPrjForm, code: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Tên sản phẩm / dự án *</span>
              <input
                type="text"
                required
                value={newPrjForm.name}
                onChange={(e) => setNewPrjForm({ ...newPrjForm, name: e.target.value })}
                placeholder="Ví dụ: Bộ nguồn công nghiệp PSU-120W"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Dòng sản phẩm</span>
              <input
                type="text"
                value={newPrjForm.productFamily}
                onChange={(e) => setNewPrjForm({ ...newPrjForm, productFamily: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Chuyền / Nhà máy</span>
              <input
                type="text"
                value={newPrjForm.customerOrLine}
                onChange={(e) => setNewPrjForm({ ...newPrjForm, customerOrLine: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Giai đoạn</span>
              <select
                value={newPrjForm.phase}
                onChange={(e) =>
                  setNewPrjForm({ ...newPrjForm, phase: e.target.value as NpiPhase })
                }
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
              <span className="text-xs font-medium text-slate-700">Mốc hoàn thành</span>
              <input
                type="date"
                value={newPrjForm.phaseTargetDate}
                onChange={(e) =>
                  setNewPrjForm({ ...newPrjForm, phaseTargetDate: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Takt Time (s)</span>
              <input
                type="number"
                min={1}
                value={newPrjForm.taktTimeSec}
                onChange={(e) =>
                  setNewPrjForm({ ...newPrjForm, taktTimeSec: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">FPY mục tiêu (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={newPrjForm.targetFpy}
                onChange={(e) =>
                  setNewPrjForm({ ...newPrjForm, targetFpy: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Kỹ sư Process phụ trách</span>
              <input
                type="text"
                value={newPrjForm.processOwner}
                onChange={(e) => setNewPrjForm({ ...newPrjForm, processOwner: e.target.value })}
                placeholder="Họ và tên"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Cỡ lô Pilot (pcs)</span>
              <input
                type="number"
                min={1}
                value={newPrjForm.pilotBuildQty}
                onChange={(e) =>
                  setNewPrjForm({ ...newPrjForm, pilotBuildQty: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Mục tiêu & Phạm vi quy trình</span>
            <textarea
              rows={2}
              value={newPrjForm.summary}
              onChange={(e) => setNewPrjForm({ ...newPrjForm, summary: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setNewProjectOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              Tạo dự án
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Project Confirmation Modal */}
      <Modal
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Xác nhận xóa dự án"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Bạn có chắc chắn muốn xóa toàn bộ dữ liệu của dự án{' '}
            <strong className="font-semibold text-slate-900">
              {activeProject?.code} · {activeProject?.name}
            </strong>
            ? Hành động này không thể hoàn tác.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteConfirmOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleDeleteActiveProject}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
            >
              Xóa dự án
            </button>
          </div>
        </div>
      </Modal>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 rounded-lg border border-slate-200 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
