import React, { useRef, useState } from 'react';
import { PfmeaItem, ProcessStation, WorkElement } from '../types/npi';
import {
  calculateSpcMetrics,
  calculateWorkElementSummary,
  formatNumber,
} from '../utils/processMath';
import { formatCycleTime } from '../utils/normingCsv';

function truncateAtWord(text: string, maxChars: number): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const base = lastSpace >= Math.floor((maxChars - 1) * 0.5) ? sliced.slice(0, lastSpace) : sliced;
  return `${base.replace(/[\s&·,\-/(]+$/g, '')}…`;
}

function formatStationAxisLabel(name: string, maxChars = 13): string {
  const clean = name.trim();
  if (!clean) return '—';
  if (clean.length <= maxChars) return clean;

  if (clean.includes(' · ')) {
    const [rawLeft, rawRight = ''] = clean.split(' · ');
    const left = rawLeft.trim();
    const right = rawRight.trim();

    const pcbMatch = right.match(/HC\.\d+\.([A-Z0-9]+)/i);
    if (pcbMatch) {
      const tag = pcbMatch[1].toUpperCase();
      const leftAbbrev = /^HARD TEST$/i.test(left)
        ? 'HT'
        : /^ASSEMBLY$/i.test(left)
        ? 'ASM'
        : left.split(/\s+/)[0];
      const combined = `${leftAbbrev} · ${tag}`;
      return truncateAtWord(combined, maxChars);
    }

    const strippedRight = right.replace(/\([^)]*\)/g, '').trim();
    if (strippedRight && !/^[\p{Script=Latin}\d\s\p{P}\p{S}]+$/u.test(strippedRight)) {
      return truncateAtWord(left, maxChars);
    }

    const rightClean = strippedRight.includes('_')
      ? strippedRight.split('_').pop()?.trim() || strippedRight
      : strippedRight;

    const fullCompact = `${left} · ${rightClean}`;
    if (fullCompact.length <= maxChars) return fullCompact;
    const fullTight = `${left}·${rightClean}`;
    if (fullTight.length <= maxChars) return fullTight;

    const leftShort = /^ASSEMBLY$/i.test(left)
      ? 'ASM'
      : /^PreASM$/i.test(left)
      ? 'Pre'
      : left;

    const compact = `${leftShort} · ${rightClean}`;
    if (compact.length <= maxChars) return compact;
    const tight = `${leftShort}·${rightClean}`;
    if (tight.length <= maxChars) return tight;
    return truncateAtWord(left, maxChars);
  }

  const parenMatch = clean.match(/^([^(]+?)\s*\(([^)]+)\)$/);
  if (parenMatch) {
    const main = parenMatch[1].trim();
    const insideFirst = parenMatch[2].trim().split(/[\s/&]+/)[0] || '';
    if (main.length <= 6 && insideFirst) {
      const combined = `${main} · ${insideFirst}`;
      return combined.length <= maxChars ? combined : truncateAtWord(`${main}·${insideFirst}`, maxChars);
    }
    return truncateAtWord(main, maxChars);
  }

  return truncateAtWord(clean, maxChars);
}

interface CycleTimeChartProps {
  stations: ProcessStation[];
  taktTimeSec: number;
  onSelectStation?: (stationId: string) => void;
}

interface HoveredBar {
  station: ProcessStation;
  x: number;
  y: number;
  containerW: number;
}

