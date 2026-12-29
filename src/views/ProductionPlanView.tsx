import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarRange,
  Download,
  Info,
  Plus,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import {
  ManufacturingPlanEntry,
  ManufacturingPlanState,
  ShiftType,
} from '../types/npi';
import {
  downloadManufacturingPlanCsv,
  extractVariant,
  formatDateShortVi,
  formatDateVi,
  formatHours,
  formatMonthLabelVi,
  formatQty,
  getMonthKey,
  getWeekBucket,
  loadManufacturingPlan,
  parseIndoorCamPlanCsv,
  resetManufacturingPlan,
  saveManufacturingPlan,
  shortItemName,
} from '../data/indoorCamPlan';
import { formatCycleTime } from '../utils/normingCsv';
import { Modal } from '../components/Modal';

type PlanSubView = 'summary' | 'weekly' | 'daily';

interface PairedPlanItem {
  pairKey: string;
  stage: string;
  nameEn: string;
  name1c: string;
  shortName: string;
  specCode: string;
  productLabel: string;
  variant: '8EU' | '9NA' | 'Chung';
  status: string;
  normKey: string;
  normName: string;
  normSec: number;
  lastStep: string;
  notAtProdStat: boolean;
  isLegacyPcb: boolean;
  planRow?: ManufacturingPlanEntry;
  factRow?: ManufacturingPlanEntry;
}

function buildPairedItems(rows: ManufacturingPlanEntry[]): PairedPlanItem[] {
  const map = new Map<string, PairedPlanItem>();
  for (const row of rows) {
    const key = [
      row.stage,
      row.specCode,
      row.productLabel,
      row.nameEn,
      row.normName,
    ].join('|');
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        pairKey: key,
        stage: row.stage,
        nameEn: row.nameEn,
        name1c: row.name1c,
        shortName: shortItemName(row.nameEn),
        specCode: row.specCode,
        productLabel: row.productLabel,
        variant: extractVariant(row.productLabel),
        status: row.status,
        normKey: row.normKey,
        normName: row.normName,
        normSec: row.normSec,
        lastStep: row.lastStep,
        notAtProdStat: row.notAtProdStat,
        isLegacyPcb: Boolean(row.isLegacyPcb),
        planRow: row.planKey === 'plan' ? row : undefined,
        factRow: row.planKey === 'fact' ? row : undefined,
      });
    } else {
      if (row.planKey === 'plan') existing.planRow = row;
      if (row.planKey === 'fact') existing.factRow = row;
      if (!existing.lastStep && row.lastStep) existing.lastStep = row.lastStep;
      if (row.notAtProdStat) existing.notAtProdStat = true;
      if (row.normSec > 0 && existing.normSec === 0) existing.normSec = row.normSec;
      if (row.isLegacyPcb) existing.isLegacyPcb = true;
    }
  }
  return Array.from(map.values());
}

function sumRow(row?: ManufacturingPlanEntry, allowedKeys?: Set<string>): number {
  if (!row) return 0;
  let total = 0;
  for (const [k, v] of Object.entries(row.schedule)) {
    if (!v || v <= 0) continue;
    if (allowedKeys && !allowedKeys.has(k)) continue;
    total += v;
  }
  return total;
}

function countZeroMarkers(row?: ManufacturingPlanEntry): number {
  return row?.zeroMarkerKeys?.length ?? 0;
}

