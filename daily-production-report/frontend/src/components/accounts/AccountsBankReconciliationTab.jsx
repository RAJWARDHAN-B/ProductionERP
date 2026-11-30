import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { Plus, Link, CheckCircle, AlertCircle, X } from 'lucide-react';

export default function AccountsBankReconciliationTab({ session }) {
    const [transactions, setTransactions] = useState([]);
    const [vouchers, setVouchers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showAddForm, setShowAddForm] = useState(false);
    const [matchingTxnId, setMatchingTxnId] = useState(null);

    const [form, setForm] = useState({
        date: new Date().toISOString().split('T')[0],
        narration: '',
        debit: '',
        credit: '',
        balance: ''
    });

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);

        const { data: txnData } = await supabase
            .from('bank_transactions')
            .select('*, vouchers(voucher_number, voucher_type, narration)')
            .order('date', { ascending: false });

        if (txnData) setTransactions(txnData);

        const { data: vouchersData } = await supabase
            .from('vouchers')
            .select('id, voucher_number, voucher_type, voucher_date, narration, voucher_entries(amount, entry_type)')
            .order('voucher_date', { ascending: false })
            .limit(100);

        if (vouchersData) setVouchers(vouchersData);

        setLoading(false);
    };

    const handleAddTransaction = async (e) => {
        e.preventDefault();
        try {
            const { error } = await supabase.from('bank_transactions').insert([{
                date: form.date,
                narration: form.narration,
                debit: Number(form.debit) || 0,
                credit: Number(form.credit) || 0,
                balance: Number(form.balance) || 0
            }]);
            if (error) throw error;
            setShowAddForm(false);
            setForm({ date: new Date().toISOString().split('T')[0], narration: '', debit: '', credit: '', balance: '' });
            fetchData();
        } catch (err) {
            alert(err.message);
        }
    };

    const handleMatchVoucher = async (txnId, voucherId) => {
        try {
            const { error } = await supabase
                .from('bank_transactions')
                .update({ matched_voucher_id: voucherId })
                .eq('id', txnId);
            if (error) throw error;
            setMatchingTxnId(null);
            fetchData();
        } catch (err) {
            alert(err.message);
        }
    };

    const handleUnmatch = async (txnId) => {
        try {
            const { error } = await supabase
                .from('bank_transactions')
                .update({ matched_voucher_id: null })
                .eq('id', txnId);
            if (error) throw error;
            fetchData();
        } catch (err) {
            alert(err.message);
        }
    };

    const matchedCount = transactions.filter(t => t.matched_voucher_id).length;
    const unmatchedCount = transactions.length - matchedCount;

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <div>
                    <h2 className="text-xl font-bold text-slate-800">Bank Reconciliation</h2>
                    <p className="text-sm text-slate-500">Match bank statement entries to recorded vouchers.</p>
                </div>
                <button
                    onClick={() => setShowAddForm(true)}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2"
                >
                    <Plus size={16} /> Add Bank Entry
                </button>
            </div>

            {/* Summary Badges */}
            <div className="grid grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 text-center shadow-sm">
                    <p className="text-3xl font-black text-slate-800">{transactions.length}</p>
                    <p className="text-xs text-slate-500 uppercase font-bold mt-1">Total Entries</p>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center shadow-sm">
                    <p className="text-3xl font-black text-emerald-700">{matchedCount}</p>
                    <p className="text-xs text-emerald-600 uppercase font-bold mt-1">Matched</p>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-center shadow-sm">
                    <p className="text-3xl font-black text-amber-700">{unmatchedCount}</p>
                    <p className="text-xs text-amber-600 uppercase font-bold mt-1">Unmatched</p>
                </div>
            </div>

            {/* Add Form */}
            {showAddForm && (
                <form onSubmit={handleAddTransaction} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                    <h3 className="font-bold text-lg mb-4">Add Bank Statement Entry</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Date *</label>
                            <input required type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} className="w-full border border-slate-300 rounded p-2" />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Debit (₹)</label>
                            <input type="number" step="0.01" value={form.debit} onChange={e => setForm({ ...form, debit: e.target.value })} className="w-full border border-slate-300 rounded p-2" placeholder="0.00" />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Credit (₹)</label>
                            <input type="number" step="0.01" value={form.credit} onChange={e => setForm({ ...form, credit: e.target.value })} className="w-full border border-slate-300 rounded p-2" placeholder="0.00" />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Balance (₹)</label>
                            <input type="number" step="0.01" value={form.balance} onChange={e => setForm({ ...form, balance: e.target.value })} className="w-full border border-slate-300 rounded p-2" placeholder="0.00" />
                        </div>
                        <div className="md:col-span-2">
                            <label className="block text-sm font-bold text-slate-700 mb-1">Narration *</label>
                            <input required type="text" value={form.narration} onChange={e => setForm({ ...form, narration: e.target.value })} className="w-full border border-slate-300 rounded p-2" placeholder="e.g. NEFT/RTGS/UPI payment ref..." />
                        </div>
                    </div>
                    <div className="mt-4 flex gap-3 justify-end">
                        <button type="button" onClick={() => setShowAddForm(false)} className="px-4 py-2 border rounded font-bold text-slate-600">Cancel</button>
                        <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded font-bold">Save Entry</button>
                    </div>
                </form>
            )}

            {/* Matching Modal */}
            {matchingTxnId && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">
                        <div className="bg-indigo-900 px-6 py-4 flex justify-between items-center">
                            <h3 className="font-bold text-white">Select Matching Voucher</h3>
                            <button onClick={() => setMatchingTxnId(null)} className="text-indigo-300 hover:text-white"><X size={20} /></button>
                        </div>
                        <div className="overflow-y-auto flex-1">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-50 sticky top-0">
                                    <tr>
                                        <th className="px-4 py-3 text-left font-bold">Voucher No</th>
                                        <th className="px-4 py-3 text-left font-bold">Date</th>
                                        <th className="px-4 py-3 text-left font-bold">Type</th>
                                        <th className="px-4 py-3 text-left font-bold">Narration</th>
                                        <th className="px-4 py-3 text-right font-bold">Amount</th>
                                        <th className="px-4 py-3"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                    {vouchers.map(v => {
                                        const totalDr = v.voucher_entries?.filter(e => e.entry_type === 'Dr').reduce((s, e) => s + Number(e.amount), 0) || 0;
                                        return (
                                            <tr key={v.id} className="hover:bg-indigo-50">
                                                <td className="px-4 py-2 font-bold text-indigo-700">{v.voucher_number}</td>
                                                <td className="px-4 py-2 text-slate-500">{new Date(v.voucher_date).toLocaleDateString()}</td>
                                                <td className="px-4 py-2 text-slate-600">{v.voucher_type}</td>
                                                <td className="px-4 py-2 text-slate-500 text-xs">{v.narration}</td>
                                                <td className="px-4 py-2 text-right font-mono font-bold">₹{totalDr.toFixed(2)}</td>
                                                <td className="px-4 py-2">
                                                    <button onClick={() => handleMatchVoucher(matchingTxnId, v.id)} className="bg-emerald-500 text-white px-3 py-1 rounded text-xs font-bold hover:bg-emerald-600">Link</button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Transactions Table */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                {loading ? <div className="p-8 text-center">Loading...</div> : (
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-800 text-white">
                            <tr>
                                <th className="px-4 py-3 text-left font-bold">Date</th>
                                <th className="px-4 py-3 text-left font-bold">Narration</th>
                                <th className="px-4 py-3 text-right font-bold">Debit (₹)</th>
                                <th className="px-4 py-3 text-right font-bold">Credit (₹)</th>
                                <th className="px-4 py-3 text-right font-bold">Balance (₹)</th>
                                <th className="px-4 py-3 text-center font-bold">Matched Voucher</th>
                                <th className="px-4 py-3 text-center font-bold">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {transactions.map(txn => (
                                <tr key={txn.id} className={`hover:bg-slate-50 ${txn.matched_voucher_id ? 'bg-emerald-50' : ''}`}>
                                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{new Date(txn.date).toLocaleDateString()}</td>
                                    <td className="px-4 py-3 text-slate-800">{txn.narration}</td>
                                    <td className="px-4 py-3 text-right font-mono font-medium text-red-700">{txn.debit > 0 ? `${Number(txn.debit).toFixed(2)}` : ''}</td>
                                    <td className="px-4 py-3 text-right font-mono font-medium text-emerald-700">{txn.credit > 0 ? `${Number(txn.credit).toFixed(2)}` : ''}</td>
                                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">{Number(txn.balance).toFixed(2)}</td>
                                    <td className="px-4 py-3 text-center">
                                        {txn.matched_voucher_id ? (
                                            <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-100 px-2 py-1 rounded text-xs font-bold">
                                                <CheckCircle size={12} /> {txn.vouchers?.voucher_number}
                                            </span>
                                        ) : (
                                            <span className="text-xs text-amber-600 italic">Unmatched</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                        {txn.matched_voucher_id ? (
                                            <button onClick={() => handleUnmatch(txn.id)} className="text-xs text-red-500 hover:text-red-700 font-bold">Unlink</button>
                                        ) : (
                                            <button onClick={() => setMatchingTxnId(txn.id)} className="bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white px-3 py-1 rounded text-xs font-bold transition-colors flex items-center gap-1 mx-auto">
                                                <Link size={12} /> Match
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            {transactions.length === 0 && (
                                <tr><td colSpan="7" className="p-8 text-center text-slate-500">No bank entries recorded. Click "Add Bank Entry" to get started.</td></tr>
                            )}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