export function CycleTimeChart({
  stations,
  taktTimeSec,
  onSelectStation,
}: CycleTimeChartProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<HoveredBar | null>(null);

  if (stations.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-slate-500">
        Chưa có công đoạn nào để vẽ biểu đồ cân bằng chuyền.
      </div>
    );
  }

  const effectiveTimes = stations.map((s) => s.cycleTimeSec / Math.max(1, s.operators));
  const maxVal = Math.max(taktTimeSec * 1.18, ...effectiveTimes, 10);
  const svgW = Math.max(720, stations.length * 88);
  const svgH = 232;
  const padL = 48;
  const padR = 20;
  const padT = 26;
  const padB = 34;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;
  const slotW = chartW / stations.length;
  const barW = Math.min(48, slotW * 0.52);

  const yFor = (val: number) => padT + chartH - (val / maxVal) * chartH;
  const taktY = yFor(taktTimeSec);

  const tickCount = 4;
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => (maxVal / tickCount) * i);

  const showTooltip = (el: Element | null, station: ProcessStation) => {
    if (!el || !outerRef.current) return;
    const outerRect = outerRef.current.getBoundingClientRect();
    const targetRect = el.getBoundingClientRect();
    setHovered({
      station,
      x: targetRect.left + targetRect.width / 2 - outerRect.left,
      y: Math.max(8, targetRect.top - outerRect.top),
      containerW: outerRect.width,
    });
  };

  const hoveredEffCt = hovered
    ? hovered.station.cycleTimeSec / Math.max(1, hovered.station.operators)
    : 0;
  const hoveredIsZero = hoveredEffCt <= 0;
  const hoveredIsOver = taktTimeSec > 0 && hoveredEffCt > taktTimeSec;

  const tooltipPositionStyle = (() => {
    if (!hovered) return {};
    const edgeThreshold = 136;
    const flipBelow = hovered.y < 92;
    const translateY = flipBelow ? '0%' : '-100%';
    const top = flipBelow ? `${hovered.y + 14}px` : `${Math.max(4, hovered.y - 10)}px`;

    if (hovered.x < edgeThreshold) {
      return { top, left: `${Math.max(4, hovered.x - 16)}px`, transform: `translate(0, ${translateY})` };
    }
    if (hovered.x > hovered.containerW - edgeThreshold) {
      return {
        top,
        left: `${Math.min(hovered.containerW - 4, hovered.x + 16)}px`,
        transform: `translate(-100%, ${translateY})`,
      };
    }
    return { top, left: `${hovered.x}px`, transform: `translate(-50%, ${translateY})` };
  })();

  return (
    <div
      ref={outerRef}
      className="relative w-full"
      onMouseLeave={() => setHovered(null)}
    >
      <div
        className="w-full overflow-x-auto"
        onScroll={() => {
          if (hovered) setHovered(null);
        }}
      >
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-auto w-full"
          style={{ minWidth: `${Math.max(560, stations.length * 76)}px` }}
          role="img"
          aria-label="Biểu đồ Cycle Time theo từng công đoạn so với Takt Time"
        >
          {/* Grid lines */}
          {ticks.map((t, i) => {
            const y = yFor(t);
            return (
              <g key={i}>
                <line
                  x1={padL}
                  y1={y}
                  x2={svgW - padR}
                  y2={y}
                  stroke="#E5E7EB"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-[10px]"
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                >
                  {Math.round(t)}s
                </text>
              </g>
            );
          })}

          {/* Bars */}
          {stations.map((st, idx) => {
            const effCt = st.cycleTimeSec / Math.max(1, st.operators);
            const isZero = effCt <= 0;
            const isOver = taktTimeSec > 0 && effCt > taktTimeSec;
            const isActive = hovered?.station.id === st.id;
            const slotX = padL + idx * slotW;
            const x = slotX + (slotW - barW) / 2;
            const y = yFor(effCt);
            const h = Math.max(2, padT + chartH - y);
            const axisLabel = formatStationAxisLabel(st.name);

            return (
              <g
                key={st.id}
                onClick={() => onSelectStation?.(st.id)}
                onMouseEnter={(e) => {
                  const barRect = e.currentTarget.querySelector('[data-bar-anchor]');
                  showTooltip(barRect, st);
                }}
                onFocus={(e) => {
                  const barRect = e.currentTarget.querySelector('[data-bar-anchor]');
                  showTooltip(barRect, st);
                }}
                onBlur={() => setHovered(null)}
                onKeyDown={(e) => {
                  if (onSelectStation && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectStation(st.id);
                  }
                }}
                tabIndex={onSelectStation ? 0 : undefined}
                role={onSelectStation ? 'button' : undefined}
                aria-label={`${st.code} - ${st.name}: ${formatCycleTime(effCt)}, ${st.operators} công nhân`}
                className={`focus:outline-none ${onSelectStation ? 'cursor-pointer' : ''}`}
              >
                <title>
                  {`${st.code} · ${st.name} — ${formatCycleTime(effCt)} (${st.operators} op)${
                    isOver ? ' · Vượt Takt Time' : ''
                  }`}
                </title>
                {/* Invisible full-slot hit area & hover highlight */}
                <rect
                  x={slotX + 2}
                  y={padT - 8}
                  width={Math.max(4, slotW - 4)}
                  height={chartH + padB}
                  rx="6"
                  fill={isActive ? '#F1F5F9' : 'transparent'}
                  className="transition-colors duration-150"
                />
                <rect
                  data-bar-anchor=""
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx="4"
                  fill={isZero ? '#CBD5E1' : isOver ? '#DC2626' : '#1D4ED8'}
                  opacity={isActive ? 1 : isZero ? 0.9 : isOver ? 0.9 : 0.85}
                  className="transition-opacity duration-150"
                />
                <text
                  x={x + barW / 2}
                  y={y - 6}
                  textAnchor="middle"
                  className={`text-[10px] font-medium ${
                    isZero ? 'fill-slate-400' : isOver ? 'fill-red-700' : 'fill-slate-700'
                  }`}
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                >
                  {formatCycleTime(effCt)}
                </text>
                <text
                  x={x + barW / 2}
                  y={svgH - 12}
                  textAnchor="middle"
                  className={`text-[10.5px] font-medium transition-colors duration-150 ${
                    isActive ? 'fill-slate-950 font-semibold' : 'fill-slate-700'
                  }`}
                >
                  {axisLabel}
                </text>
              </g>
            );
          })}

          {/* Takt Time line */}
          {taktTimeSec > 0 && (
            <g className="pointer-events-none">
              <line
                x1={padL}
                y1={taktY}
                x2={svgW - padR}
                y2={taktY}
                stroke="#B45309"
                strokeWidth="1.5"
                strokeDasharray="6 4"
              />
              <rect
                x={svgW - padR - 88}
                y={Math.max(4, taktY - 19)}
                width={86}
                height={16}
                rx="3"
                fill="#FFFBEB"
                stroke="#F59E0B"
                strokeWidth="0.75"
              />
              <text
                x={svgW - padR - 45}
                y={Math.max(15, taktY - 8)}
                textAnchor="middle"
                className="fill-amber-800 text-[10px] font-semibold"
                style={{ fontFamily: 'IBM Plex Mono, monospace' }}
              >
                Takt {taktTimeSec}s
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Dynamic hover/focus tooltip */}
      {hovered && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-30 w-max max-w-[260px] rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-2 text-left text-white shadow-lg transition-opacity duration-150"
          style={tooltipPositionStyle}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-[10px] font-medium text-slate-300">
              {hovered.station.code}
            </span>
            {hoveredIsOver ? (
              <span className="text-[10px] font-medium text-red-300">Vượt Takt</span>
            ) : hoveredIsZero ? (
              <span className="text-[10px] text-slate-400">Chưa có định mức</span>
            ) : null}
          </div>
          <div className="mt-0.5 text-xs font-medium leading-snug text-white">
            {hovered.station.name}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-slate-200">
            <span>CT: {formatCycleTime(hoveredEffCt)}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>{hovered.station.operators} op</span>
            {hovered.station.operators > 1 && (
              <>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-slate-400">
                  Tổng {formatCycleTime(hovered.station.cycleTimeSec)}
                </span>
              </>
            )}
          </div>
          {onSelectStation && (
            <div className="mt-1 text-[10px] text-slate-400">
              Bấm để mở chi tiết trạm
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface CapabilityHistogramProps {
  samples: number[];
  lsl: number;
  usl: number;
  nominal: number;
  unit: string;
}

export function CapabilityHistogram({
  samples,
  lsl,
  usl,
  nominal,
  unit,
}: CapabilityHistogramProps) {
  const spc = calculateSpcMetrics(samples, lsl, usl);

  if (spc.count < 2) {
    return (
      <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
        Nhập tối thiểu 2 giá trị mẫu để vẽ biểu đồ năng lực quá trình.
      </div>
    );
  }

  const svgW = 540;
  const svgH = 220;
  const padL = 34;
  const padR = 20;
  const padT = 26;
  const padB = 34;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  const span = Math.max(usl - lsl, spc.stdDev * 6, 0.0001);
  const domainMin = Math.min(lsl, spc.min) - span * 0.14;
  const domainMax = Math.max(usl, spc.max) + span * 0.14;
  const xFor = (v: number) => padL + ((v - domainMin) / (domainMax - domainMin)) * chartW;

  const binCount = 10;
  const binWidth = (domainMax - domainMin) / binCount;
  const bins = Array.from({ length: binCount }, (_, idx) => {
    const start = domainMin + idx * binWidth;
    const end = start + binWidth;
    const count = samples.filter((s) =>
      idx === binCount - 1 ? s >= start && s <= end : s >= start && s < end
    ).length;
    return { start, end, count };
  });

  const maxBinCount = Math.max(...bins.map((b) => b.count), 1);

  // Gaussian curve points scaled to histogram peak
  const curvePoints: string[] = [];
  if (spc.stdDev > 0) {
    const steps = 60;
    const peakPdf = 1 / (spc.stdDev * Math.sqrt(2 * Math.PI));
    const curveMaxCount = spc.count * binWidth * peakPdf;
    const scaleY = maxBinCount / Math.max(maxBinCount, curveMaxCount);
    for (let i = 0; i <= steps; i++) {
      const val = domainMin + (i / steps) * (domainMax - domainMin);
      const z = (val - spc.mean) / spc.stdDev;
      const pdf = Math.exp(-0.5 * z * z) / (spc.stdDev * Math.sqrt(2 * Math.PI));
      const freq = spc.count * binWidth * pdf * scaleY;
      const cx = xFor(val);
      const cy = padT + chartH - (freq / maxBinCount) * chartH;
      curvePoints.push(`${i === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${cy.toFixed(1)}`);
    }
  }

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="h-auto w-full min-w-[380px]"
        role="img"
        aria-label="Biểu đồ Histogram và đường cong phân bố chuẩn SPC"
      >
        {/* Axis baseline */}
        <line
          x1={padL}
          y1={padT + chartH}
          x2={svgW - padR}
          y2={padT + chartH}
          stroke="#CBD5E1"
          strokeWidth="1"
        />

        {/* Histogram bars */}
        {bins.map((b, i) => {
          const bx = xFor(b.start) + 1;
          const bw = Math.max(2, xFor(b.end) - xFor(b.start) - 2);
          const bh = (b.count / maxBinCount) * chartH;
          const by = padT + chartH - bh;
          const isOosBin = b.end < lsl || b.start > usl;
          return (
            <rect
              key={i}
              x={bx}
              y={by}
              width={bw}
              height={bh}
              rx="2"
              fill={isOosBin ? '#FCA5A5' : '#BFDBFE'}
              stroke={isOosBin ? '#DC2626' : '#3B82F6'}
              strokeWidth="0.8"
            />
          );
        })}

        {/* Normal curve */}
        {curvePoints.length > 0 && (
          <path
            d={curvePoints.join(' ')}
            fill="none"
            stroke="#1E3A8A"
            strokeWidth="2"
          />
        )}

        {/* LSL line */}
        <g>
          <line x1={xFor(lsl)} y1={padT - 4} x2={xFor(lsl)} y2={padT + chartH} stroke="#DC2626" strokeWidth="1.5" strokeDasharray="4 3" />
          <text x={xFor(lsl)} y={padT - 8} textAnchor="middle" className="fill-red-700 text-[10px] font-semibold" style={{ fontFamily: 'IBM Plex Mono, monospace' }}>
            LSL {lsl}
          </text>
        </g>

        {/* Nominal line */}
        <g>
          <line x1={xFor(nominal)} y1={padT - 4} x2={xFor(nominal)} y2={padT + chartH} stroke="#15803D" strokeWidth="1.2" strokeDasharray="2 3" />
          <text x={xFor(nominal)} y={padT - 8} textAnchor="middle" className="fill-emerald-700 text-[10px] font-semibold" style={{ fontFamily: 'IBM Plex Mono, monospace' }}>
            Nom {nominal}
          </text>
        </g>

        {/* USL line */}
        <g>
          <line x1={xFor(usl)} y1={padT - 4} x2={xFor(usl)} y2={padT + chartH} stroke="#DC2626" strokeWidth="1.5" strokeDasharray="4 3" />
          <text x={xFor(usl)} y={padT - 8} textAnchor="middle" className="fill-red-700 text-[10px] font-semibold" style={{ fontFamily: 'IBM Plex Mono, monospace' }}>
            USL {usl}
          </text>
        </g>

        {/* X axis ticks */}
        <text x={padL} y={svgH - 12} textAnchor="start" className="fill-slate-500 text-[10px]" style={{ fontFamily: 'IBM Plex Mono, monospace' }}>
          {formatNumber(domainMin, 2)} {unit}
        </text>
        <text x={xFor(spc.mean)} y={svgH - 12} textAnchor="middle" className="fill-slate-800 text-[10px] font-semibold" style={{ fontFamily: 'IBM Plex Mono, monospace' }}>
          x̄ = {formatNumber(spc.mean, 3)}
        </text>
        <text x={svgW - padR} y={svgH - 12} textAnchor="end" className="fill-slate-500 text-[10px]" style={{ fontFamily: 'IBM Plex Mono, monospace' }}>
          {formatNumber(domainMax, 2)} {unit}
        </text>
      </svg>
    </div>
  );
}

interface RiskMatrixChartProps {
  items: PfmeaItem[];
}

export function RiskMatrixChart({ items }: RiskMatrixChartProps) {
  // 5x5 bucketed matrix: rows S (9-10, 7-8, 5-6, 3-4, 1-2), cols O (1-2, 3-4, 5-6, 7-8, 9-10)
  const sBuckets = [
    { label: '9–10', min: 9, max: 10 },
    { label: '7–8', min: 7, max: 8 },
    { label: '5–6', min: 5, max: 6 },
    { label: '3–4', min: 3, max: 4 },
    { label: '1–2', min: 1, max: 2 },
  ];
  const oBuckets = [
    { label: '1–2', min: 1, max: 2 },
    { label: '3–4', min: 3, max: 4 },
    { label: '5–6', min: 5, max: 6 },
    { label: '7–8', min: 7, max: 8 },
    { label: '9–10', min: 9, max: 10 },
  ];

  const getCellColor = (sMin: number, oMin: number) => {
    const score = sMin * oMin;
    if (score >= 35) return 'bg-red-100 text-red-900 border-red-200';
    if (score >= 15) return 'bg-amber-50 text-amber-900 border-amber-200';
    return 'bg-emerald-50/70 text-emerald-900 border-emerald-200/80';
  };

  return (
    <div>
      <div className="grid grid-cols-6 gap-1 text-center text-[11px]">
        <div className="flex items-end justify-center pb-1 text-[10px] font-medium text-slate-500">
          S \ O
        </div>
        {oBuckets.map((ob) => (
          <div key={ob.label} className="pb-1 font-mono text-[10px] text-slate-500">
            {ob.label}
          </div>
        ))}
        {sBuckets.map((sb) => (
          <React.Fragment key={sb.label}>
            <div className="flex items-center justify-center font-mono text-[10px] text-slate-500">
              {sb.label}
            </div>
            {oBuckets.map((ob) => {
              const count = items.filter(
                (fm) =>
                  fm.severity >= sb.min &&
                  fm.severity <= sb.max &&
                  fm.occurrence >= ob.min &&
                  fm.occurrence <= ob.max
              ).length;
              return (
                <div
                  key={`${sb.label}-${ob.label}`}
                  className={`flex h-9 items-center justify-center rounded border font-mono text-xs tabular-nums ${getCellColor(
                    sb.min,
                    ob.min
                  )} ${count > 0 ? 'font-semibold' : 'opacity-65'}`}
                >
                  {count > 0 ? count : ''}
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        Phân bố các chế độ lỗi theo Mức nghiêm trọng (S) và Tần suất xảy ra (O).
      </p>
    </div>
  );
}

interface StationComparisonChartProps {
  stations: ProcessStation[];
  taktTimeSec: number;
  selectedStationId: string | null;
  onSelectStation: (stationId: string) => void;
}

export function StationComparisonChart({
  stations,
  taktTimeSec,
  selectedStationId,
  onSelectStation,
}: StationComparisonChartProps) {
  if (stations.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-slate-500">
        Chưa có công đoạn nào để đối chiếu.
      </div>
    );
  }

  const rows = stations.map((st) => {
    const sum = calculateWorkElementSummary(st);
    const hasElements = sum.count > 0;
    const baseline = hasElements ? sum.standardTotal : st.cycleTimeSec;
    const actual = hasElements ? sum.actualTotal : st.cycleTimeSec;
    return { station: st, baseline, actual, hasElements, norm: st.cycleTimeSec };
  });

  const maxVal = Math.max(
    taktTimeSec * 1.12,
    ...rows.flatMap((r) => [r.baseline, r.actual, r.norm]),
    10
  );

  const svgW = Math.max(620, stations.length * 140);
  const svgH = 250;
  const padL = 48;
  const padR = 24;
  const padT = 28;
  const padB = 54;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;
  const slotW = chartW / stations.length;
  const barW = Math.min(34, slotW * 0.28);
  const gap = 6;

  const yFor = (val: number) => padT + chartH - (val / maxVal) * chartH;
  const taktY = yFor(taktTimeSec);
  const ticks = Array.from({ length: 5 }, (_, i) => (maxVal / 4) * i);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="h-auto w-full min-w-[460px]"
        role="img"
        aria-label="Biểu đồ đối chiếu Cycle Time gốc và thực tế theo từng công đoạn"
      >
        {ticks.map((t, i) => {
          const y = yFor(t);
          return (
            <g key={i}>
              <line
                x1={padL}
                y1={y}
                x2={svgW - padR}
                y2={y}
                stroke="#E5E7EB"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[10px]"
                style={{ fontFamily: 'IBM Plex Mono, monospace' }}
              >
                {Math.round(t)}s
              </text>
            </g>
          );
        })}

        {rows.map((row, idx) => {
          const isSelected = row.station.id === selectedStationId;
          const groupCenter = padL + idx * slotW + slotW / 2;
          const xBase = groupCenter - barW - gap / 2;
          const xAct = groupCenter + gap / 2;
          const yBase = yFor(row.baseline);
          const yAct = yFor(row.actual);
          const hBase = Math.max(2, padT + chartH - yBase);
          const hAct = Math.max(2, padT + chartH - yAct);

          const isImproved = row.hasElements && row.actual < row.baseline;
          const isRegressed = row.hasElements && row.actual > row.baseline;
          const isOverTakt = taktTimeSec > 0 && row.actual > taktTimeSec;
          const actColor = !row.hasElements
            ? '#93C5FD'
            : isOverTakt || isRegressed
            ? '#DC2626'
            : isImproved
            ? '#059669'
            : '#1D4ED8';

          return (
            <g
              key={row.station.id}
              onClick={() => onSelectStation(row.station.id)}
              className="cursor-pointer"
            >
              {isSelected && (
                <rect
                  x={padL + idx * slotW + 8}
                  y={padT - 8}
                  width={slotW - 16}
                  height={chartH + 54}
                  rx="8"
                  fill="#EFF6FF"
                  stroke="#BFDBFE"
                  strokeWidth="1"
                />
              )}

              {/* Baseline / Norm bar */}
              <rect
                x={xBase}
                y={yBase}
                width={barW}
                height={hBase}
                rx="3"
                fill="#CBD5E1"
              />
              <text
                x={xBase + barW / 2}
                y={yBase - 5}
                textAnchor="middle"
                className="fill-slate-600 text-[10px]"
                style={{ fontFamily: 'IBM Plex Mono, monospace' }}
              >
                {formatCycleTime(row.baseline)}
              </text>

              {/* Actual / Σ operations bar */}
              <rect
                x={xAct}
                y={yAct}
                width={barW}
                height={hAct}
                rx="3"
                fill={actColor}
                opacity={row.hasElements ? 0.92 : 0.7}
              />
              <text
                x={xAct + barW / 2}
                y={yAct - 5}
                textAnchor="middle"
                className={`text-[10px] font-semibold ${
                  !row.hasElements
                    ? 'fill-slate-500'
                    : isOverTakt || isRegressed
                    ? 'fill-red-700'
                    : isImproved
                    ? 'fill-emerald-700'
                    : 'fill-blue-800'
                }`}
                style={{ fontFamily: 'IBM Plex Mono, monospace' }}
              >
                {row.hasElements ? formatCycleTime(row.actual) : '—'}
              </text>

              <text
                x={groupCenter}
                y={svgH - 28}
                textAnchor="middle"
                className={`text-[11px] font-semibold ${
                  isSelected ? 'fill-blue-800' : 'fill-slate-900'
                }`}
                style={{ fontFamily: 'IBM Plex Mono, monospace' }}
              >
                {row.station.code}
              </text>
              <text
                x={groupCenter}
                y={svgH - 13}
                textAnchor="middle"
                className="fill-slate-500 text-[10px]"
              >
                {row.station.keyOutputs || row.station.type}
              </text>
            </g>
          );
        })}

        {taktTimeSec > 0 && (
          <g>
            <line
              x1={padL}
              y1={taktY}
              x2={svgW - padR}
              y2={taktY}
              stroke="#B45309"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
            <rect
              x={svgW - padR - 86}
              y={Math.max(4, taktY - 19)}
              width={84}
              height={16}
              rx="3"
              fill="#FFFBEB"
              stroke="#F59E0B"
              strokeWidth="0.75"
            />
            <text
              x={svgW - padR - 44}
              y={Math.max(15, taktY - 8)}
              textAnchor="middle"
              className="fill-amber-800 text-[10px] font-semibold"
              style={{ fontFamily: 'IBM Plex Mono, monospace' }}
            >
              Takt {taktTimeSec}s
            </text>
          </g>
        )}
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-slate-300" />
          Mốc gốc / Norm
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
          Giảm thời gian
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-blue-700" />
          Giữ nguyên
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-red-600" />
          Tăng / vượt Takt
        </span>
      </div>
    </div>
  );
}

interface WorkElementCompareChartProps {
  elements: WorkElement[];
}

export function WorkElementCompareChart({ elements }: WorkElementCompareChartProps) {
  if (elements.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-xs text-slate-500">
        Thêm thao tác đầu tiên ở bảng bên dưới để biểu đồ đối chiếu gốc / sau sửa hiển thị tự động.
      </div>
    );
  }

  const maxVal = Math.max(
    ...elements.flatMap((el) => [el.standardSec, el.actualSec]),
    1
  );

  return (
    <div className="space-y-3">
      {elements.map((el) => {
        const stdPct = Math.min(100, (el.standardSec / maxVal) * 100);
        const actPct = Math.min(100, (el.actualSec / maxVal) * 100);
        const delta = Number((el.actualSec - el.standardSec).toFixed(2));
        const deltaColor =
          delta < 0
            ? 'text-emerald-700'
            : delta > 0
            ? 'text-red-700'
            : 'text-slate-500';
        const barColor =
          delta < 0 ? 'bg-emerald-600' : delta > 0 ? 'bg-red-600' : 'bg-blue-700';

        return (
          <div key={el.id} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <div className="min-w-0 truncate font-medium text-slate-800">
                <span className="mr-1.5 font-mono text-[11px] text-slate-400">
                  #{el.seq}
                </span>
                {el.name}
                <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                  ({el.category})
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
                <span className="text-slate-500">{formatCycleTime(el.standardSec)}</span>
                <span aria-hidden="true" className="text-slate-300">
                  →
                </span>
                <span className="font-semibold text-slate-900">
                  {formatCycleTime(el.actualSec)}
                </span>
                <span className={`w-14 text-right font-semibold ${deltaColor}`}>
                  {delta > 0 ? `+${delta}s` : `${delta}s`}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-slate-300 transition-[width] duration-200"
                  style={{ width: `${Math.max(el.standardSec > 0 ? 1.5 : 0, stdPct)}%` }}
                  title={`Trước sửa: ${formatCycleTime(el.standardSec)}`}
                />
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-[width] duration-200 ${barColor}`}
                  style={{ width: `${Math.max(el.actualSec > 0 ? 1.5 : 0, actPct)}%` }}
                  title={`Sau sửa: ${formatCycleTime(el.actualSec)}`}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
