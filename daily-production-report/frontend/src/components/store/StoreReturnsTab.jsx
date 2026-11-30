import React from 'react';
import { supabase } from '../../supabaseClient';
import { CheckCircle, XCircle } from 'lucide-react';
import { statusBadge } from './storeUtils';

export default function StoreReturnsTab({ returns = [], items = [], session, fetchAll }) {
    // Approve / Reject return
    const handleRetAction = async (ret, action) => {
        if (action === 'Approved') {
            const item = items.find(i => i.id === ret.item_id);
            const newStock = Number(item?.current_stock || 0) + Number(ret.return_qty);
            await supabase.from('material_returns').update({
                status: 'Approved', approved_by: session?.user?.id, approved_at: new Date().toISOString()
            }).eq('id', ret.id);
            await supabase.from('items').update({ current_stock: newStock }).eq('id', ret.item_id);
        } else {
            await supabase.from('material_returns').update({
                status: 'Rejected', approved_by: session?.user?.id, approved_at: new Date().toISOString()
            }).eq('id', ret.id);
        }
        if (fetchAll) fetchAll();
    };

    return (
        <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50 sticky top-0 z-10">
                <tr>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Return No.</th>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Incharge / Shift</th>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Item</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Return Qty</th>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Date/Time</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Status</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Action</th>
                </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
                {returns.length === 0 ? (
                    <tr><td colSpan={7} className="py-12 text-center text-slate-400">No material returns yet.</td></tr>
                ) : returns.map(ret => (
                    <tr key={ret.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 font-bold text-amber-700 text-sm">{ret.return_number}</td>
                        <td className="px-6 py-4">
                            <div className="font-medium text-slate-800">{ret.shift_incharge}</div>
                            <div className="text-xs text-slate-500">Shift {ret.shift}</div>
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-700">{ret.items?.item_name}</td>
                        <td className="px-6 py-4 text-center font-bold">{ret.return_qty} <span className="text-xs text-slate-400">{ret.items?.unit}</span></td>
                        <td className="px-6 py-4 text-xs text-slate-500">{new Date(ret.requested_at).toLocaleString('en-IN')}</td>
                        <td className="px-6 py-4 text-center">{statusBadge(ret.status)}</td>
                        <td className="px-6 py-4 text-center">
                            {ret.status === 'Pending' ? (
                                <div className="flex gap-2 justify-center">
                                    <button onClick={() => handleRetAction(ret, 'Approved')} className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded text-xs font-bold shadow-sm transition-colors">
                                        <CheckCircle size={13} /> Accept Return
                                    </button>
                                    <button onClick={() => handleRetAction(ret, 'Rejected')} className="flex items-center gap-1 bg-red-100 hover:bg-red-200 text-red-700 px-3 py-1.5 rounded text-xs font-bold transition-colors">
                                        <XCircle size={13} /> Reject
                                    </button>
                                </div>
                            ) : <span className="text-slate-400 text-xs">—</span>}
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
