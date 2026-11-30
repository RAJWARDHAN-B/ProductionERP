import React from 'react';
import { BarChart2, X } from 'lucide-react';

const normalizeReasons = (reasonsObj) => {
    if (!reasonsObj) return [];
    return Object.entries(reasonsObj).map(([k, v]) => {
        if (v.type) return { name: k, reject: v.type === 'reject' ? v.count : 0, rework: v.type === 'rework' ? v.count : 0 };
        return { name: k, reject: v.reject || 0, rework: v.rework || 0 };
    });
};

export default function QualityEntryTab({
    qcForm,
    qcDate, setQcDate,
    qcShift, setQcShift,
    qcPartNo, setQcPartNo,
    qcStepIndex, setQcStepIndex,
    qcOkQty, setQcOkQty,
    qcReasonCounts, setQcReasonCounts,
    qcSubmitting,
    qcMsg,
    partsWithQuality,
    qcSelectedOps,
    qcCurrentStep,
    qcAvailable,
    openQcForm,
    handleQcSubmit,
    qualityReports,
    selectedQcRecord, setSelectedQcRecord
}) {
    // Compute totals for summary bar
    const getTotals = () => {
        const reasons = qcCurrentStep?.reasons || [];
        let totalRej = 0, totalRew = 0;
        reasons.forEach(r => {
            const counts = qcReasonCounts[r.name] || { reject: 0, rework: 0 };
            totalRej += parseInt(counts.reject) || 0;
            totalRew += parseInt(counts.rework) || 0;
        });
        return { totalRej, totalRew, okQty: parseInt(qcOkQty) || 0 };
    };

    const { totalRej, totalRew, okQty } = getTotals();
    const totalOut = okQty + totalRej + totalRew;

    return (
        /* Full-height split layout — must fill the parent <main> */
        <div className="flex flex-col md:flex-row h-full overflow-hidden">

            {/* ── LEFT PANEL: Recent Records Table ── */}
            <div className="flex-1 flex flex-col min-w-0 border-r border-slate-200 bg-white overflow-hidden">
                {/* Panel header */}
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
                    <div>
                        <h1 className="text-[17px] font-bold text-slate-800 leading-tight">Recent QC Records</h1>
                        <p className="text-[11px] text-slate-500 mt-0.5">View and manage latest inspection entries.</p>
                    </div>
                </div>

                {/* Scrollable table */}
                <div className="flex-1 overflow-y-auto overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[560px]">
                        <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-200">
                            <tr>
                                {['DATE', 'SHIFT', 'PART', 'STEP', 'OK', 'REJ', 'REW', 'BREAKDOWN'].map(h => (
                                    <th key={h} className={`px-3 py-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap ${['OK','REJ','REW'].includes(h) ? 'text-right' : ''}`}>{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-[12px] text-slate-700">
                            {qualityReports.length === 0 && (
                                <tr>
                                    <td colSpan="8" className="px-4 py-10 text-center text-slate-400 text-sm">No QC records yet.</td>
                                </tr>
                            )}
                            {qualityReports.slice(0, 80).map(r => {
                                const normReasons = normalizeReasons(r.rejection_reasons);
                                const hasReasons = normReasons.some(v => v.reject > 0 || v.rework > 0);
                                const rejectReasons = normReasons.filter(v => v.reject > 0).map(v => [v.name, { count: v.reject }]);
                                const reworkReasons = normReasons.filter(v => v.rework > 0).map(v => [v.name, { count: v.rework }]);
                                return (
                                    <tr
                                        key={r.id}
                                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                                        onClick={() => setSelectedQcRecord({ record: r, focus: 'all' })}
                                    >
                                        <td className="px-3 py-1.5 whitespace-nowrap text-slate-600">{r.date}</td>
                                        <td className="px-3 py-1.5 whitespace-nowrap text-slate-400">{r.shift || '—'}</td>
                                        <td className="px-3 py-1.5 font-semibold whitespace-nowrap text-slate-800">{r.part_no}</td>
                                        <td className="px-3 py-1.5 whitespace-nowrap text-slate-500">{r.operation_type}</td>
                                        <td className="px-3 py-1.5 text-right font-semibold text-green-700">{r.prod_qty}</td>
                                        <td className="px-3 py-1.5 text-right">
                                            <span className={`font-semibold ${(r.rejection_qty || 0) > 0 ? 'text-red-600' : 'text-slate-400'}`}>{r.rejection_qty || 0}</span>
                                        </td>
                                        <td className="px-3 py-1.5 text-right">
                                            <span className={`font-semibold ${(r.rework_qty || 0) > 0 ? 'text-amber-600' : 'text-slate-400'}`}>{r.rework_qty || 0}</span>
                                        </td>
                                        <td className="px-3 py-1.5">
                                            {hasReasons ? (
                                                <div className="flex flex-wrap gap-1">
                                                    {rejectReasons.slice(0, 2).map(([k, v]) => (
                                                        <span key={k} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-medium leading-none whitespace-nowrap">
                                                            ✗ {k}: {v.count}
                                                        </span>
                                                    ))}
                                                    {reworkReasons.slice(0, 2).map(([k, v]) => (
                                                        <span key={k} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[10px] font-medium leading-none whitespace-nowrap">
                                                            ↺ {k}: {v.count}
                                                        </span>
                                                    ))}
                                                    {(rejectReasons.length + reworkReasons.length) > 4 && (
                                                        <span className="text-[10px] text-slate-500 font-semibold">+{(rejectReasons.length + reworkReasons.length) - 4} more</span>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-slate-300 text-[10px]">—</span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* ── RIGHT PANEL: Entry Form ── */}
            <div className="w-full md:w-[360px] lg:w-[420px] shrink-0 flex flex-col bg-slate-50 border-l border-slate-200 overflow-hidden">

                {/* Panel header */}
                <div className="px-4 py-2.5 border-b border-slate-200 bg-white flex items-center gap-2 shrink-0">
                    <svg className="w-4 h-4 text-rose-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>
                    <h3 className="text-[12px] font-bold text-slate-700 uppercase tracking-wider">New QC Entry</h3>
                </div>

                {/* Scrollable form body */}
                <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">

                    {/* ── Controls Group ── */}
                    <div className="flex flex-col gap-3 border-b border-slate-200 pb-4">

                        {/* Date + Shift */}
                        <div className="flex gap-3">
                            <div className="flex-1 flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">DATE</label>
                                <input
                                    type="date"
                                    value={qcDate}
                                    onChange={e => setQcDate(e.target.value)}
                                    className="w-full h-8 px-2 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:border-slate-600 focus:ring-1 focus:ring-slate-400 outline-none"
                                />
                            </div>
                            <div className="flex-1 flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">SHIFT</label>
                                <div className="relative">
                                    <select
                                        value={qcShift}
                                        onChange={e => setQcShift(e.target.value)}
                                        className="w-full h-8 pl-2 pr-6 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[12px] appearance-none focus:border-slate-600 focus:ring-1 focus:ring-slate-400 outline-none"
                                    >
                                        <option value="1st">1st (Day)</option>
                                        <option value="2nd">2nd (Night)</option>
                                    </select>
                                    <svg className="absolute right-2 top-2 w-3.5 h-3.5 text-slate-400 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="6 9 12 15 18 9"/></svg>
                                </div>
                            </div>
                        </div>

                        {/* Part Number */}
                        <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">PART NUMBER</label>
                            <div className="relative">
                                <select
                                    value={qcPartNo}
                                    onChange={e => {
                                        const p = e.target.value;
                                        if (p) openQcForm(p, 0);
                                        else { setQcPartNo(''); openQcForm('', 0); }
                                    }}
                                    className="w-full h-8 pl-2 pr-6 py-1 bg-white border border-slate-300 rounded text-slate-800 font-mono text-[12px] appearance-none focus:border-slate-600 focus:ring-1 focus:ring-slate-400 outline-none"
                                >
                                    <option value="">— Select Part —</option>
                                    {partsWithQuality.map(p => <option key={p.id} value={p.part_no}>{p.part_no}</option>)}
                                </select>
                                <svg className="absolute right-2 top-2 w-3.5 h-3.5 text-slate-400 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="6 9 12 15 18 9"/></svg>
                            </div>
                        </div>

                        {/* Quality Step */}
                        {qcPartNo && qcSelectedOps.length > 0 && (
                            <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">QUALITY STEP</label>
                                <div className="relative">
                                    <select
                                        value={qcStepIndex}
                                        onChange={e => openQcForm(qcPartNo, Number(e.target.value))}
                                        className="w-full h-8 pl-2 pr-6 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[12px] appearance-none focus:border-slate-600 focus:ring-1 focus:ring-slate-400 outline-none"
                                    >
                                        {qcSelectedOps.map((op, i) => <option key={i} value={i}>{op.stepName}</option>)}
                                    </select>
                                    <svg className="absolute right-2 top-2 w-3.5 h-3.5 text-slate-400 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="6 9 12 15 18 9"/></svg>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* ── Availability Banner ── */}
                    {qcPartNo && qcCurrentStep ? (
                        <div className={`flex items-center gap-2 px-3 py-2 rounded border text-[11px] ${qcAvailable > 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-100 border-slate-200 text-slate-500'}`}>
                            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                            <p className="leading-tight">
                                <strong>{qcAvailable} pcs</strong> available for <strong>{qcCurrentStep.stepName}</strong>.
                                {qcAvailable === 0 && <span className="ml-1 text-slate-400">No pending items.</span>}
                            </p>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2 px-3 py-2 rounded border border-slate-200 bg-slate-100 text-[11px] text-slate-400">
                            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 12l2 2 4-4"/><rect x="3" y="3" width="18" height="18" rx="2"/></svg>
                            <p>Select a part and quality step to enter results.</p>
                        </div>
                    )}

                    {/* ── Data Entry Card ── */}
                    {qcPartNo && qcCurrentStep && qcForm && (
                        <div className="border border-slate-200 rounded overflow-hidden flex flex-col">
                            {/* Card header */}
                            <div className="bg-slate-800 px-3 py-2 flex items-center border-b border-slate-700">
                                <h4 className="text-[11px] font-bold text-white uppercase tracking-wider">
                                    Results: {qcPartNo} — {qcCurrentStep.stepName}
                                </h4>
                            </div>

                            <div className="p-3 bg-white flex flex-col gap-4">
                                {/* OK Qty */}
                                <div className="flex flex-col gap-1">
                                    <label className="text-[10px] font-bold text-green-700 uppercase flex items-center gap-1">
                                        <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                                        OK QTY
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={qcOkQty}
                                        onChange={e => setQcOkQty(e.target.value)}
                                        placeholder="0"
                                        className="w-full h-10 px-3 py-1 bg-slate-50 border border-slate-200 rounded text-slate-800 text-xl font-bold focus:border-green-500 focus:ring-1 focus:ring-green-500 outline-none transition-colors"
                                    />
                                </div>

                                {/* Defects */}
                                {qcCurrentStep.reasons && qcCurrentStep.reasons.length > 0 && (
                                    <div className="flex flex-col gap-2">
                                        <label className="text-[10px] font-bold text-slate-500 uppercase block border-b border-slate-200 pb-1 tracking-wider">
                                            DEFECTS / REWORK
                                        </label>
                                        <div className="flex flex-col gap-2">
                                            {qcCurrentStep.reasons.map((r, rIdx) => {
                                                const counts = qcReasonCounts[r.name] || { reject: 0, rework: 0 };
                                                return (
                                                    <div key={rIdx} className="border border-slate-200 rounded p-2 bg-slate-50">
                                                        <h5 className="text-[10px] font-bold text-slate-700 uppercase tracking-wide mb-2">{r.name}</h5>
                                                        <div className="flex gap-2">
                                                            <div className="flex-1 flex flex-col gap-1">
                                                                <label className="text-[9px] font-bold text-red-600 uppercase">REJECT</label>
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    value={counts.reject === 0 ? '' : counts.reject}
                                                                    onChange={e => setQcReasonCounts(prev => ({ ...prev, [r.name]: { ...(prev[r.name] || { reject: 0, rework: 0 }), reject: e.target.value } }))}
                                                                    placeholder="0"
                                                                    className="w-full h-8 px-2 bg-white border border-red-200 rounded text-red-700 text-[13px] font-semibold focus:border-red-500 focus:ring-1 focus:ring-red-400 outline-none"
                                                                />
                                                            </div>
                                                            <div className="flex-1 flex flex-col gap-1">
                                                                <label className="text-[9px] font-bold text-amber-600 uppercase">REWORK</label>
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    value={counts.rework === 0 ? '' : counts.rework}
                                                                    onChange={e => setQcReasonCounts(prev => ({ ...prev, [r.name]: { ...(prev[r.name] || { reject: 0, rework: 0 }), rework: e.target.value } }))}
                                                                    placeholder="0"
                                                                    className="w-full h-8 px-2 bg-white border border-amber-200 rounded text-amber-700 text-[13px] font-semibold focus:border-amber-500 focus:ring-1 focus:ring-amber-400 outline-none"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {/* Live Summary */}
                                {totalOut > 0 && (
                                    <div className="flex flex-wrap gap-2 text-[11px] font-semibold bg-slate-50 border border-slate-200 px-3 py-2 rounded">
                                        <span className="text-green-700">OK: <strong>{okQty}</strong></span>
                                        <span className="text-slate-300">|</span>
                                        <span className="text-red-600">Rej: <strong>{totalRej}</strong></span>
                                        <span className="text-slate-300">|</span>
                                        <span className="text-amber-600">Rew: <strong>{totalRew}</strong></span>
                                        <span className="text-slate-300">|</span>
                                        <span className="text-slate-600">Total: <strong>{totalOut}</strong></span>
                                        {totalOut > qcAvailable && (
                                            <span className="text-red-600 flex items-center gap-1">
                                                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                                                Exceeds available!
                                            </span>
                                        )}
                                    </div>
                                )}

                                {qcMsg && <p className="text-red-600 text-[11px] font-semibold">{qcMsg}</p>}
                            </div>
                        </div>
                    )}
                </div>

                {/* ── Sticky Save Button ── */}
                <div className="shrink-0 p-3 border-t border-slate-200 bg-white">
                    <button
                        onClick={handleQcSubmit}
                        disabled={qcSubmitting || !qcForm}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded text-[12px] font-bold transition-colors"
                    >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                        {qcSubmitting ? 'Saving...' : 'Save Entry'}
                    </button>
                </div>
            </div>

            {/* ── Detail Modal ── */}
            {selectedQcRecord && (() => {
                const { record: r, focus } = selectedQcRecord;
                const normReasons = normalizeReasons(r.rejection_reasons);
                const rejectReasons = normReasons.filter(v => v.reject > 0).map(v => [v.name, { count: v.reject }]);
                const reworkReasons = normReasons.filter(v => v.rework > 0).map(v => [v.name, { count: v.rework }]);
                const allReasons = [...rejectReasons, ...reworkReasons];
                const totalRej = rejectReasons.reduce((s, [, v]) => s + v.count, 0);
                const totalRew = reworkReasons.reduce((s, [, v]) => s + v.count, 0);
                return (
                    <div
                        className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
                        onClick={() => setSelectedQcRecord(null)}
                    >
                        <div
                            className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
                            onClick={e => e.stopPropagation()}
                        >
                            {/* Modal header */}
                            <div className="bg-slate-900 px-5 py-4 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <BarChart2 size={18} className="text-rose-400" />
                                    <div>
                                        <p className="font-bold text-white text-sm">{r.part_no} — {r.operation_type}</p>
                                        <p className="text-[11px] text-slate-400">{r.date} · Shift {r.shift || '—'}</p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setSelectedQcRecord(null)}
                                    className="text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded p-1.5 transition-colors"
                                >
                                    <X size={14} />
                                </button>
                            </div>

                            {/* Summary row */}
                            <div className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200 bg-slate-50">
                                <div className="px-4 py-3 text-center">
                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">OK / Accepted</p>
                                    <p className="text-2xl font-black text-green-600 mt-0.5">{r.prod_qty}</p>
                                </div>
                                <div className={`px-4 py-3 text-center ${focus === 'reject' ? 'bg-red-50' : ''}`}>
                                    <p className="text-[10px] font-bold text-red-500 uppercase tracking-widest">Total Rejected</p>
                                    <p className="text-2xl font-black text-red-600 mt-0.5">{r.rejection_qty || 0}</p>
                                </div>
                                <div className={`px-4 py-3 text-center ${focus === 'rework' ? 'bg-amber-50' : ''}`}>
                                    <p className="text-[10px] font-bold text-amber-500 uppercase tracking-widest">Total Rework</p>
                                    <p className="text-2xl font-black text-amber-600 mt-0.5">{r.rework_qty || 0}</p>
                                </div>
                            </div>

                            {/* Breakdown */}
                            <div className="p-5 space-y-4 max-h-[55vh] overflow-y-auto">
                                {reworkReasons.length > 0 && (
                                    <div>
                                        <div className="flex items-center gap-2 mb-2">
                                            <span className="w-1.5 h-4 rounded bg-amber-400 inline-block"></span>
                                            <h3 className="font-bold text-xs text-amber-700 uppercase tracking-widest">Rework Breakdown</h3>
                                            <span className="ml-auto text-[10px] font-bold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">{totalRew} total</span>
                                        </div>
                                        <div className="space-y-1.5">
                                            {reworkReasons.map(([name, v]) => {
                                                const pct = totalRew > 0 ? Math.round((v.count / totalRew) * 100) : 0;
                                                return (
                                                    <div key={name} className="bg-amber-50 border border-amber-100 rounded p-2.5">
                                                        <div className="flex items-center justify-between mb-1">
                                                            <span className="text-[12px] font-semibold text-amber-900 flex items-center gap-1.5"><span className="text-amber-500">↺</span> {name}</span>
                                                            <span className="font-black text-amber-700 text-sm">{v.count} <span className="text-[10px] font-normal text-amber-400">pcs</span></span>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <div className="flex-1 bg-amber-200/40 rounded-full h-1.5">
                                                                <div className="bg-amber-500 h-1.5 rounded-full" style={{ width: `${pct}%` }} />
                                                            </div>
                                                            <span className="text-[10px] font-bold text-amber-600 w-8 text-right">{pct}%</span>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                                {rejectReasons.length > 0 && (
                                    <div>
                                        <div className="flex items-center gap-2 mb-2">
                                            <span className="w-1.5 h-4 rounded bg-red-400 inline-block"></span>
                                            <h3 className="font-bold text-xs text-red-700 uppercase tracking-widest">Rejection Breakdown</h3>
                                            <span className="ml-auto text-[10px] font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">{totalRej} total</span>
                                        </div>
                                        <div className="space-y-1.5">
                                            {rejectReasons.map(([name, v]) => {
                                                const pct = totalRej > 0 ? Math.round((v.count / totalRej) * 100) : 0;
                                                return (
                                                    <div key={name} className="bg-red-50 border border-red-100 rounded p-2.5">
                                                        <div className="flex items-center justify-between mb-1">
                                                            <span className="text-[12px] font-semibold text-red-900 flex items-center gap-1.5"><span className="text-red-500">✗</span> {name}</span>
                                                            <span className="font-black text-red-700 text-sm">{v.count} <span className="text-[10px] font-normal text-red-400">pcs</span></span>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <div className="flex-1 bg-red-200/40 rounded-full h-1.5">
                                                                <div className="bg-red-500 h-1.5 rounded-full" style={{ width: `${pct}%` }} />
                                                            </div>
                                                            <span className="text-[10px] font-bold text-red-600 w-8 text-right">{pct}%</span>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                                {allReasons.length === 0 && (
                                    <div className="text-center py-8 text-slate-400">
                                        <BarChart2 size={36} className="mx-auto mb-2 opacity-20" />
                                        <p className="text-sm">No reason breakdown recorded for this entry.</p>
                                    </div>
                                )}
                            </div>

                            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
                                <button
                                    onClick={() => setSelectedQcRecord(null)}
                                    className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded text-sm transition-colors"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}
        </div>
    );
}
