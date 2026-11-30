import React from 'react';

export default function StoreQualityMetricsTab({
    partsMap = {},
    productionReports = [],
    secondaryReports = [],
    qualityReports = []
}) {
    const sortedParts = Object.keys(partsMap).sort();

    return (
        <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50 sticky top-0 z-10">
                <tr>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Part Number</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Primary Rej</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Secondary Rej</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">QC Rej</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">QC Rework</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-red-600 uppercase">Total Rej + Rework</th>
                </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
                {sortedParts.length === 0 ? (
                    <tr><td colSpan={6} className="py-12 text-center text-slate-400">No part data available.</td></tr>
                ) : sortedParts.map(part => {
                    const pRej = productionReports.filter(r => r.part_no === part).reduce((sum, r) => sum + (Number(r.rejection) || 0), 0);
                    const sRej = secondaryReports.filter(r => r.sec_part_no === part).reduce((sum, r) => sum + (Number(r.sec_rejection_qty) || 0), 0);
                    const qRej = qualityReports.filter(r => r.part_no === part).reduce((sum, r) => sum + (Number(r.rejection_qty) || 0), 0);
                    const qRew = qualityReports.filter(r => r.part_no === part).reduce((sum, r) => sum + (Number(r.rework_qty) || 0), 0);
                    const total = pRej + sRej + qRej + qRew;

                    if (total === 0) return null;

                    return (
                        <tr key={part} className="hover:bg-slate-50 transition-colors">
                            <td className="px-6 py-4 font-bold text-slate-800 text-sm">{part}</td>
                            <td className="px-6 py-4 text-center font-semibold text-slate-600">{pRej}</td>
                            <td className="px-6 py-4 text-center font-semibold text-slate-600">{sRej}</td>
                            <td className="px-6 py-4 text-center font-semibold text-slate-600">{qRej}</td>
                            <td className="px-6 py-4 text-center font-semibold text-amber-600">{qRew}</td>
                            <td className="px-6 py-4 text-center font-bold text-red-600">{total}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}