function WeeklyPlanChart({
  buckets,
}: {
  buckets: { key: string; label: string; plan: number; fact: number }[];
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ left: number; top: number; flipDown: boolean } | null>(
    null
  );

  const maxVal = Math.max(...buckets.map((b) => Math.max(b.plan, b.fact)), 0);
  const chartMax = maxVal > 0 ? Math.ceil(maxVal * 1.15) : 100;

  const padL = 52;
  const padR = 20;
  const padT = 20;
  const padB = 42;
  const slotW = 48;
  const svgW = Math.max(760, padL + padR + buckets.length * slotW);
  const svgH = 240;
  const plotH = svgH - padT - padB;

  const handleEnter = (e: React.MouseEvent<SVGGElement>, idx: number, topY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    const target = e.currentTarget.getBoundingClientRect();
    if (!rect) return;
    const rawLeft = target.left - rect.left + target.width / 2;
    const clampedLeft = Math.max(96, Math.min(rect.width - 96, rawLeft));
    setHoverIdx(idx);
    setTooltipPos({
      left: clampedLeft,
      top: Math.max(8, topY),
      flipDown: topY < 86,
    });
  };

  if (maxVal === 0) {
    return (
      <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-6 text-center">
        <CalendarRange className="h-5 w-5 text-slate-400" />
        <p className="mt-2 text-sm font-medium text-slate-700">
          Chưa có số lượng Plan / Fact nào lớn hơn 0
        </p>
        <p className="mt-1 max-w-md text-xs text-slate-500">
          Khi bạn thêm lô chạy hoặc nhập tệp CSV kế hoạch có số lượng thực tế, biểu đồ so sánh Plan vs Fact theo tuần sẽ tự động hiển thị tại đây.
        </p>
      </div>
    );
  }

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(chartMax * t));

  return (
    <div ref={containerRef} className="relative w-full overflow-x-auto">
      <svg
        width="100%"
        viewBox={`0 0 ${svgW} ${svgH}`}
        style={{ minWidth: `${Math.min(svgW, 760)}px` }}
        className="block"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Grid lines */}
        {ticks.map((val, i) => {
          const y = padT + plotH - (val / chartMax) * plotH;
          return (
            <g key={i}>
              <line
                x1={padL}
                y1={y}
                x2={svgW - padR}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray={i === 0 ? undefined : '3 3'}
                strokeWidth={1}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[10px]"
              >
                {formatQty(val)}
              </text>
            </g>
          );
        })}

        {/* Paired bars */}
        {buckets.map((b, idx) => {
          const groupX = padL + idx * slotW;
          const barW = 14;
          const gap = 4;
          const startX = groupX + (slotW - (barW * 2 + gap)) / 2;
          const planH = (b.plan / chartMax) * plotH;
          const factH = (b.fact / chartMax) * plotH;
          const planY = padT + plotH - planH;
          const factY = padT + plotH - factH;
          const topY = Math.min(planY, factY);
          const isHovered = hoverIdx === idx;
          const shortLbl = b.label.split('–')[0];

          return (
            <g
              key={b.key}
              onMouseEnter={(e) => handleEnter(e, idx, topY)}
              className="cursor-pointer"
            >
              <rect
                x={groupX + 2}
                y={padT}
                width={slotW - 4}
                height={plotH}
                fill={isHovered ? '#F1F5F9' : 'transparent'}
                rx={4}
              />
              <rect
                x={startX}
                y={planY}
                width={barW}
                height={Math.max(0, planH)}
                rx={2}
                fill="#1D4ED8"
                opacity={isHovered || hoverIdx === null ? 1 : 0.65}
              />
              <rect
                x={startX + barW + gap}
                y={factY}
                width={barW}
                height={Math.max(0, factH)}
                rx={2}
                fill="#0F766E"
                opacity={isHovered || hoverIdx === null ? 1 : 0.65}
              />
              <text
                x={groupX + slotW / 2}
                y={svgH - 18}
                textAnchor="middle"
                className="fill-slate-500 font-mono text-[10px]"
              >
                {shortLbl}
              </text>
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && tooltipPos && buckets[hoverIdx] && (
        <div
          className="pointer-events-none absolute z-20 w-48 -translate-x-1/2 rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 text-[11px] text-white shadow-lg"
          style={{
            left: tooltipPos.left,
            top: tooltipPos.flipDown ? tooltipPos.top + 16 : tooltipPos.top - 8,
            transform: tooltipPos.flipDown ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
          }}
        >
          <div className="font-mono font-semibold text-slate-200">
            Tuần {buckets[hoverIdx].label}
          </div>
          <div className="mt-1.5 space-y-0.5 font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-blue-300">Plan</span>
              <span>{formatQty(buckets[hoverIdx].plan)} pcs</span>
            </div>
            <div className="flex justify-between">
              <span className="text-teal-300">Fact</span>
              <span>{formatQty(buckets[hoverIdx].fact)} pcs</span>
            </div>
            <div className="flex justify-between border-t border-slate-700 pt-1">
              <span className="text-slate-300">Δ (Fact−Plan)</span>
              <span
                className={
                  buckets[hoverIdx].fact - buckets[hoverIdx].plan < 0
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }
              >
                {buckets[hoverIdx].fact - buckets[hoverIdx].plan >= 0 ? '+' : ''}
                {formatQty(buckets[hoverIdx].fact - buckets[hoverIdx].plan)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface ProductionPlanViewProps {
  onNotify?: (msg: string) => void;
}

export function ProductionPlanView({ onNotify }: ProductionPlanViewProps) {
  const [planState, setPlanState] = useState<ManufacturingPlanState>(() => loadManufacturingPlan());
  const [subView, setSubView] = useState<PlanSubView>('summary');
  const [stageFilter, setStageFilter] = useState<string>('Tất cả');
  const [variantFilter, setVariantFilter] = useState<'Tất cả' | 'Chung' | '8EU' | '9NA'>('Tất cả');
  const [showLegacyPcb, setShowLegacyPcb] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMonth, setSelectedMonth] = useState<string>('2026-12');
  const [importError, setImportError] = useState<string | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const [lotModalOpen, setLotModalOpen] = useState(false);
  const [lotForm, setLotForm] = useState({
    pairKey: '',
    dateIso: '2026-12-01',
    shift: 'Day' as ShiftType,
    planQty: 0,
    factQty: 0,
  });

  const [editingCell, setEditingCell] = useState<{
    rowId: string;
    slotKey: string;
    value: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    saveManufacturingPlan(planState);
  }, [planState]);

  const months = useMemo(() => {
    const set = new Set<string>();
    for (const s of planState.shiftSlots) {
      set.add(getMonthKey(s.dateIso));
    }
    return Array.from(set).sort();
  }, [planState.shiftSlots]);

  useEffect(() => {
    if (months.length > 0 && !months.includes(selectedMonth)) {
      setSelectedMonth(months.includes('2026-12') ? '2026-12' : months[0]);
    }
  }, [months, selectedMonth]);

  const allPairs = useMemo(() => buildPairedItems(planState.rows), [planState.rows]);
  const legacyPairCount = useMemo(
    () => allPairs.filter((p) => p.isLegacyPcb).length,
    [allPairs]
  );
  const legacyRowCount = useMemo(
    () => planState.rows.filter((r) => r.isLegacyPcb).length,
    [planState.rows]
  );

  const stages = useMemo(() => {
    const seen = new Set<string>();
    for (const p of allPairs) {
      if (!showLegacyPcb && p.isLegacyPcb) continue;
      if (p.stage) seen.add(p.stage);
    }
    return ['Tất cả', ...Array.from(seen)];
  }, [allPairs, showLegacyPcb]);

  const filteredPairs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPairs.filter((p) => {
      if (!showLegacyPcb && p.isLegacyPcb) return false;
      if (stageFilter !== 'Tất cả' && p.stage !== stageFilter) return false;
      if (variantFilter !== 'Tất cả' && p.variant !== variantFilter) return false;
      if (q) {
        const hay = `${p.stage} ${p.nameEn} ${p.specCode} ${p.normKey} ${p.normName} ${p.lastStep} ${p.productLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allPairs, showLegacyPcb, stageFilter, variantFilter, searchQuery]);

  const totals = useMemo(() => {
    let plan = 0;
    let fact = 0;
    let planHours = 0;
    let activeShiftCount = 0;
    let zeroMarkerCount = 0;
    const activeKeys = new Set<string>();

    for (const p of filteredPairs) {
      const pSum = sumRow(p.planRow);
      const fSum = sumRow(p.factRow);
      plan += pSum;
      fact += fSum;
      if (p.normSec > 0 && pSum > 0) {
        planHours += (pSum * p.normSec) / 3600;
      }
      zeroMarkerCount += countZeroMarkers(p.planRow) + countZeroMarkers(p.factRow);
      for (const k of Object.keys(p.planRow?.schedule ?? {})) {
        if ((p.planRow?.schedule[k] ?? 0) > 0) activeKeys.add(k);
      }
      for (const k of Object.keys(p.factRow?.schedule ?? {})) {
        if ((p.factRow?.schedule[k] ?? 0) > 0) activeKeys.add(k);
      }
    }
    activeShiftCount = activeKeys.size;
    const delta = fact - plan;
    const completionPct = plan > 0 ? (fact / plan) * 100 : null;
    return { plan, fact, delta, completionPct, planHours, activeShiftCount, zeroMarkerCount };
  }, [filteredPairs]);

  const weeklyBuckets = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; startIso: string; slotKeys: Set<string> }
    >();
    for (const s of planState.shiftSlots) {
      const wk = getWeekBucket(s.dateIso);
      const existing = map.get(wk.key);
      if (existing) {
        existing.slotKeys.add(s.key);
      } else {
        map.set(wk.key, {
          key: wk.key,
          label: wk.label,
          startIso: wk.startIso,
          slotKeys: new Set([s.key]),
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => a.startIso.localeCompare(b.startIso))
      .map((wk) => {
        let plan = 0;
        let fact = 0;
        for (const p of filteredPairs) {
          plan += sumRow(p.planRow, wk.slotKeys);
          fact += sumRow(p.factRow, wk.slotKeys);
        }
        return { ...wk, plan, fact };
      });
  }, [planState.shiftSlots, filteredPairs]);

  const monthSlots = useMemo(() => {
    return planState.shiftSlots.filter((s) => getMonthKey(s.dateIso) === selectedMonth);
  }, [planState.shiftSlots, selectedMonth]);

  const monthSlotDates = useMemo(() => {
    const map = new Map<string, { dateIso: string; daySlot?: string; nightSlot?: string }>();
    for (const s of monthSlots) {
      const existing = map.get(s.dateIso) ?? { dateIso: s.dateIso };
      if (s.shift === 'Day') existing.daySlot = s.key;
      else existing.nightSlot = s.key;
      map.set(s.dateIso, existing);
    }
    return Array.from(map.values()).sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  }, [monthSlots]);

  const monthSlotKeySet = useMemo(() => new Set(monthSlots.map((s) => s.key)), [monthSlots]);

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseIndoorCamPlanCsv(String(reader.result ?? ''), file.name);
        setPlanState(parsed);
        setStageFilter('Tất cả');
        onNotify?.(`Đã nhập ${parsed.rows.length} dòng IndoorCam từ ${file.name}.`);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'Không thể đọc tệp CSV.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const openLotModal = (pair?: PairedPlanItem) => {
    const defaultPair = pair ?? filteredPairs[0] ?? allPairs[0];
    if (!defaultPair) return;
    setLotForm({
      pairKey: defaultPair.pairKey,
      dateIso:
        monthSlotDates[0]?.dateIso ?? planState.dateRange.fromIso ?? '2026-12-01',
      shift: 'Day',
      planQty: 0,
      factQty: 0,
    });
    setLotModalOpen(true);
  };

  const handleSaveLot = (e: React.FormEvent) => {
    e.preventDefault();
    const pair = allPairs.find((p) => p.pairKey === lotForm.pairKey);
    if (!pair || !lotForm.dateIso) return;
    const slotKey = `${lotForm.dateIso}|${lotForm.shift}`;
    const planQty = Math.max(0, Number(lotForm.planQty) || 0);
    const factQty = Math.max(0, Number(lotForm.factQty) || 0);

    setPlanState((prev) => {
      const hasSlot = prev.shiftSlots.some((s) => s.key === slotKey);
      const nextSlots = hasSlot
        ? prev.shiftSlots
        : [...prev.shiftSlots, { key: slotKey, dateIso: lotForm.dateIso, shift: lotForm.shift }].sort(
            (a, b) => a.dateIso.localeCompare(b.dateIso) || (a.shift === 'Day' ? -1 : 1)
          );
      const sortedDates = Array.from(new Set(nextSlots.map((s) => s.dateIso))).sort();
      const nextRows = prev.rows.map((row) => {
        const isPlanMatch = pair.planRow && row.id === pair.planRow.id;
        const isFactMatch = pair.factRow && row.id === pair.factRow.id;
        if (!isPlanMatch && !isFactMatch) return row;
        const nextSched = { ...row.schedule };
        const val = isPlanMatch ? planQty : factQty;
        if (val > 0) nextSched[slotKey] = val;
        else delete nextSched[slotKey];
        return { ...row, schedule: nextSched };
      });
      return {
        ...prev,
        updatedAt: new Date().toISOString().slice(0, 10),
        dateRange: {
          fromIso: sortedDates[0] ?? prev.dateRange.fromIso,
          toIso: sortedDates[sortedDates.length - 1] ?? prev.dateRange.toIso,
        },
        shiftSlots: nextSlots,
        rows: nextRows,
      };
    });
    setSelectedMonth(getMonthKey(lotForm.dateIso));
    setLotModalOpen(false);
    onNotify?.(`Đã cập nhật kế hoạch ca ${lotForm.shift} ngày ${formatDateVi(lotForm.dateIso)}.`);
  };

  const commitInlineCell = (rowId: string, slotKey: string, rawVal: string) => {
    const cleaned = rawVal.trim().replace(',', '.');
    const num = cleaned === '' ? 0 : Math.max(0, Number(cleaned));
    if (!Number.isFinite(num)) {
      setEditingCell(null);
      return;
    }
    setPlanState((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString().slice(0, 10),
      rows: prev.rows.map((row) => {
        if (row.id !== rowId) return row;
        const nextSched = { ...row.schedule };
        if (num > 0) nextSched[slotKey] = num;
        else delete nextSched[slotKey];
        return { ...row, schedule: nextSched };
      }),
    }));
    setEditingCell(null);
  };

  const handleConfirmReset = () => {
    const seed = resetManufacturingPlan();
    setPlanState(seed);
    setStageFilter('Tất cả');
    setVariantFilter('Tất cả');
    setSearchQuery('');
    setImportError(null);
    setResetModalOpen(false);
    onNotify?.('Đã khôi phục cấu trúc kế hoạch gốc từ tệp CSV IndoorCam.');
  };

  return (
    <div className="animate-panel-in space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Kế hoạch chạy hàng IndoorCam
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Nguồn: <span className="font-medium text-slate-700">{planState.sourceFileName}</span> · Giai đoạn{' '}
            <span className="font-mono text-slate-700">
              {formatDateVi(planState.dateRange.fromIso)} – {formatDateVi(planState.dateRange.toIso)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openLotModal()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm lô chạy
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 text-slate-500" />
            Nhập CSV kế hoạch
          </button>
          <button
            type="button"
            onClick={() => {
              downloadManufacturingPlanCsv(planState);
              onNotify?.('Đã xuất tệp CSV kế hoạch chạy hàng IndoorCam.');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            Xuất CSV
          </button>
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
            Khôi phục gốc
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

      {/* Honest empty-schedule notice */}
      {totals.plan === 0 && totals.fact === 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 sm:flex-row sm:items-start">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div className="text-xs leading-relaxed text-amber-900">
            <strong className="font-semibold">
              Tệp CSV hiện chưa có sản lượng khác 0 cho model IndoorCam.
            </strong>{' '}
            Trong giai đoạn{' '}
            <span className="font-mono">
              {formatDateVi(planState.dateRange.fromIso)} – {formatDateVi(planState.dateRange.toIso)}
            </span>
            , tệp gốc liệt kê đầy đủ danh mục công đoạn, mã Spec và định mức Norm (
            {totals.zeroMarkerCount > 0
              ? `chỉ có ${totals.zeroMarkerCount} ô đánh dấu 0 ở ca Ngày 01/12/2026`
              : 'toàn bộ ô sản lượng đang để trống'}
            ). Bạn có thể bấm <strong className="font-semibold">Thêm lô chạy</strong>, nhập trực tiếp tại mục{' '}
            <strong className="font-semibold">Chi tiết ngày / ca</strong>, hoặc tải lên bản CSV kế hoạch mới.
          </div>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Tổng Plan (pcs)</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {formatQty(totals.plan)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {totals.activeShiftCount > 0
              ? `${totals.activeShiftCount} ca có dữ liệu sản lượng`
              : 'Chưa có ca nào nhập sản lượng'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Tổng Fact (pcs)</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {formatQty(totals.fact)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {totals.completionPct !== null
              ? `Hoàn thành ${totals.completionPct.toFixed(1)}% so với Plan`
              : 'Tỷ lệ hoàn thành: —'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Chênh lệch (Fact − Plan)</div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              totals.delta < 0
                ? 'text-red-700'
                : totals.delta > 0
                ? 'text-emerald-700'
                : 'text-slate-900'
            }`}
          >
            {totals.delta > 0 ? '+' : ''}
            {formatQty(totals.delta)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Tính tự động trên tất cả ca lọc
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Mã / Công đoạn theo dõi</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {filteredPairs.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Giờ công ước tính (Plan):{' '}
            <span className="font-mono font-medium text-slate-700">
              {formatHours(totals.planHours)}h
            </span>
          </div>
        </div>
      </div>

      {/* Controls & View Switcher */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
          {/* Sub-view switcher */}
          <div className="inline-flex w-fit rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(
              [
                { id: 'summary', label: 'Tổng hợp công đoạn' },
                { id: 'weekly', label: 'Lịch theo tuần' },
                { id: 'daily', label: 'Chi tiết ngày / ca' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`rounded-md px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                  subView === tab.id
                    ? 'bg-white text-blue-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã Spec, PCB, công đoạn..."
                className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none"
              />
            </div>

            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              aria-label="Lọc theo công đoạn"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
            >
              {stages.map((st) => (
                <option key={st} value={st}>
                  {st === 'Tất cả' ? 'Tất cả công đoạn' : st}
                </option>
              ))}
            </select>

            <select
              value={variantFilter}
              onChange={(e) =>
                setVariantFilter(e.target.value as 'Tất cả' | 'Chung' | '8EU' | '9NA')
              }
              aria-label="Lọc theo biến thể"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
            >
              <option value="Tất cả">Tất cả biến thể</option>
              <option value="Chung">IndoorCam (Chung)</option>
              <option value="8EU">IndoorCam (8EU)</option>
              <option value="9NA">IndoorCam (9NA)</option>
            </select>

            {subView === 'daily' && (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="Chọn tháng"
                className="rounded-lg border border-blue-200 bg-blue-50/60 px-2.5 py-1.5 font-mono text-xs font-semibold text-blue-800 focus:border-blue-700 focus:outline-none"
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    Tháng {formatMonthLabelVi(m)}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Legacy PCB toggle row */}
        {legacyPairCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-600">
              <input
                type="checkbox"
                checked={showLegacyPcb}
                onChange={(e) => setShowLegacyPcb(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Hiện mã PCB cũ từ CSV (PW1 v12)</span>
            </label>
            <span className="text-[11px] text-slate-500">
              {showLegacyPcb
                ? `Đang hiển thị thêm ${legacyPairCount} mã (${legacyRowCount} dòng plan/fact) PW1 v12 từ tệp CSV gốc.`
                : `Đang ẩn ${legacyPairCount} mã (${legacyRowCount} dòng plan/fact) PW1 v12 đã xóa khỏi quy trình hiện hành.`}
            </span>
          </div>
        )}
      </div>

      {/* View 1: Summary Table */}
      {subView === 'summary' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Công đoạn</th>
                  <th className="px-4 py-3 font-semibold min-w-[230px]">Mã mạch / Hạng mục</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Biến thể</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Spec</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Trạng thái</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Last Step (Fact)</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Norm (s)</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Plan</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Fact</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Δ</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPairs.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-500">
                      Không có công đoạn IndoorCam nào khớp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filteredPairs.map((p) => {
                    const pTotal = sumRow(p.planRow);
                    const fTotal = sumRow(p.factRow);
                    const diff = fTotal - pTotal;
                    const zeroDates = (p.planRow?.zeroMarkerKeys ?? []).map((k) => {
                      const [iso, sh] = k.split('|');
                      return `${formatDateShortVi(iso)} (${sh})`;
                    });
                    return (
                      <tr key={p.pairKey} className="transition-colors hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {p.stage}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{p.shortName}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {p.normName && <span>{p.normName}</span>}
                            {p.isLegacyPcb && (
                              <span className="ml-2 font-medium text-amber-700">
                                [PCB cũ trong CSV]
                              </span>
                            )}
                            {p.notAtProdStat && (
                              <span className="ml-2 text-slate-500">
                                · not at ProdStat
                              </span>
                            )}
                            {zeroDates.length > 0 && pTotal === 0 && (
                              <span className="ml-2 font-mono text-slate-400">
                                · mốc 0: {zeroDates.join(', ')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                          {p.variant}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                          {p.specCode || '—'}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                          {p.status || '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {p.lastStep || '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                          {p.normSec > 0 ? formatCycleTime(p.normSec) : '0s'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-blue-800 whitespace-nowrap">
                          {formatQty(pTotal)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-teal-800 whitespace-nowrap">
                          {formatQty(fTotal)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            diff < 0
                              ? 'text-red-700'
                              : diff > 0
                              ? 'text-emerald-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {diff > 0 ? '+' : ''}
                          {formatQty(diff)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openLotModal(p)}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                          >
                            <Plus className="h-3 w-3" />
                            Nhập SL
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

      {/* View 2: Weekly Plan vs Fact Chart & Matrix */}
      {subView === 'weekly' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Biểu đồ sản lượng theo tuần (Plan vs Fact)
                </h2>
                <p className="text-xs text-slate-500">
                  Gộp tự động từ các ca Ngày / Đêm ({weeklyBuckets.length} tuần).
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-xs bg-blue-700" />
                  Plan
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-xs bg-teal-700" />
                  Fact
                </span>
              </div>
            </div>
            <WeeklyPlanChart buckets={weeklyBuckets} />
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 px-4 py-2.5 font-semibold min-w-[230px]">
                      Hạng mục / Công đoạn
                    </th>
                    <th className="border-r border-slate-200 px-3 py-2.5 text-center font-semibold whitespace-nowrap">
                      Loại
                    </th>
                    {weeklyBuckets.map((wk) => (
                      <th
                        key={wk.key}
                        className="px-2.5 py-2.5 text-right font-mono text-[11px] font-medium whitespace-nowrap"
                      >
                        {wk.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPairs.map((p) => (
                    <React.Fragment key={p.pairKey}>
                      <tr className="hover:bg-slate-50/70">
                        <td
                          rowSpan={2}
                          className="sticky left-0 z-10 border-r border-b border-slate-200 bg-white px-4 py-2 align-middle"
                        >
                          <div className="font-mono text-[11px] font-semibold text-slate-500">
                            {p.stage} · {p.variant}
                            {p.specCode ? ` · ${p.specCode}` : ''}
                          </div>
                          <div className="font-medium text-slate-900">{p.shortName}</div>
                        </td>
                        <td className="border-r border-slate-200 px-3 py-1.5 text-center font-mono text-[11px] font-medium text-blue-700">
                          plan
                        </td>
                        {weeklyBuckets.map((wk) => {
                          const v = sumRow(p.planRow, wk.slotKeys);
                          return (
                            <td
                              key={wk.key}
                              className={`px-2.5 py-1.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                v > 0 ? 'font-semibold text-slate-900' : 'text-slate-300'
                              }`}
                            >
                              {v > 0 ? formatQty(v) : '—'}
                            </td>
                          );
                        })}
                      </tr>
                      <tr className="border-b border-slate-200 bg-slate-50/30 hover:bg-slate-50/80">
                        <td className="border-r border-slate-200 px-3 py-1.5 text-center font-mono text-[11px] font-medium text-teal-700">
                          fact
                        </td>
                        {weeklyBuckets.map((wk) => {
                          const v = sumRow(p.factRow, wk.slotKeys);
                          return (
                            <td
                              key={wk.key}
                              className={`px-2.5 py-1.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                v > 0 ? 'font-semibold text-teal-800' : 'text-slate-300'
                              }`}
                            >
                              {v > 0 ? formatQty(v) : '—'}
                            </td>
                          );
                        })}
                      </tr>
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* View 3: Daily Shift Matrix (Inline Editable) */}
      {subView === 'daily' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
            <span>
              Tháng <strong className="font-mono text-slate-900">{formatMonthLabelVi(selectedMonth)}</strong> · Bấm vào bất kỳ ô ca Ngày (D) / Đêm (N) nào để nhập hoặc sửa số lượng trực tiếp.
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {monthSlotDates.length} ngày · {monthSlots.length} ca
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th
                    rowSpan={2}
                    className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 px-3 py-2 font-semibold min-w-[210px]"
                  >
                    Hạng mục
                  </th>
                  <th
                    rowSpan={2}
                    className="border-r border-slate-200 px-2 py-2 text-center font-semibold whitespace-nowrap"
                  >
                    Loại
                  </th>
                  <th
                    rowSpan={2}
                    className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap"
                  >
                    Tổng T{Number(selectedMonth.split('-')[1])}
                  </th>
                  {monthSlotDates.map((d) => (
                    <th
                      key={d.dateIso}
                      colSpan={(d.daySlot ? 1 : 0) + (d.nightSlot ? 1 : 0)}
                      className="border-r border-slate-200 px-1 py-1 text-center font-mono font-semibold text-slate-700 whitespace-nowrap"
                    >
                      {formatDateShortVi(d.dateIso)}
                    </th>
                  ))}
                </tr>
                <tr className="border-t border-slate-200">
                  {monthSlots.map((s) => (
                    <th
                      key={s.key}
                      className={`border-r border-slate-200 px-1.5 py-1 text-center font-mono text-[10px] font-medium ${
                        s.shift === 'Day' ? 'bg-amber-50/50 text-amber-800' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {s.shift === 'Day' ? 'D' : 'N'}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPairs.map((p) => {
                  const rowPairs: ManufacturingPlanEntry[] = [];
                  if (p.planRow) rowPairs.push(p.planRow);
                  if (p.factRow) rowPairs.push(p.factRow);
                  return rowPairs.map((row, rIdx) => {
                    const mTotal = sumRow(row, monthSlotKeySet);
                    const zeroSet = new Set(row.zeroMarkerKeys ?? []);
                    return (
                      <tr
                        key={row.id}
                        className={`${
                          rIdx === rowPairs.length - 1 ? 'border-b border-slate-200' : ''
                        } ${row.planKey === 'fact' ? 'bg-slate-50/30' : 'bg-white'}`}
                      >
                        {rIdx === 0 && (
                          <td
                            rowSpan={rowPairs.length}
                            className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2 align-middle"
                          >
                            <div className="font-mono text-[10px] font-semibold text-slate-500">
                              {p.stage} · {p.variant}
                              {p.specCode ? ` · ${p.specCode}` : ''}
                            </div>
                            <div className="text-xs font-medium text-slate-900">
                              {p.shortName}
                            </div>
                          </td>
                        )}
                        <td
                          className={`border-r border-slate-200 px-2 py-1 text-center font-mono font-medium ${
                            row.planKey === 'plan' ? 'text-blue-700' : 'text-teal-700'
                          }`}
                        >
                          {row.planKey}
                        </td>
                        <td className="border-r border-slate-200 px-2.5 py-1 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {mTotal > 0 ? formatQty(mTotal) : '0'}
                        </td>
                        {monthSlots.map((s) => {
                          const isEditing =
                            editingCell?.rowId === row.id && editingCell.slotKey === s.key;
                          const val = row.schedule[s.key];
                          const isZeroMark = !val && zeroSet.has(s.key);

                          if (isEditing) {
                            return (
                              <td
                                key={s.key}
                                className="border-r border-blue-400 bg-blue-50 p-0"
                              >
                                <input
                                  autoFocus
                                  type="number"
                                  min={0}
                                  value={editingCell.value}
                                  onChange={(e) =>
                                    setEditingCell({ ...editingCell, value: e.target.value })
                                  }
                                  onBlur={() =>
                                    commitInlineCell(row.id, s.key, editingCell.value)
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      commitInlineCell(row.id, s.key, editingCell.value);
                                    } else if (e.key === 'Escape') {
                                      setEditingCell(null);
                                    }
                                  }}
                                  className="h-7 w-12 bg-white px-1 text-right font-mono text-[11px] tabular-nums text-slate-900 focus:outline-none"
                                />
                              </td>
                            );
                          }

                          return (
                            <td
                              key={s.key}
                              onClick={() =>
                                setEditingCell({
                                  rowId: row.id,
                                  slotKey: s.key,
                                  value: val ? String(val) : '',
                                })
                              }
                              title={`${p.shortName} · ${row.planKey} · ${formatDateVi(s.dateIso)} (${s.shift}) — Bấm để sửa`}
                              className={`cursor-pointer border-r border-slate-100 px-1.5 py-1 text-right font-mono tabular-nums whitespace-nowrap hover:bg-blue-50 ${
                                val && val > 0
                                  ? row.planKey === 'plan'
                                    ? 'bg-blue-50/60 font-semibold text-blue-900'
                                    : 'bg-teal-50/60 font-semibold text-teal-900'
                                  : isZeroMark
                                  ? 'text-amber-600'
                                  : 'text-slate-300'
                              }`}
                            >
                              {val && val > 0 ? formatQty(val) : isZeroMark ? '0' : '·'}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  });
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add / Edit Lot Modal */}
      <Modal
        open={lotModalOpen}
        onClose={() => setLotModalOpen(false)}
        title="Nhập lô chạy hàng IndoorCam"
        subtitle="Cập nhật số lượng Plan / Fact cho một ca làm việc và lưu tự động trên trình duyệt."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveLot} className="space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Công đoạn / Mã mạch *</span>
            <select
              required
              value={lotForm.pairKey}
              onChange={(e) => setLotForm({ ...lotForm, pairKey: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
            >
              {allPairs.map((p) => (
                <option key={p.pairKey} value={p.pairKey}>
                  [{p.stage}] {p.shortName} ({p.variant}
                  {p.specCode ? ` · ${p.specCode}` : ''})
                  {p.isLegacyPcb ? ' [PCB cũ]' : ''}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Ngày chạy *</span>
              <input
                type="date"
                required
                value={lotForm.dateIso}
                onChange={(e) => setLotForm({ ...lotForm, dateIso: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Ca làm việc</span>
              <select
                value={lotForm.shift}
                onChange={(e) => setLotForm({ ...lotForm, shift: e.target.value as ShiftType })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-700 focus:outline-none"
              >
                <option value="Day">Day (Ca ngày)</option>
                <option value="Night">Night (Ca đêm)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Số lượng Plan (pcs)</span>
              <input
                type="number"
                min={0}
                value={lotForm.planQty}
                onChange={(e) => setLotForm({ ...lotForm, planQty: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Số lượng Fact (pcs)</span>
              <input
                type="number"
                min={0}
                value={lotForm.factQty}
                onChange={(e) => setLotForm({ ...lotForm, factQty: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setLotModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              Lưu lô chạy
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Confirmation Modal */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Khôi phục kế hoạch gốc?"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Thao tác này sẽ xóa các số lượng đã nhập tay hoặc tệp CSV đã tải lên và khôi phục lại cấu trúc gốc trích từ tệp{' '}
            <strong className="font-semibold text-slate-900">
              Workcell UEA + Workcell B ManufacturingPlan VTP
            </strong>
            .
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleConfirmReset}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
            >
              Khôi phục gốc
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
