import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { AlertCircle, Clock, CheckCircle } from 'lucide-react';

export default function AccountsCreditorsTab({ session }) {
    const [invoices, setInvoices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        fetchCreditors();
    }, []);

    const fetchCreditors = async () => {
        setLoading(true);
        const { data, error } = await supabase
            .from('supplier_invoices')
            .select('*, purchase_orders(po_number), grn_entries(grn_date)')
            .neq('status', 'paid')
            .order('created_at', { ascending: false });
        
        if (data) setInvoices(data);
        setLoading(false);
    };

    // Calculate Aging Buckets (GRN Date + 45 Days)
    const today = new Date();
    const getAgingBucket = (inv) => {
        const baseDateStr = inv.grn_entries?.grn_date || inv.invoice_date;
        if (!baseDateStr) return { label: 'Unknown', color: 'text-slate-600 bg-slate-100' };
        
        const dueDate = new Date(baseDateStr);
        dueDate.setDate(dueDate.getDate() + 45);
        
        const diffTime = today.getTime() - dueDate.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
        if (diffDays <= 0) return { label: `Not Due (${Math.abs(diffDays)}d left)`, color: 'text-slate-600 bg-slate-100' };
        if (diffDays <= 15) return { label: '0-15 Days Overdue', color: 'text-amber-800 bg-amber-100' };
        if (diffDays <= 30) return { label: '16-30 Days Overdue', color: 'text-orange-800 bg-orange-100' };
        return { label: '30+ Days Overdue', color: 'text-red-800 bg-red-100 border border-red-300' };
    };

    const handleRequestPayment = async (inv) => {
        if (!window.confirm(`Request payment approval for Invoice #${inv.invoice_number}?`)) return;

        try {
            const { error } = await supabase.from('payment_approvals').insert([{
                invoice_id: inv.id,
                requested_by: session?.user?.id,
                amount: inv.grand_total,
                status: 'pending',
                remarks: `Payment against supplier invoice ${inv.invoice_number}`
            }]);
            
            if (error) throw error;
            
            // Mark invoice status as 'payment_requested' or similar, but for now we'll just show success
            alert('Payment requested successfully! It will appear in the Payments tab.');
            fetchCreditors();
        } catch (error) {
            alert(error.message);
        }
    };

    const filteredInvoices = invoices.filter(inv => {
        const sName = inv.supplier_name || '';
        const iNum = inv.invoice_number || '';
        return sName.toLowerCase().includes(searchTerm.toLowerCase()) || iNum.toLowerCase().includes(searchTerm.toLowerCase());
    });

    const totalPayable = filteredInvoices.reduce((sum, inv) => sum + Number(inv.grand_total || 0), 0);

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <div>
                    <h2 className="text-xl font-bold text-slate-800">Accounts Payable (Creditors)</h2>
                    <p className="text-sm text-slate-500">Track pending supplier payments and aging (45-day cycle).</p>
                </div>
                <div className="text-right">
                    <p className="text-sm text-slate-500 font-bold uppercase">Total Payable</p>
                    <p className="text-2xl font-black text-amber-600">₹{totalPayable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                </div>
            </div>

            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <input 
                    type="text" 
                    placeholder="Search Supplier or Invoice No..." 
                    className="w-full max-w-md px-4 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-amber-500"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                />
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                {loading ? <div className="p-8 text-center">Loading payables...</div> : (
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50">
                            <tr>
                                <th className="px-4 py-3 text-left font-bold text-slate-500 uppercase">Invoice Details</th>
                                <th className="px-4 py-3 text-left font-bold text-slate-500 uppercase">Supplier</th>
                                <th className="px-4 py-3 text-right font-bold text-slate-500 uppercase">Amount (₹)</th>
                                <th className="px-4 py-3 text-center font-bold text-slate-500 uppercase">Aging / Status</th>
                                <th className="px-4 py-3 text-center font-bold text-slate-500 uppercase">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {filteredInvoices.map(inv => {
                                const aging = getAgingBucket(inv);
                                const isRequested = inv.status === 'open' || inv.status === 'processing'; // 'open' means it was processed into an approval
                                
                                return (
                                    <tr key={inv.id} className="hover:bg-slate-50">
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-amber-700">{inv.invoice_number}</div>
                                            <div className="text-xs text-slate-500">Date: {new Date(inv.invoice_date).toLocaleDateString()}</div>
                                            <div className="text-xs text-slate-500">GRN Date: {inv.grn_entries?.grn_date ? new Date(inv.grn_entries.grn_date).toLocaleDateString() : 'N/A'}</div>
                                        </td>
                                        <td className="px-4 py-3 font-medium text-slate-800">
                                            {inv.supplier_name}
                                        </td>
                                        <td className="px-4 py-3 text-right font-black text-slate-900">
                                            {Number(inv.grand_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <span className={`inline-block px-2 py-1 rounded text-xs font-bold ${aging.color}`}>
                                                {aging.label}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <button 
                                                onClick={() => handleRequestPayment(inv)} 
                                                className="bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white px-3 py-1.5 rounded text-xs font-bold transition-colors shadow-sm"
                                            >
                                                Request Payment
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                            {filteredInvoices.length === 0 && (
                                <tr><td colSpan="5" className="p-8 text-center text-slate-500">No outstanding payables found.</td></tr>
                            )}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
