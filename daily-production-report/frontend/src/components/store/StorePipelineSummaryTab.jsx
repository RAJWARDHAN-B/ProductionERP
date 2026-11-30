import React, { useState } from 'react';

export default function StorePipelineSummaryTab({
    partsMap = {},
    searchTerm = '',
    productionReports = [],
    secondaryReports = [],
    allDispatchRecords = [],
    qualityReports = [],
    finishedGoods = []
}) {
    const [pipelineDate, setPipelineDate] = useState(new Date().toISOString().split('T')[0]);
    const [manualOpeningBalances] = useState({});

    const sortedParts = Object.keys(partsMap)
        .filter(p => p.toLowerCase().includes(searchTerm.toLowerCase()) && partsMap[p]?.ops?.length > 0)
        .sort();

    // Opening balance = all accepted primary before pipelineDate
    //                 - secondary rejections before that date
    //                 - dispatches before that date
    const getOpeningBalance = (part) => {
        const primaryNet = productionReports
            .filter(r => r.part_no === part && r.date && r.date < pipelineDate)
            .reduce((sum, r) => sum + (Number(r.actual_production) || 0), 0);
        const secRej = secondaryReports
            .filter(r => r.sec_part_no === part && r.date && r.date < pipelineDate)
            .reduce((sum, r) => sum + (Number(r.sec_rejection_qty) || 0), 0);
        const dispatched = allDispatchRecords
            .filter(r => r.part_no === part && r.date && r.date < pipelineDate)
            .reduce((sum, r) => sum + (Number(r.dispatched_qty) || 0), 0);
        return Math.max(0, primaryNet - secRej - dispatched);
    };

    return (
        <div>
            {/* Date picker bar */}
            <div className="sticky top-0 z-20 bg-white border-b border-slate-200 px-6 py-3 flex items-center gap-4 flex-wrap">
                <div className="flex items-center gap-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap">Opening Balance Date</label>
                    <input
                        type="date"
                        value={pipelineDate}
                        onChange={e => setPipelineDate(e.target.value)}
                        className="border border-amber-300 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700 bg-amber-50 focus:ring-2 focus:ring-amber-400 outline-none"
                    />
                </div>
                <span className="text-xs text-slate-400 italic">Opening Balance = all pipeline stock carried from before this date (excl. Final OK & dispatched)</span>
            </div>

            <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50 sticky top-[53px] z-10">
                    <tr>
                        <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase border-r border-slate-200 w-52">Part Number</th>
                        <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Pipeline Stages &amp; Stock</th>
                    </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-100">
                    {sortedParts.length === 0 ? (
                        <tr><td colSpan={2} className="py-12 text-center text-slate-400">No multi-stage pipeline data available. Define secondary operations in Admin Panel.</td></tr>
                    ) : sortedParts.map(part => {
                        const ops = partsMap[part].ops || [];
                        const qualityOps = partsMap[part].qualityOps || [];
                        const stages = ['Primary', ...ops];
                        const computedOpeningBal = getOpeningBalance(part);
                        const openingBal = manualOpeningBalances[part] !== undefined ? manualOpeningBalances[part] : computedOpeningBal;

                        const totalRejectedAllTime = (() => {
                            const pRej = productionReports
                                .filter(r => r.part_no === part)
                                .reduce((sum, r) => sum + (Number(r.rejection) || 0), 0);
                            const sRej = secondaryReports
                                .filter(r => r.sec_part_no === part)
                                .reduce((sum, r) => sum + (Number(r.sec_rejection_qty) || 0), 0);
                            const qRej = qualityReports
                                .filter(r => r.part_no === part)
                                .reduce((sum, r) => sum + (Number(r.rejection_qty) || 0) + (Number(r.rework_qty) || 0), 0);
                            return pRej + sRej + qRej;
                        })();

                        // ── helper: qty consumed by a QC step (accepted + rejected + rework) ──
                        const qcConsumed = (stepName) => qualityReports
                            .filter(r => r.part_no === part && r.operation_type === stepName && r.date && r.date <= pipelineDate)
                            .reduce((sum, r) => sum + (Number(r.prod_qty) || 0) + (Number(r.rejection_qty) || 0) + (Number(r.rework_qty) || 0), 0);

                        return (
                            <tr key={part} className="hover:bg-slate-50/50 transition-colors align-top">
                                <td className="px-6 py-4 border-r border-slate-100 w-52">
                                    <div className="font-bold text-slate-800 text-sm">{part}</div>
                                    {/* Opening Balance badge */}
                                    <div className="mt-2 inline-flex flex-col px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl">
                                        <span className="text-[9px] font-bold text-amber-500 uppercase tracking-widest text-center">Opening Balance</span>
                                        <div className="text-2xl font-black text-amber-800 leading-tight bg-transparent text-center mx-auto mt-1 mb-1">
                                            {openingBal}
                                        </div>
                                        <span className="text-[9px] text-amber-400 text-center">pcs carried forward</span>
                                    </div>
                                    {totalRejectedAllTime > 0 && (
                                        <div className="mt-2 text-[10px] text-red-500 font-bold bg-red-50 border border-red-100 rounded px-2 py-1 inline-block w-full text-center">
                                            {totalRejectedAllTime.toLocaleString()} Total Rejected
                                        </div>
                                    )}
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex flex-wrap items-start gap-2">
                                        {/* ── Secondary (and Primary) stages ── */}
                                        {stages.map((stage, idx) => {
                                            const cumulativeAccepted = stage === 'Primary'
                                                ? productionReports.filter(r => r.part_no === part && r.date && r.date <= pipelineDate).reduce((sum, r) => sum + (Number(r.actual_production) || 0), 0)
                                                : secondaryReports.filter(r => r.sec_part_no === part && r.sec_operation_type === stage && r.date && r.date <= pipelineDate).reduce((sum, r) => sum + (Number(r.sec_prod_qty) || 0), 0);

                                            const nextStage = stages[idx + 1];
                                            // For the last secondary stage, the "next consumer" is the first quality step
                                            const isLastSecondary = !nextStage && qualityOps.length > 0;
                                            const consumedByNext = nextStage
                                                ? secondaryReports.filter(r => r.sec_part_no === part && r.sec_operation_type === nextStage && r.date && r.date <= pipelineDate)
                                                    .reduce((sum, r) => sum + (Number(r.sec_prod_qty) || 0) + (Number(r.sec_rejection_qty) || 0), 0)
                                                : isLastSecondary
                                                    ? qcConsumed(qualityOps[0].stepName) // qty already consumed by first QC step
                                                    : 0;

                                            const remainingWip = Math.max(0, cumulativeAccepted - consumedByNext);

                                            const todayAccepted = stage === 'Primary'
                                                ? productionReports.filter(r => r.part_no === part && r.date === pipelineDate).reduce((sum, r) => sum + (Number(r.actual_production) || 0), 0)
                                                : secondaryReports.filter(r => r.sec_part_no === part && r.sec_operation_type === stage && r.date === pipelineDate).reduce((sum, r) => sum + (Number(r.sec_prod_qty) || 0), 0);

                                            const todayRejection = stage === 'Primary'
                                                ? productionReports.filter(r => r.part_no === part && r.date === pipelineDate).reduce((sum, r) => sum + (Number(r.rejection) || 0), 0)
                                                : secondaryReports.filter(r => r.sec_part_no === part && r.sec_operation_type === stage && r.date === pipelineDate).reduce((sum, r) => sum + (Number(r.sec_rejection_qty) || 0), 0);

                                            return (
                                                <div key={stage} className="flex items-center gap-2">
                                                    <div className={`flex flex-col items-center border rounded-xl p-2.5 min-w-[125px] shadow-sm transition-colors ${remainingWip > 0 ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}>
                                                        <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{stage === 'Primary' ? '1st operation' : stage}</span>
                                                        <span className={`text-2xl font-black leading-tight mt-0.5 ${remainingWip > 0 ? 'text-emerald-700' : 'text-slate-300'}`}>{remainingWip.toLocaleString()}</span>
                                                        <span className="text-[9px] text-slate-500 mt-0.5">Remaining WIP</span>
                                                        <div className="mt-1.5 pt-1.5 border-t border-emerald-100/60 w-full flex flex-col items-center">
                                                            <span className="text-[9px] font-bold text-emerald-600">+{todayAccepted.toLocaleString()} Today</span>
                                                            {todayRejection > 0 && (
                                                                <span className="text-[9px] text-red-500 font-bold">{todayRejection.toLocaleString()} Rej Today</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <span className="text-slate-300 font-bold text-xl mt-3">→</span>
                                                </div>
                                            );
                                        })}

                                        {/* ── Quality stages (carry-forward from last secondary op) ── */}
                                        {qualityOps.map((qStep, qIdx) => {
                                            // Input to this QC step
                                            let cumulativeInput = 0;
                                            if (qIdx === 0) {
                                                // From last secondary op output
                                                if (ops.length > 0) {
                                                    const lastSecOp = ops[ops.length - 1];
                                                    cumulativeInput = secondaryReports
                                                        .filter(r => r.sec_part_no === part && r.sec_operation_type === lastSecOp && r.date && r.date <= pipelineDate)
                                                        .reduce((sum, r) => sum + (Number(r.sec_prod_qty) || 0), 0);
                                                } else {
                                                    // No secondary ops — take from primary
                                                    cumulativeInput = productionReports
                                                        .filter(r => r.part_no === part && r.date && r.date <= pipelineDate)
                                                        .reduce((sum, r) => sum + (Number(r.actual_production) || 0), 0);
                                                }
                                            } else {
                                                // From previous QC step accepted qty
                                                const prevQcStep = qualityOps[qIdx - 1].stepName;
                                                cumulativeInput = qualityReports
                                                    .filter(r => r.part_no === part && r.operation_type === prevQcStep && r.date && r.date <= pipelineDate)
                                                    .reduce((sum, r) => sum + (Number(r.prod_qty) || 0), 0);
                                            }

                                            // How much has been consumed (processed) at this QC step
                                            const processedHere = qcConsumed(qStep.stepName);

                                            const remainingQc = Math.max(0, cumulativeInput - processedHere);

                                            const todayQcAccepted = qualityReports
                                                .filter(r => r.part_no === part && r.operation_type === qStep.stepName && r.date === pipelineDate)
                                                .reduce((sum, r) => sum + (Number(r.prod_qty) || 0), 0);
                                            const todayQcRej = qualityReports
                                                .filter(r => r.part_no === part && r.operation_type === qStep.stepName && r.date === pipelineDate)
                                                .reduce((sum, r) => sum + (Number(r.rejection_qty) || 0) + (Number(r.rework_qty) || 0), 0);
                                            const isLastQc = qIdx === qualityOps.length - 1;

                                            return (
                                                <div key={`qc-${qStep.stepName}`} className="flex items-center gap-2">
                                                    <div className={`flex flex-col items-center border rounded-xl p-2.5 min-w-[125px] shadow-sm transition-colors ${remainingQc > 0 ? (isLastQc ? 'border-violet-300 bg-violet-50' : 'border-emerald-200 bg-emerald-50') : 'border-slate-200 bg-slate-50'}`}>
                                                        <span className={`text-[9px] font-bold uppercase tracking-widest ${isLastQc ? 'text-violet-500' : 'text-slate-500'}`}>{qStep.stepName}</span>
                                                        <span className={`text-2xl font-black leading-tight mt-0.5 ${remainingQc > 0 ? (isLastQc ? 'text-violet-700' : 'text-emerald-700') : 'text-slate-300'}`}>{remainingQc.toLocaleString()}</span>
                                                        <span className="text-[9px] text-slate-500 mt-0.5">Pending QC</span>
                                                        <div className="mt-1.5 pt-1.5 border-t border-slate-200/60 w-full flex flex-col items-center">
                                                            {todayQcAccepted > 0 && <span className="text-[9px] font-bold text-emerald-600">+{todayQcAccepted.toLocaleString()} OK</span>}
                                                            {todayQcRej > 0 && <span className="text-[9px] text-red-500 font-bold">{todayQcRej.toLocaleString()} Rej/Rew</span>}
                                                        </div>
                                                    </div>
                                                    <span className="text-slate-300 font-bold text-xl mt-3">→</span>
                                                </div>
                                            );
                                        })}
                                        {qualityOps.length > 0 && (
                                            <div className="flex items-center gap-2">
                                                <div className="flex flex-col items-center border border-amber-200 bg-amber-50 rounded-xl p-2.5 min-w-[125px] shadow-sm transition-colors">
                                                    <span className="text-[9px] font-bold text-amber-500 uppercase tracking-widest">Finished Goods</span>
                                                    <span className="text-2xl font-black leading-tight mt-0.5 text-amber-700">
                                                        {(finishedGoods.find(fg => fg.part_number === part)?.quantity || 0).toLocaleString()}
                                                    </span>
                                                    <span className="text-[9px] text-amber-400 mt-0.5">Total OK (Stock)</span>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
