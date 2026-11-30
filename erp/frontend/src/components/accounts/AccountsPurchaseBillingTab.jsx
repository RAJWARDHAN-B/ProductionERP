import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle, FileCheck } from 'lucide-react';
import { supabase } from '../../supabaseClient';

export default function AccountsPurchaseBillingTab({ pendingGrns, session, fetchBaseData, setActiveTab, initialGrnId }) {
    const [selectedGrnId, setSelectedGrnId] = useState(initialGrnId || '');
    const [invForm, setInvForm] = useState({ invoice_number: '', invoice_date: new Date().toISOString().split('T')[0] });
    const [invItems, setInvItems] = useState([]);
    const [invSubmitting, setInvSubmitting] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [printInv, setPrintInv] = useState(null);

    // When initialGrnId changes (from clicking "Process Billing" in the pending list), pre-load that GRN
    useEffect(() => {
        if (initialGrnId) {
            setSelectedGrnId(initialGrnId);
            setInvForm({ invoice_number: '', invoice_date: new Date().toISOString().split('T')[0] });
            setError('');
            setMessage('');
            const grn = pendingGrns.find(g => g.id === initialGrnId);
            if (grn) setInvItems(initGrnItems(grn));
        }
    }, [initialGrnId]);

    const initGrnItems = (grn) => {
        const po = grn.purchase_orders;
        return po?.po_items?.map(poItem => {
            const grnItem = grn.grn_items?.find(gi => gi.item_name === poItem.item_name);
            return {
                item_name: poItem.item_name,
                item_description: poItem.item_description,
                unit: poItem.unit,
                grn_qty: grnItem ? Number(grnItem.quantity) : 0,
                po_rate: Number(poItem.rate),
                inv_qty: '',
                inv_rate: ''
            };
        }) || [];
    };

    const handleGrnSelect = (grnId) => {
        setSelectedGrnId(grnId);
        setInvItems([]);
        setError('');
        setMessage('');
        if (grnId) {
            const grn = pendingGrns.find(g => g.id === grnId);
            if (grn) setInvItems(initGrnItems(grn));
        }
    };

    const handleUpdateInvItem = (index, field, value) => {
        setInvItems(prev => {
            const updated = [...prev];
            updated[index] = { ...updated[index], [field]: value };
            return updated;
        });
    };

    const submitInvoice = async (e) => {
        e.preventDefault();
        setError('');
        setMessage('');

        if (!selectedGrnId) { setError('Please select a GRN to invoice.'); return; }

        setInvSubmitting(true);

        try {
            const grn = pendingGrns.find(g => g.id === selectedGrnId);
            if (!grn) throw new Error('Selected GRN not found.');
            const po = grn.purchase_orders;

            if (invForm.invoice_number !== grn.challan_number) {
                throw new Error(`Invoice Number mismatch. Entered invoice number ("${invForm.invoice_number}") must exactly match the GRN Challan Number ("${grn.challan_number}").`);
            }

            for (const item of invItems) {
                const invQ = Number(item.inv_qty);
                const invR = Number(item.inv_rate);
                if (invQ !== item.grn_qty) {
                    throw new Error(`Quantity mismatch for item "${item.item_name}". Invoice qty (${invQ}) must exactly match GRN qty (${item.grn_qty}).`);
                }
                if (invR !== item.po_rate) {
                    throw new Error(`Rate mismatch for item "${item.item_name}". Invoice rate (₹${invR}) must exactly match PO rate (₹${item.po_rate}).`);
                }
            }

            const subtotal = invItems.reduce((acc, item) => acc + (Number(item.inv_qty) * Number(item.inv_rate)), 0);
            const tax_amount = subtotal * ((po.gst_percent || 0) / 100);
            const grand_total = subtotal + tax_amount;

            const dateObj = new Date();
            const yearStr = dateObj.getFullYear().toString().substr(-2);
            const monthStr = ('0' + (dateObj.getMonth() + 1)).slice(-2);
            const randomId = Math.floor(1000 + Math.random() * 9000);
            const billing_number = `BILL-${yearStr}${monthStr}-${randomId}`;

            const advancePaid = Number(po.advance_paid) || 0;
            const remainingToPay = grand_total - advancePaid;
            const invoiceStatus = remainingToPay <= 0 ? 'paid' : 'approved';

            const { data: invData, error: invError } = await supabase.from('supplier_invoices').insert([{
                billing_number,
                invoice_number: invForm.invoice_number,
                invoice_date: invForm.invoice_date,
                po_id: po.id,
                grn_id: grn.id,
                supplier_name: po.supplier_name,
                subtotal,
                tax_amount,
                grand_total,
                status: invoiceStatus,
                created_by: session.user.id
            }]).select();

            if (invError) throw invError;

            const itemsToInsert = invItems.map(item => ({
                invoice_id: invData[0].id,
                item_name: item.item_name,
                item_description: item.item_description,
                quantity: Number(item.inv_qty),
                unit: item.unit,
                rate: Number(item.inv_rate),
                amount: Number(item.inv_qty) * Number(item.inv_rate)
            }));
            await supabase.from('invoice_items').insert(itemsToInsert);

            await supabase.from('purchase_orders').update({ status: 'closed' }).eq('id', po.id);

            if (remainingToPay > 0) {
                await supabase.from('payment_approvals').insert([{
                    invoice_id: invData[0].id,
                    requested_by: session.user.id,
                    amount: remainingToPay,
                    payment_mode: 'Bank Transfer',
                    remarks: `Auto-requested: 3-Way Match Successful for GRN ${grn.grn_number}` + (advancePaid > 0 ? ` (after deducting ₹${advancePaid} advance)` : ''),
                    status: 'pending'
                }]);
            }

            setMessage(`3-Way Match Successful! Invoice created (Billing #: ${billing_number}) and sent for payment approval.`);
            setTimeout(() => {
                setSelectedGrnId('');
                setInvItems([]);
                setActiveTab('grns');
                fetchBaseData();
            }, 3000);

        } catch (err) {
            setError(err.message);
        }
        setInvSubmitting(false);
    };

    const handlePrint = async (invId) => {
        const { data: inv } = await supabase.from('supplier_invoices').select('*, invoice_items(*)').eq('id', invId).single();
        if (inv) {
            setPrintInv(inv);
            setTimeout(() => {
                window.print();
                setPrintInv(null);
            }, 500);
        }
    };

    const selectedGrn = pendingGrns.find(g => g.id === selectedGrnId);
    const selectedPo = selectedGrn?.purchase_orders;

    return (
        <div className="space-y-6">
            {/* Print overlay */}
            <style>{`
                @media print {
                  body * { visibility: hidden; }
                  #purchase-billing-print, #purchase-billing-print * { visibility: visible; }
                  #purchase-billing-print { position: absolute; left: 0; top: 0; width: 100%; padding: 40px; }
                }
            `}</style>

            {printInv && (
                <div id="purchase-billing-print" className="bg-white text-slate-900 font-serif">
                    <div className="flex justify-between items-start border-b-2 border-slate-900 pb-6 mb-8">
                        <div>
                            <h1 className="text-3xl font-black tracking-tight">GABRIL INDUSTRIES</h1>
                            <p className="text-sm">Factory: [Add Address Line 1]</p>
                            <p className="text-sm">GSTIN: [Add GST Number]</p>
                        </div>
                        <div className="text-right">
                            <h2 className="text-2xl font-bold bg-teal-900 text-white px-4 py-1 mb-2 uppercase">Processed Invoice</h2>
                            <p className="font-bold">Original Invoice #: {printInv.invoice_number}</p>
                            <p>Date: {new Date(printInv.invoice_date).toLocaleDateString()}</p>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-12 mb-8">
                        <div>
                            <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">From Supplier</h3>
                            <p className="font-bold text-lg">{printInv.supplier_name}</p>
                        </div>
                        <div className="text-right">
                            <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">Billing To</h3>
                            <p className="font-bold">Gabril Industries</p>
                        </div>
                    </div>
                    <table className="w-full border-collapse mb-8 text-sm">
                        <thead>
                            <tr className="bg-slate-100 border-y border-slate-900">
                                <th className="px-4 py-2 text-left">Item Description</th>
                                <th className="px-4 py-2 text-center">Inv Qty</th>
                                <th className="px-4 py-2 text-right">Inv Rate</th>
                                <th className="px-4 py-2 text-right">Total</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {printInv.invoice_items?.map((item, idx) => (
                                <tr key={idx}>
                                    <td className="px-4 py-3 font-bold">{item.item_name}</td>
                                    <td className="px-4 py-3 text-center">{item.quantity}</td>
                                    <td className="px-4 py-3 text-right">₹{Number(item.rate).toFixed(2)}</td>
                                    <td className="px-4 py-3 text-right font-bold">₹{Number(item.amount).toFixed(2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <div className="flex justify-end mb-12">
                        <div className="w-64 space-y-2 text-sm border-t-2 border-slate-900 pt-4">
                            <div className="flex justify-between"><span>Subtotal:</span> <span className="font-bold">₹{Number(printInv.subtotal).toFixed(2)}</span></div>
                            <div className="flex justify-between"><span>Taxes:</span> <span className="font-bold">₹{Number(printInv.tax_amount).toFixed(2)}</span></div>
                            <div className="flex justify-between text-lg font-black bg-slate-100 p-2 border border-slate-900"><span>PAYABLE:</span> <span>₹{Number(printInv.grand_total).toFixed(2)}</span></div>
                        </div>
                    </div>
                    <div className="mt-12 p-4 bg-slate-50 border border-slate-200 text-xs">
                        <p className="font-bold mb-1 underline">ACCOUNTS VERIFICATION STATUS:</p>
                        <p>This invoice has been reconciled through the strict 3-Way Match process against Purchase Order and Goods Receipt documentation.</p>
                        <p className="mt-2 font-bold uppercase text-teal-700">Status: Verified & Processed</p>
                    </div>
                </div>
            )}

            {/* GRN Selector */}
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h2 className="text-xl font-bold text-slate-800 mb-2">Select GRN for Billing</h2>
                <p className="text-sm text-slate-500 mb-4">Choose a Goods Receipt Note to begin the invoice verification process.</p>
                <select
                    value={selectedGrnId}
                    onChange={(e) => handleGrnSelect(e.target.value)}
                    className="w-full max-w-lg px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 font-medium text-slate-700"
                >
                    <option value="">-- Select a GRN --</option>
                    {pendingGrns.map(grn => (
                        <option key={grn.id} value={grn.id}>
                            {grn.grn_number} — PO: {grn.purchase_orders?.po_number} — {grn.purchase_orders?.supplier_name}
                        </option>
                    ))}
                </select>
            </div>

            {/* PO & GRN Details Card */}
            {selectedGrn && selectedPo && (
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="bg-slate-800 px-6 py-4">
                        <h3 className="font-bold text-white uppercase tracking-wider text-sm">Purchase Order & GRN Details</h3>
                    </div>
                    <div className="p-6 grid grid-cols-2 md:grid-cols-4 gap-6">
                        <div><span className="text-xs uppercase text-slate-500 font-bold block">PO Number</span><span className="font-bold text-slate-800 text-lg">{selectedPo.po_number}</span></div>
                        <div><span className="text-xs uppercase text-slate-500 font-bold block">PO Date</span><span className="font-medium text-slate-700">{new Date(selectedPo.po_date).toLocaleDateString()}</span></div>
                        <div><span className="text-xs uppercase text-slate-500 font-bold block">GRN Number</span><span className="font-bold text-teal-700 text-lg">{selectedGrn.grn_number}</span></div>
                        <div><span className="text-xs uppercase text-slate-500 font-bold block">GRN Date</span><span className="font-medium text-slate-700">{new Date(selectedGrn.grn_date).toLocaleDateString()}</span></div>
                        <div><span className="text-xs uppercase text-slate-500 font-bold block">Supplier</span><span className="font-bold text-slate-800">{selectedPo.supplier_name}</span></div>
                        <div><span className="text-xs uppercase text-slate-500 font-bold block">Invoice/Challan No.</span><span className="font-medium text-slate-700">{selectedGrn.challan_number || 'N/A'}</span></div>
                        <div><span className="text-xs uppercase text-slate-500 font-bold block">GST %</span><span className="font-medium text-slate-700">{selectedPo.gst_percent || 0}%</span></div>
                        <div><span className="text-xs uppercase text-slate-500 font-bold block">PO Status</span><span className={`inline-block px-2 py-0.5 rounded text-xs font-bold ${selectedPo.status === 'closed' ? 'bg-slate-200 text-slate-600' : 'bg-emerald-100 text-emerald-700'}`}>{selectedPo.status?.toUpperCase()}</span></div>
                    </div>
                </div>
            )}

            {/* Invoice Form */}
            {selectedGrn && invItems.length > 0 && (
                <form onSubmit={submitInvoice} className="bg-white shadow-lg border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-teal-900 border-b border-teal-800 px-6 py-4 flex items-center justify-between">
                        <h3 className="font-bold text-white uppercase tracking-wider text-sm flex items-center gap-2">
                            <FileCheck size={18} /> Invoice Entry & 3-Way Verification
                        </h3>
                        <span className="text-xs bg-teal-800 text-teal-200 px-3 py-1.5 rounded-full font-bold">Strict Match Required</span>
                    </div>

                    {error && (
                        <div className="m-6 p-4 rounded-md bg-red-50 text-red-800 border border-red-200 flex items-start gap-3">
                            <AlertCircle size={20} className="mt-0.5 flex-shrink-0" />
                            <div><p className="font-bold mb-1">Validation Failed</p><p className="text-sm">{error}</p></div>
                        </div>
                    )}
                    {message && (
                        <div className="m-6 p-4 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-start gap-3">
                            <CheckCircle size={20} className="mt-0.5 flex-shrink-0" />
                            <div><p className="font-bold mb-1">Success</p><p className="text-sm">{message}</p></div>
                        </div>
                    )}

                    <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50 border-b border-slate-200">
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Supplier Invoice Number <span className="text-red-500">*</span></label>
                            <input
                                type="text"
                                required
                                value={invForm.invoice_number}
                                onChange={e => setInvForm({ ...invForm, invoice_number: e.target.value })}
                                className={`w-full px-4 py-2 border rounded font-medium transition-colors ${
                                    invForm.invoice_number !== '' && invForm.invoice_number !== (selectedGrn?.challan_number || '')
                                        ? 'border-red-500 bg-red-50 focus:ring-2 focus:ring-red-500 text-red-900'
                                        : 'border-slate-300 focus:ring-2 focus:ring-teal-500'
                                }`}
                                placeholder="Enter supplier invoice number..."
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Invoice Date <span className="text-red-500">*</span></label>
                            <input type="date" required value={invForm.invoice_date} onChange={e => setInvForm({ ...invForm, invoice_date: e.target.value })} className="w-full px-4 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-teal-500 font-medium" />
                        </div>
                    </div>

                    <div className="p-6 bg-white space-y-6">
                        <p className="text-sm text-slate-500 font-medium italic border-b border-slate-200 pb-4">
                            Enter the invoice quantity and rate for each item below. Both must exactly match the GRN quantity and PO rate for the billing to proceed.
                        </p>
                        {invItems.map((item, itemIdx) => {
                            const isQtyWrong = item.inv_qty !== '' && Number(item.inv_qty) !== item.grn_qty;
                            const isRateWrong = item.inv_rate !== '' && Number(item.inv_rate) !== item.po_rate;
                            return (
                                <div key={itemIdx} className="py-4 border-b border-slate-100 last:border-0">
                                    <div className="flex items-center gap-6 bg-teal-50/50 p-4 rounded-lg border border-teal-100">
                                        <div className="flex-1">
                                            <div className="font-bold text-slate-800 text-lg">{item.item_name}</div>
                                            <div className="text-sm text-slate-500">{item.item_description}</div>
                                        </div>
                                        <div className="w-48">
                                            <label className="block text-xs font-bold text-teal-900 uppercase mb-2">Qty <span className="text-red-500">*</span></label>
                                            <input
                                                type="number" required min="0" step="0.01" placeholder="Qty"
                                                value={item.inv_qty}
                                                onChange={(e) => handleUpdateInvItem(itemIdx, 'inv_qty', e.target.value)}
                                                className={`w-full px-4 py-2 border rounded-md shadow-inner transition-colors ${isQtyWrong ? 'border-red-500 bg-red-50 focus:ring-2 focus:ring-red-500 text-red-900' : 'border-teal-300 bg-white focus:ring-2 focus:ring-teal-500 text-teal-900'} font-bold`}
                                            />
                                        </div>
                                        <div className="w-48">
                                            <label className="block text-xs font-bold text-teal-900 uppercase mb-2">Rate (₹) <span className="text-red-500">*</span></label>
                                            <input
                                                type="number" required min="0" step="0.1" placeholder="Rate"
                                                value={item.inv_rate}
                                                onChange={(e) => handleUpdateInvItem(itemIdx, 'inv_rate', e.target.value)}
                                                className={`w-full px-4 py-2 border rounded-md shadow-inner transition-colors ${isRateWrong ? 'border-red-500 bg-red-50 focus:ring-2 focus:ring-red-500 text-red-900' : 'border-teal-300 bg-white focus:ring-2 focus:ring-teal-500 text-teal-900'} font-bold`}
                                            />
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className="bg-slate-100 p-6 border-t border-slate-200 flex justify-between items-center">
                        <div className="text-sm text-slate-600 font-medium">
                            Quantities and rates must match GRN/PO documents. Payment will be sent for admin approval.
                        </div>
                        <button type="submit" disabled={invSubmitting} className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-3 rounded-md font-bold shadow-lg hover:shadow-xl transition-all flex items-center gap-2 text-lg disabled:opacity-50">
                            {invSubmitting ? 'Validating...' : 'Verify & Send to Payments'}
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
}
