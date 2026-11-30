import React from 'react';
import { Play } from 'lucide-react';
import { parseQualityOps, SectionHeader } from './qualityUtils';

export default function QualityPipelineTab({
    partsWithQuality,
    qualityReports,
    getAvailableForQcStep,
    openQcForm,
    setActiveTab,
    loadingData
}) {
    return (
        <div className="space-y-4">
            <div>
                <h2 className="text-xl font-extrabold text-slate-800">QC Pipeline</h2>
                <p className="text-sm text-slate-500">Live view of parts pending quality checks at each step.</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <SectionHeader icon={Play} title="Parts Pending Quality Checks" />
                {loadingData ? (
                    <div className="p-10 text-center text-slate-400 flex flex-col items-center gap-3">
                        <div className="w-8 h-8 rounded-full border-4 border-slate-200 border-t-rose-600 animate-spin" />
                        Loading QC pipeline...
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-200">
                            <thead className="bg-slate-800 text-white">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-bold uppercase tracking-wider w-48">Part Number</th>
                                    <th className="px-6 py-3 text-left text-xs font-bold uppercase tracking-wider">Quality Checks Pipeline</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-slate-100">
                                {partsWithQuality.map(part => {
                                    const ops = parseQualityOps(part.quality_operations || []);
                                    return (
                                        <tr key={part.part_no} className="hover:bg-slate-50/50 transition-colors align-top">
                                            <td className="px-6 py-4 font-bold text-slate-800 text-sm border-r border-slate-100">{part.part_no}</td>
                                            <td className="px-6 py-4">
                                                <div className="flex flex-wrap items-start gap-2">
                                                    {ops.map((step, idx) => {
                                                        const avail = getAvailableForQcStep(part.part_no, idx, step.stepName);
                                                        const isLastStep = idx === ops.length - 1;
                                                        const totalRej = qualityReports.filter(r => r.part_no === part.part_no && r.operation_type === step.stepName).reduce((s, r) => s + (Number(r.rejection_qty) || 0), 0);
                                                        const totalRew = qualityReports.filter(r => r.part_no === part.part_no && r.operation_type === step.stepName).reduce((s, r) => s + (Number(r.rework_qty) || 0), 0);
                                                        return (
                                                            <div key={step.stepName} className="flex items-center gap-2">
                                                                <div className={`flex flex-col border rounded-xl p-3 min-w-[160px] shadow-sm transition-colors ${avail > 0 ? (isLastStep ? 'border-violet-300 bg-violet-50' : 'border-rose-200 bg-rose-50') : 'border-slate-200 bg-slate-50'}`}>
                                                                    <span className="text-[10px] font-bold text-slate-600 uppercase tracking-widest mb-1">{step.stepName}</span>
                                                                    <div className="flex items-end justify-between mt-1">
                                                                        <span className={`text-2xl font-black leading-tight ${avail > 0 ? (isLastStep ? 'text-violet-700' : 'text-rose-700') : 'text-slate-300'}`}>
                                                                            {avail.toLocaleString()}
                                                                        </span>
                                                                        <span className="text-[9px] text-slate-500 mb-1">Available</span>
                                                                    </div>
                                                                    {(totalRej > 0 || totalRew > 0) && (
                                                                        <div className="mt-1.5 pt-1.5 border-t border-slate-200 flex gap-2 text-[9px] font-bold">
                                                                            {totalRej > 0 && <span className="text-red-500">✗ {totalRej} Rej</span>}
                                                                            {totalRew > 0 && <span className="text-amber-500">↺ {totalRew} Rew</span>}
                                                                        </div>
                                                                    )}
                                                                    {avail > 0 && (
                                                                        <button
                                                                            onClick={() => { openQcForm(part.part_no, idx); setActiveTab('entry'); }}
                                                                            className={`mt-3 text-[10px] font-bold px-3 py-1.5 rounded-md transition-colors w-full text-center ${isLastStep ? 'bg-violet-600 hover:bg-violet-700 text-white' : 'bg-rose-600 hover:bg-rose-700 text-white'}`}
                                                                        >
                                                                            + Enter Results
                                                                        </button>
                                                                    )}
                                                                </div>
                                                                {idx < ops.length - 1 && <span className="text-slate-300 font-bold text-xl">→</span>}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                                {partsWithQuality.length === 0 && (
                                    <tr><td colSpan="2" className="px-6 py-12 text-center text-slate-400 italic">No parts have quality operations configured yet. Go to Quality Setup to configure.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
