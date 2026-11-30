import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';

export default function AccountsPOAdvancesTab({ session, billingAccounts }) {
    const [pos, setPos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [payForms, setPayForms] = useState({});

    useEffect(() => { fetchOpenPOs(); }, []);

    const fetchOpenPOs = async () => {
        setLoading(true);
        const { data, error } = await supabase
            .from('purchase_orders')
            .select('*')
            .neq('status', 'closed')
            .order('created_at', { ascending: false });
        if (!error) setPos(data || []);
        setLoading(false);
    };

    const handlePayAdvance = async (po) => {
        const form = payForms[po.id] || { amount: 0, ref: '', account_id: '' };
        const payAmount = Number(form.amount);

        if (!form.account_id) return alert('Please select an account or Cash for payment.');
        if (form.account_id !== 'cash' && !form.ref) return alert('Payment Reference (UTR/Cheque) is required for bank payments.');
        if (payAmount <= 0) return alert('Invalid payment amount. It must be greater than 0.');
        const maxAdvance = Number(po.grand_total) - (Number(po.advance_paid) || 0);
        if (payAmount > maxAdvance) return alert(`Advance cannot exceed the remaining balance of ₹${maxAdvance}`);

        const paymentMode = form.account_id === 'cash' ? 'Cash' : billingAccounts?.find(b => b.id === form.account_id)?.bank_name + ' Transfer';
        const newAdvance = (Number(po.advance_paid) || 0) + payAmount;

        await supabase.from('purchase_orders').update({ advance_paid: newAdvance }).eq('id', po.id);
        await supabase.from('payment_approvals').insert([{
            po_id: po.id,
            requested_by: session?.user?.id,
            amount: payAmount,
            payment_mode: paymentMode,
            payment_ref: form.ref || 'CASH',
            remarks: `Advance Payment against PO ${po.po_number}`,
            status: 'paid',
            approved_by: session?.user?.id
        }]);

        setPayForms(prev => { const next = {...prev}; delete next[po.id]; return next; });
        fetchOpenPOs();
    };

    return (
        <div className="space-y-6 max-w-7xl mx-auto">
            <div>
                <h2 className="text-xl font-extrabold text-slate-800">Advance Payments</h2>
                <p className="text-sm text-slate-500">Pay advances against open Purchase Orders.</p>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="bg-indigo-50 border-b border-indigo-100 px-6 py-4">
                    <h3 className="font-extrabold text-indigo-800 uppercase tracking-widest text-sm">Open Purchase Orders</h3>
                </div>
                {loading ? (
                    <p className="p-8 text-center text-slate-500">Loading...</p>
                ) : pos.length === 0 ? (
                    <div className="py-8 text-center text-slate-400 text-sm font-medium italic">No open purchase orders found.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-100 text-sm">
                            <thead className="bg-slate-50">
                                <tr>
                                    <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">PO Details</th>
                                    <th className="px-5 py-3 text-right font-bold text-slate-500 uppercase">Grand Total</th>
                                    <th className="px-5 py-3 text-right font-bold text-slate-500 uppercase">Advance Paid</th>
                                    <th className="px-5 py-3 text-right font-bold text-slate-500 uppercase">Pay Advance</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {pos.map(po => {
                                    const maxAdvance = Number(po.grand_total) - (Number(po.advance_paid) || 0);
                                    const isFullyPaid = maxAdvance <= 0;
                                    return (
                                        <tr key={po.id} className="hover:bg-slate-50">
                                            <td className="px-5 py-4">
                                                <p className="font-bold text-slate-800">{po.po_number}</p>
                                                <p className="text-slate-500">{po.supplier_name}</p>
                                            </td>
                                            <td className="px-5 py-4 font-black text-slate-900 text-right">₹{Number(po.grand_total).toFixed(2)}</td>
                                            <td className="px-5 py-4 font-black text-indigo-700 text-right">₹{Number(po.advance_paid || 0).toFixed(2)}</td>
                                            <td className="px-5 py-4 text-right">
                                                {isFullyPaid ? (
                                                    <span className="text-emerald-600 font-bold bg-emerald-100 px-2 py-1 rounded">Fully Advanced</span>
                                                ) : (
                                                    <div className="flex flex-col items-end gap-2">
                                                        <div className="flex gap-2">
                                                            <select className="border border-slate-300 rounded px-2 py-1 w-32 text-xs" value={payForms[po.id]?.account_id || ''} onChange={e => setPayForms({...payForms, [po.id]: { ...payForms[po.id], account_id: e.target.value }})}>
                                                                <option value="">Select Account</option>
                                                                <option value="cash">Cash</option>
                                                                {billingAccounts?.map(b => <option key={b.id} value={b.id}>{b.bank_name} - {b.account_no.slice(-4)}</option>)}
                                                            </select>
                                                            <input type="number" max={maxAdvance} placeholder={`Max: ${maxAdvance}`} className="border border-slate-300 rounded px-2 py-1 w-24 text-xs" value={payForms[po.id]?.amount !== undefined ? payForms[po.id].amount : ''} onChange={e => setPayForms({...payForms, [po.id]: { ...payForms[po.id], amount: e.target.value }})} />
                                                        </div>
                                                        <div className="flex gap-2 w-full justify-end">
                                                            <input type="text" placeholder="UTR / Ref No." className="border border-slate-300 rounded px-2 py-1 w-32 text-xs" value={payForms[po.id]?.ref || ''} onChange={e => setPayForms({...payForms, [po.id]: { ...payForms[po.id], ref: e.target.value }})} />
                                                            <button onClick={() => handlePayAdvance(po)} className="px-3 py-1 bg-indigo-600 text-white rounded font-bold hover:bg-indigo-700 text-xs shadow-sm">Pay</button>
                                                        </div>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
