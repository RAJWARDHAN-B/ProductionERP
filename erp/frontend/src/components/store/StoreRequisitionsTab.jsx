import React from 'react';
import { supabase } from '../../supabaseClient';
import { CheckCircle, XCircle } from 'lucide-react';
import { statusBadge } from './storeUtils';

export default function StoreRequisitionsTab({ requisitions = [], items = [], session, fetchAll }) {
    // Approve / Reject requisition
    const handleReqAction = async (req, action) => {
        if (action === 'Approved') {
            const issued = Number(prompt(`Issue quantity for "${req.items?.item_name}" (Requested: ${req.required_qty} ${req.items?.unit || ''}):`, req.required_qty));
            if (!issued || issued <= 0) return;
            const item = items.find(i => i.id === req.item_id);
            const newStock = Number(item?.current_stock || 0) - issued;
            if (newStock < 0) { alert('Insufficient stock!'); return; }
            await supabase.from('material_requisitions').update({
                status: 'Approved', issued_qty: issued, approved_by: session?.user?.id, approved_at: new Date().toISOString()
            }).eq('id', req.id);
            await supabase.from('items').update({ current_stock: newStock }).eq('id', req.item_id);
        } else {
            await supabase.from('material_requisitions').update({
                status: 'Rejected', approved_by: session?.user?.id, approved_at: new Date().toISOString()
            }).eq('id', req.id);
        }
        if (fetchAll) fetchAll();
    };

    return (
        <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50 sticky top-0 z-10">
                <tr>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Request No.</th>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Incharge / Shift</th>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Item</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Required Qty</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Issued Qty</th>
                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Date/Time</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Status</th>
                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Action</th>
                </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
                {requisitions.length === 0 ? (
                    <tr><td colSpan={8} className="py-12 text-center text-slate-400">No material requisitions yet.</td></tr>
                ) : requisitions.map(req => (
                    <tr key={req.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 font-bold text-amber-700 text-sm">{req.request_number}</td>
                        <td className="px-6 py-4">
                            <div className="font-medium text-slate-800">{req.shift_incharge}</div>
                            <div className="text-xs text-slate-500">Shift {req.shift}</div>
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-700">{req.items?.item_name}</td>
                        <td className="px-6 py-4 text-center font-bold">{req.required_qty} <span className="text-xs text-slate-400">{req.items?.unit}</span></td>
                        <td className="px-6 py-4 text-center font-bold text-emerald-700">{req.issued_qty ?? '—'}</td>
                        <td className="px-6 py-4 text-xs text-slate-500">{new Date(req.requested_at).toLocaleString('en-IN')}</td>
                        <td className="px-6 py-4 text-center">{statusBadge(req.status)}</td>
                        <td className="px-6 py-4 text-center">
                            {req.status === 'Pending' ? (
                                <div className="flex gap-2 justify-center">
                                    <button onClick={() => handleReqAction(req, 'Approved')} className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded text-xs font-bold shadow-sm transition-colors">
                                        <CheckCircle size={13} /> Approve
                                    </button>
                                    <button onClick={() => handleReqAction(req, 'Rejected')} className="flex items-center gap-1 bg-red-100 hover:bg-red-200 text-red-700 px-3 py-1.5 rounded text-xs font-bold transition-colors">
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
