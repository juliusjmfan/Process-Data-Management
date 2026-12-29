import React from 'react';
import { NpiProject, ProcessStation } from '../types/npi';
import {
  calculateActionPriority,
  calculateRpn,
  calculateSpcMetrics,
  calculateWorkElementSummary,
  formatNumber,
} from '../utils/processMath';
import { formatCycleTime } from '../utils/normingCsv';
import { Drawer } from './Modal';

interface StationDrawerProps {
  project: NpiProject;
  station: ProcessStation | null;
  onClose: () => void;
  onOpenTimeStudy?: () => void;
}

export function StationDrawer({ project, station, onClose, onOpenTimeStudy }: StationDrawerProps) {
  if (!station) return null;

  const effCt = station.cycleTimeSec / Math.max(1, station.operators);
  const isBottleneck = effCt > project.taktTimeSec;
  const workSum = calculateWorkElementSummary(station);
  const linkedPfmea = project.pfmea.filter((f) => f.stationId === station.id);
  const linkedCtqs = project.controlPlan.filter((c) => c.stationId === station.id);
  const linkedFixtures = project.fixtures.filter((fx) => fx.stationId === station.id);
  const linkedIssues = project.issues.filter((iss) => iss.stationId === station.id);

  return (
    <Drawer
      open={!!station}
      onClose={onClose}
      title={`${station.code} · ${station.name}`}
      subtitle={`${station.type} · ${station.equipment || 'Chưa khai báo thiết bị'}`}
      widthClass="max-w-xl"
    >
      <div className="space-y-6">
        {/* Key metrics */}
        <section className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
          <div>
            <div className="text-[11px] text-slate-500">CT hiệu dụng</div>
            <div
              className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
                isBottleneck ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {formatCycleTime(effCt)}
            </div>
            <div className="text-[10px] text-slate-500">
              {isBottleneck ? `Vượt Takt ${project.taktTimeSec}s` : `Takt ${project.taktTimeSec}s`}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Nhân sự / Setup</div>
            <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {station.operators} op
            </div>
            <div className="font-mono text-[10px] text-slate-500">
              {station.setupTimeMin} phút setup
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">FPY thực tế</div>
            <div
              className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
                station.fpyActual >= station.fpyTarget ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {station.fpyActual.toFixed(1)}%
            </div>
            <div className="font-mono text-[10px] text-slate-500">
              Mục tiêu {station.fpyTarget.toFixed(1)}%
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Scrap / WIP</div>
            <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {station.scrapRate.toFixed(2)}%
            </div>
            <div className="font-mono text-[10px] text-slate-500">
              WIP max {station.wipLimit}
            </div>
          </div>
        </section>

        {/* I/O & WI */}
        <section className="space-y-3 border-t border-slate-100 pt-4 text-xs">
          <h3 className="text-xs font-semibold text-slate-900">Đầu vào / Đầu ra & Tài liệu WI</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="text-slate-500">Đầu vào chính (Inputs)</div>
              <p className="mt-0.5 text-slate-800">{station.keyInputs || '—'}</p>
            </div>
            <div>
              <div className="text-slate-500">Đầu ra kiểm soát (Outputs)</div>
              <p className="mt-0.5 text-slate-800">{station.keyOutputs || '—'}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 text-slate-600">
            <span>Hướng dẫn công việc:</span>
            <span className="font-mono font-semibold text-slate-900">
              {station.wiRef ? `${station.wiRef} (${station.wiRev})` : 'Chưa gán'}
            </span>
          </div>
          {station.notes && (
            <div className="rounded-md border border-amber-200 bg-amber-50/60 px-3 py-2 text-amber-900">
              {station.notes}
            </div>
          )}
        </section>

        {/* Work Elements / Time Study Summary */}
        <section className="border-t border-slate-100 pt-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900">
              Phân rã thao tác ({workSum.count})
            </h3>
            {onOpenTimeStudy && (
              <button
                type="button"
                onClick={onOpenTimeStudy}
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
              >
                Mở bảng sửa thao tác
              </button>
            )}
          </div>
          {workSum.count === 0 ? (
            <p className="mt-1.5 text-slate-500">
              Chưa nhập chi tiết thao tác cho công đoạn này.
            </p>
          ) : (
            <div className="mt-2 grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 font-mono tabular-nums">
              <div>
                <div className="font-sans text-[10px] text-slate-500">Mốc gốc</div>
                <div className="font-semibold text-slate-700">
                  {formatCycleTime(workSum.standardTotal)}
                </div>
              </div>
              <div>
                <div className="font-sans text-[10px] text-slate-500">Sau sửa</div>
                <div className="font-semibold text-slate-900">
                  {formatCycleTime(workSum.actualTotal)}
                </div>
              </div>
              <div>
                <div className="font-sans text-[10px] text-slate-500">Chênh lệch Δ</div>
                <div
                  className={`font-semibold ${
                    workSum.deltaSec < 0
                      ? 'text-emerald-700'
                      : workSum.deltaSec > 0
                      ? 'text-red-700'
                      : 'text-slate-600'
                  }`}
                >
                  {workSum.deltaSec > 0 ? `+${workSum.deltaSec}s` : `${workSum.deltaSec}s`}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Linked CTQ / Control Plan */}
        <section className="border-t border-slate-100 pt-4">
          <h3 className="text-xs font-semibold text-slate-900">
            Đặc tính kiểm soát / CTQ ({linkedCtqs.length})
          </h3>
          {linkedCtqs.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">Chưa gắn thông số CTQ nào.</p>
          ) : (
            <div className="mt-2 divide-y divide-slate-100">
              {linkedCtqs.map((cp) => {
                const spc = calculateSpcMetrics(cp.samples, cp.lsl, cp.usl);
                return (
                  <div key={cp.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                    <div>
                      <div className="font-medium text-slate-900">
                        <span className="font-mono font-semibold">{cp.charCode}</span> ·{' '}
                        {cp.characteristic}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {cp.lsl} / {cp.nominal} / {cp.usl} {cp.unit} · {cp.gauge}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div
                        className={`font-mono font-semibold tabular-nums ${
                          spc.cpk === null
                            ? 'text-slate-400'
                            : spc.cpk >= 1.33
                            ? 'text-emerald-700'
                            : spc.cpk >= 1.0
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        Cpk {formatNumber(spc.cpk, 2)}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500">n = {spc.count}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Linked PFMEA */}
        <section className="border-t border-slate-100 pt-4">
          <h3 className="text-xs font-semibold text-slate-900">
            Rủi ro PFMEA ({linkedPfmea.length})
          </h3>
          {linkedPfmea.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">Chưa ghi nhận chế độ lỗi tại trạm này.</p>
          ) : (
            <div className="mt-2 divide-y divide-slate-100">
              {linkedPfmea.map((fm) => {
                const rpn = calculateRpn(fm.severity, fm.occurrence, fm.detection);
                const ap = calculateActionPriority(fm.severity, fm.occurrence, fm.detection);
                return (
                  <div key={fm.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                    <div>
                      <div className="font-medium text-slate-900">{fm.failureMode}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {fm.potentialCause}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono">
                      <div
                        className={`font-semibold ${
                          ap === 'H' ? 'text-red-700' : ap === 'M' ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        RPN {rpn} · AP {ap}
                      </div>
                      <div className="text-[10px] text-slate-500">{fm.status}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Linked Fixtures */}
        <section className="border-t border-slate-100 pt-4">
          <h3 className="text-xs font-semibold text-slate-900">
            Jig / Fixture tại trạm ({linkedFixtures.length})
          </h3>
          {linkedFixtures.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">Chưa khai báo đồ gá riêng.</p>
          ) : (
            <div className="mt-2 divide-y divide-slate-100">
              {linkedFixtures.map((fx) => (
                <div key={fx.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                  <div>
                    <span className="font-mono font-semibold text-slate-900">{fx.code}</span> ·{' '}
                    <span className="text-slate-700">{fx.name}</span>
                  </div>
                  <div className="shrink-0 font-mono text-[11px] text-slate-600">
                    {fx.qtyAvailable}/{fx.qtyRequired} · {fx.status}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Linked Issues */}
        {linkedIssues.length > 0 && (
          <section className="border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold text-slate-900">
              Vấn đề build đang liên quan ({linkedIssues.length})
            </h3>
            <div className="mt-2 divide-y divide-slate-100">
              {linkedIssues.map((iss) => (
                <div key={iss.id} className="py-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-slate-900">{iss.code}</span>
                    <span
                      className={`font-medium ${
                        iss.severity === 'Critical' ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      {iss.severity} · {iss.status}
                    </span>
                  </div>
                  <div className="mt-0.5 text-slate-700">{iss.title}</div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </Drawer>
  );
}
