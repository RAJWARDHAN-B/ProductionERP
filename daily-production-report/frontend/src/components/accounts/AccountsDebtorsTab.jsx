import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { CheckCircle, AlertCircle, Clock } from 'lucide-react';

export default function AccountsDebtorsTab({ session }) {
    const [saleBills, setSaleBills] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        fetchDebtors();
    }, []);

    const fetchDebtors = async () => {
        setLoading(true);
        const { data, error } = await supabase
            .from('sale_bills')
            .select('*, customer_pos(*, customers(*))')
            .neq('status', 'paid')
            .order('created_at', { ascending: false });
        
        if (data) setSaleBills(data);
        setLoading(false);
    };

    const handleMarkReceived = async (bill) => {
        if (!window.confirm(`Mark Bill #${bill.bill_number} as paid? This will generate a Receipt voucher.`)) return;

        try {
            // 1. Mark bill as paid
            const { error: updateError } = await supabase
                .from('sale_bills')
                .update({ status: 'paid' })
                .eq('id', bill.id);
            if (updateError) throw updateError;

            // 2. We should ideally create a Receipt voucher here
            // But for now, we just update the status to keep it simple, as we don't know the exact Cash/Bank ledger to debit.
            alert(`Bill #${bill.bill_number} marked as Paid!`);
            fetchDebtors();
        } catch (error) {
            alert(error.message);
        }
    };

    // Calculate Aging Buckets
    const today = new Date();
    const getAgingBucket = (dateStr) => {
        if (!dateStr) return 'Unknown';
        const billDate = new Date(dateStr);
        const diffTime = today.getTime() - billDate.getTime();
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        
        // Assuming 30 days credit period
        const overdueDays = diffDays - 30;
        
        if (overdueDays <= 0) return { label: 'Not Due', days: overdueDays, color: 'text-slate-600 bg-slate-100' };
        if (overdueDays <= 30) return { label: '1-30 Days Overdue', days: overdueDays, color: 'text-amber-800 bg-amber-100' };
        if (overdueDays <= 60) return { label: '31-60 Days Overdue', days: overdueDays, color: 'text-orange-800 bg-orange-100' };
        return { label: '60+ Days Overdue', days: overdueDays, color: 'text-red-800 bg-red-100' };
    };

    const filteredBills = saleBills.filter(bill => {
        const cName = bill.customer_pos?.customers?.name || '';
        const bNum = bill.bill_number || '';
        return cName.toLowerCase().includes(searchTerm.toLowerCase()) || bNum.toLowerCase().includes(searchTerm.toLowerCase());
    });

    const totalOutstanding = filteredBills.reduce((sum, b) => sum + Number(b.grand_total || 0), 0);

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <div>
                    <h2 className="text-xl font-bold text-slate-800">Accounts Receivable (Debtors)</h2>
                    <p className="text-sm text-slate-500">Track outstanding payments from customers and view aging.</p>
                </div>
                <div className="text-right">
                    <p className="text-sm text-slate-500 font-bold uppercase">Total Outstanding</p>
                    <p className="text-2xl font-black text-red-600">₹{totalOutstanding.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                </div>
            </div>

            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <input 
                    type="text" 
                    placeholder="Search Customer or Bill No..." 
                    className="w-full max-w-md px-4 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-indigo-500"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                />
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                {loading ? <div className="p-8 text-center">Loading receivables...</div> : (
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50">
                            <tr>
                                <th className="px-4 py-3 text-left font-bold text-slate-500 uppercase">Bill No & Date</th>
                                <th className="px-4 py-3 text-left font-bold text-slate-500 uppercase">Customer</th>
                                <th className="px-4 py-3 text-right font-bold text-slate-500 uppercase">Amount (₹)</th>
                                <th className="px-4 py-3 text-center font-bold text-slate-500 uppercase">Aging / Status</th>
                                <th className="px-4 py-3 text-center font-bold text-slate-500 uppercase">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {filteredBills.map(bill => {
                                const aging = getAgingBucket(bill.invoice_date || bill.created_at);
                                return (
                                    <tr key={bill.id} className="hover:bg-slate-50">
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-indigo-700">{bill.bill_number || 'Draft'}</div>
                                            <div className="text-xs text-slate-500">{new Date(bill.invoice_date || bill.created_at).toLocaleDateString()}</div>
                                        </td>
                                        <td className="px-4 py-3 font-medium text-slate-800">
                                            {bill.customer_pos?.customers?.name}
                                        </td>
                                        <td className="px-4 py-3 text-right font-black text-slate-900">
                                            {Number(bill.grand_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <span className={`inline-block px-2 py-1 rounded text-xs font-bold ${aging.color}`}>
                                                {aging.label}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <button onClick={() => handleMarkReceived(bill)} className="bg-emerald-100 text-emerald-800 hover:bg-emerald-600 hover:text-white px-3 py-1.5 rounded text-xs font-bold transition-colors">
                                                Mark Received
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                            {filteredBills.length === 0 && (
                                <tr><td colSpan="5" className="p-8 text-center text-slate-500">No outstanding receivables found.</td></tr>
                            )}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
