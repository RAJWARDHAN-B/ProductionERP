import React from 'react';

export default function StoreFinishedGoodsTab({ finishedGoods = [], searchTerm = '' }) {
    const filteredFG = finishedGoods.filter(i =>
        i.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        i.part_number?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50 sticky top-0 z-10">
                <tr>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Good Details</th>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Part Number</th>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">HSN No.</th>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Rate</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Quantity</th>
                </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
                {filteredFG.map(item => (
                    <tr key={item.id} className="hover:bg-amber-50/30 transition-colors">
                        <td className="px-6 py-4"><div className="font-bold text-slate-800">{item.name}</div></td>
                        <td className="px-6 py-4 text-sm text-slate-600">{item.part_number || '-'}</td>
                        <td className="px-6 py-4 text-sm text-slate-600">{item.hsn_no || '-'}</td>
                        <td className="px-6 py-4 text-sm font-semibold text-slate-700">₹{item.rate?.toFixed(2) || '0.00'}</td>
                        <td className="px-6 py-4 text-center">
                            <div className="inline-flex items-baseline gap-1 px-3 py-1 rounded border border-amber-100 bg-amber-50">
                                <span className="text-lg font-black text-amber-700">{item.quantity || 0}</span>
                                <span className="text-xs font-bold text-amber-400 uppercase">NOS</span>
                            </div>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
