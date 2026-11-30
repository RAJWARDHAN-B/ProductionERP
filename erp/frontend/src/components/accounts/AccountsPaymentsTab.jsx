import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';

export default function AccountsPaymentsTab({ session, billingAccounts }) {
    const [payments, setPayments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [payForms, setPayForms] = useState({});
    const [searchQuery, setSearchQuery] = useState('');
    const [supplierFilter, setSupplierFilter] = useState('');
    const [paymentModeFilter, setPaymentModeFilter] = useState('');

    useEffect(() => { fetchPayments(); }, []);

    const fetchPayments = async () => {
        setLoading(true);
        const { data, error } = await supabase
            .from('payment_approvals')
            .select('*, supplier_invoices(invoice_number, supplier_name, invoice_date, grn_id, grn_entries(grn_date))')
            .order('requested_at', { ascending: false });
        if (!error) setPayments(data || []);
        setLoading(false);
    };

    const handleApprove = async (pay) => {
        const form = payForms[pay.id] || { amount: pay.amount, ref: '', account_id: '', tds_applicable: false, tds_percent: 0 };
        const grossAmount = form.amount !== undefined ? Number(form.amount) : Number(pay.amount);
        const tdsApplicable = !!form.tds_applicable;
        const tdsPercent = tdsApplicable ? Number(form.tds_percent || 0) : 0;
        const tdsAmount = tdsApplicable ? parseFloat(((grossAmount * tdsPercent) / 100).toFixed(2)) : 0;
        const netPayAmount = parseFloat((grossAmount - tdsAmount).toFixed(2));

        if (!form.account_id) return alert('Please select an account or Cash for payment.');
        if (form.account_id !== 'cash' && !form.ref) return alert('Payment Reference (UTR/Cheque) is required for bank payments.');
        if (grossAmount <= 0 || grossAmount > pay.amount) return alert('Invalid payment amount. It must be greater than 0 and less than or equal to the total amount.');

        const isPartial = grossAmount < pay.amount;
        const paymentMode = form.account_id === 'cash' ? 'Cash' : billingAccounts?.find(b => b.id === form.account_id)?.bank_name + ' Transfer';

        await supabase.from('payment_approvals').update({
            status: 'paid',
            amount: grossAmount,
            payment_ref: form.ref || 'CASH',
            payment_mode: paymentMode,
            approved_by: session?.user?.id,
            tds_applicable: tdsApplicable,
            tds_percent: tdsPercent,
            tds_amount: tdsAmount
        }).eq('id', pay.id);

        if (tdsApplicable && tdsAmount > 0) {
            await supabase.from('tds_payments').insert([{
                payment_approval_id: pay.id,
                supplier_name: pay.supplier_invoices?.supplier_name || '',
                tds_amount: tdsAmount,
                deposited: false
            }]);
        }

        if (isPartial) {
            await supabase.from('payment_approvals').insert([{
                invoice_id: pay.invoice_id,
                requested_by: pay.requested_by,
                amount: pay.amount - grossAmount,
                payment_mode: pay.payment_mode,
                remarks: (pay.remarks || '') + ` (Remaining balance after ₹${grossAmount} partial payment)`,
                status: 'pending'
            }]);
            await supabase.from('supplier_invoices').update({ status: 'open', payment_reference: form.ref || 'CASH', payment_approved_by: session?.user?.id }).eq('id', pay.invoice_id);
        } else {
            await supabase.from('supplier_invoices').update({ status: 'paid', payment_reference: form.ref || 'CASH', payment_approved_by: session?.user?.id }).eq('id', pay.invoice_id);
        }

        setPayForms(prev => { const next = {...prev}; delete next[pay.id]; return next; });
        fetchPayments();
    };

    const uniqueSuppliers = [...new Set(payments.map(p => p.supplier_invoices?.supplier_name).filter(Boolean))].sort();
    const uniqueModes = [...new Set(payments.map(p => p.payment_mode).filter(Boolean))].sort();

    const filteredPayments = payments.filter(p => {
        const supplierName = p.supplier_invoices?.supplier_name || '';
        const invNum = p.supplier_invoices?.invoice_number || '';
        const mode = p.payment_mode || '';
        if (searchQuery && !supplierName.toLowerCase().includes(searchQuery.toLowerCase()) && !invNum.toLowerCase().includes(searchQuery.toLowerCase())) return false;
        if (supplierFilter && supplierName !== supplierFilter) return false;
        if (paymentModeFilter && mode !== paymentModeFilter) return false;
        return true;
    });

    const pendingPayments = filteredPayments.filter(p => p.status === 'pending');
    const paidPayments = filteredPayments.filter(p => p.status === 'paid');

    return (
        <div className="space-y-6 max-w-7xl mx-auto">
            <div>
                <h2 className="text-xl font-extrabold text-slate-800">Payments</h2>
                <p className="text-sm text-slate-500">Approve pending payments and view payment history.</p>
            </div>

            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-wrap gap-4 items-center">
                <input type="text" placeholder="Search Invoice or Supplier..." className="border border-slate-300 rounded-lg px-4 py-2 text-sm w-full md:w-72 focus:ring-2 focus:ring-teal-500 outline-none" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
                <select className="border border-slate-300 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-teal-500 outline-none" value={supplierFilter} onChange={e => setSupplierFilter(e.target.value)}>
                    <option value="">All Suppliers</option>
                    {uniqueSuppliers.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <select className="border border-slate-300 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-teal-500 outline-none" value={paymentModeFilter} onChange={e => setPaymentModeFilter(e.target.value)}>
                    <option value="">All Payment Modes</option>
                    {uniqueModes.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
            </div>

            {/* Pending Payments */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="bg-amber-50 border-b border-amber-100 px-6 py-4">
                    <h3 className="font-extrabold text-amber-800 uppercase tracking-widest text-sm">Pending Payment Requests</h3>
                </div>
                {loading ? (
                    <p className="p-8 text-center text-slate-500">Loading...</p>
                ) : pendingPayments.length === 0 ? (
                    <div className="py-8 text-center text-slate-400 text-sm font-medium italic">No pending payment requests.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-100 text-sm">
                            <thead className="bg-slate-50">
                                <tr>
                                    <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">Invoice & Supplier</th>
                                    <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">Amount</th>
                                    <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">Mode & Remarks</th>
                                    <th className="px-5 py-3 text-right font-bold text-slate-500 uppercase">Approval Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {pendingPayments.map(pay => (
                                    <tr key={pay.id} className="hover:bg-slate-50">
                                        <td className="px-5 py-4">
                                            <div className="flex items-center gap-2">
                                                <p className="font-bold text-slate-800">{pay.supplier_invoices?.invoice_number}</p>
                                                {(() => {
                                                    const inv = pay.supplier_invoices;
                                                    if (!inv) return null;
                                                    const grnDate = inv.grn_entries?.grn_date || inv.invoice_date;
                                                    if (!grnDate) return null;
                                                    const due = new Date(grnDate);
                                                    due.setDate(due.getDate() + 45);
                                                    const today = new Date();
                                                    const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                                                    const isOverdue = today > due;
                                                    return isOverdue
                                                        ? <span className="text-[10px] bg-red-100 text-red-800 font-bold px-2 py-0.5 rounded border border-red-200">OVERDUE BY {Math.abs(diffDays)} DAYS</span>
                                                        : <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded">{diffDays} DAYS LEFT</span>;
                                                })()}
                                            </div>
                                            <p className="text-slate-500">{pay.supplier_invoices?.supplier_name}</p>
                                        </td>
                                        <td className="px-5 py-4 font-black text-slate-900">₹{Number(pay.amount).toFixed(2)}</td>
                                        <td className="px-5 py-4">
                                            <p className="font-semibold text-indigo-700">{pay.payment_mode}</p>
                                            <p className="text-xs text-slate-500">{pay.remarks}</p>
                                        </td>
                                        <td className="px-5 py-4 text-right">
                                            <div className="flex flex-col items-end gap-2">
                                                <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                                                    <input type="checkbox" checked={!!payForms[pay.id]?.tds_applicable} onChange={e => setPayForms({...payForms, [pay.id]: { ...payForms[pay.id], tds_applicable: e.target.checked }})} className="rounded" />
                                                    <span className="font-bold text-rose-600">TDS Applicable?</span>
                                                </label>
                                                {payForms[pay.id]?.tds_applicable && (
                                                    <div className="flex items-center gap-1.5">
                                                        <input type="number" step="0.01" min="0" max="100" placeholder="TDS %" className="border border-rose-300 rounded px-2 py-1 w-20 text-xs text-right" value={payForms[pay.id]?.tds_percent || ''} onChange={e => setPayForms({...payForms, [pay.id]: { ...payForms[pay.id], tds_percent: e.target.value }})} />
                                                        <span className="text-xs text-rose-600 font-bold">TDS: ₹{((Number(payForms[pay.id]?.amount || pay.amount) * Number(payForms[pay.id]?.tds_percent || 0)) / 100).toFixed(2)}</span>
                                                    </div>
                                                )}
                                                <div className="flex gap-2">
                                                    <select className="border border-slate-300 rounded px-2 py-1 w-32 text-xs" value={payForms[pay.id]?.account_id || ''} onChange={e => setPayForms({...payForms, [pay.id]: { ...payForms[pay.id], account_id: e.target.value }})}>
                                                        <option value="">Select Account</option>
                                                        <option value="cash">Cash</option>
                                                        {billingAccounts?.map(b => <option key={b.id} value={b.id}>{b.bank_name} - {b.account_no.slice(-4)}</option>)}
                                                    </select>
                                                    <input type="number" max={pay.amount} placeholder="Amount" className="border border-slate-300 rounded px-2 py-1 w-24 text-xs" value={payForms[pay.id]?.amount !== undefined ? payForms[pay.id].amount : pay.amount} onChange={e => setPayForms({...payForms, [pay.id]: { ...payForms[pay.id], amount: e.target.value }})} />
                                                </div>
                                                {payForms[pay.id]?.tds_applicable && (
                                                    <div className="text-xs font-bold text-emerald-700">
                                                        Net Payable: ₹{Math.max(0, Number(payForms[pay.id]?.amount || pay.amount) - ((Number(payForms[pay.id]?.amount || pay.amount) * Number(payForms[pay.id]?.tds_percent || 0)) / 100)).toFixed(2)}
                                                    </div>
                                                )}
                                                <div className="flex gap-2 w-full justify-end">
                                                    <input type="text" placeholder="UTR / Ref No." className="border border-slate-300 rounded px-2 py-1 w-32 text-xs" value={payForms[pay.id]?.ref || ''} onChange={e => setPayForms({...payForms, [pay.id]: { ...payForms[pay.id], ref: e.target.value }})} />
                                                    <button onClick={() => handleApprove(pay)} className="px-3 py-1 bg-teal-600 text-white rounded font-bold hover:bg-teal-700 text-xs shadow-sm">Pay</button>
                                                </div>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Paid History */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="bg-teal-50 border-b border-teal-100 px-6 py-4">
                    <h3 className="font-extrabold text-teal-800 uppercase tracking-widest text-sm">Payment History (Paid)</h3>
                </div>
                {loading ? (
                    <p className="p-8 text-center text-slate-500">Loading...</p>
                ) : paidPayments.length === 0 ? (
                    <div className="py-8 text-center text-slate-400 text-sm font-medium italic">No paid payments yet.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-100 text-sm">
                            <thead className="bg-slate-50">
                                <tr>
                                    <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">Invoice & Supplier</th>
                                    <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">Amount</th>
                                    <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">Mode</th>
                                    <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">Ref / UTR</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paidPayments.map(pay => (
                                    <tr key={pay.id} className="hover:bg-slate-50">
                                        <td className="px-5 py-4">
                                            <p className="font-bold text-slate-800">{pay.supplier_invoices?.invoice_number}</p>
                                            <p className="text-slate-500">{pay.supplier_invoices?.supplier_name}</p>
                                        </td>
                                        <td className="px-5 py-4 font-black text-slate-900">₹{Number(pay.amount).toFixed(2)}</td>
                                        <td className="px-5 py-4 font-semibold text-indigo-700">{pay.payment_mode}</td>
                                        <td className="px-5 py-4 font-mono text-slate-600">{pay.payment_ref}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
