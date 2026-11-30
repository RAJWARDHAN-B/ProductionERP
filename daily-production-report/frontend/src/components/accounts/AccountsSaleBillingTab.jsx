import React, { useState } from 'react';
import { AlertCircle, CheckCircle, ShoppingCart, Printer } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { numberToWords } from './accountsUtils';

export default function AccountsSaleBillingTab({ customerPOs, saleBills, fetchSalesData }) {
    const [selectedCustPoId, setSelectedCustPoId] = useState('');
    const [saleBillItems, setSaleBillItems] = useState([]);
    const [saleError, setSaleError] = useState('');
    const [saleMessage, setSaleMessage] = useState('');
    const [saleBillForm, setSaleBillForm] = useState({ invoice_date: new Date().toISOString().split('T')[0], gst_percent: '18' });
    const [saleBillingView, setSaleBillingView] = useState('list');
    const [printSaleBill, setPrintSaleBill] = useState(null);

    const handleCustPoSelect = (poId) => {
        setSelectedCustPoId(poId);
        setSaleError('');
        setSaleMessage('');
        if (poId) {
            const po = customerPOs.find(p => p.id === poId);
            if (po) {
                const items = po.customer_po_items.map(item => ({
                    customer_po_item_id: item.id,
                    finished_good_id: item.finished_good_id,
                    finished_good: item.finished_goods,
                    ordered_qty: item.quantity,
                    dispatched_qty: item.dispatched_quantity || 0,
                    rate: item.rate,
                    give_quantity: ''
                }));
                setSaleBillItems(items);
            }
        } else {
            setSaleBillItems([]);
        }
    };

    const handleSaleBillItemChange = (index, value) => {
        const updated = [...saleBillItems];
        updated[index].give_quantity = value;
        setSaleBillItems(updated);
    };

    const submitSaleBill = async (e) => {
        e.preventDefault();
        setSaleError('');
        setSaleMessage('');

        const itemsToProcess = saleBillItems.filter(i => Number(i.give_quantity) > 0);
        if (itemsToProcess.length === 0) { setSaleError('Please enter quantity for at least one item.'); return; }

        for (const item of itemsToProcess) {
            const giveQty = Number(item.give_quantity);
            const remainingQty = item.ordered_qty - item.dispatched_qty;
            if (giveQty > remainingQty) { setSaleError(`Cannot dispatch more than remaining ordered quantity for ${item.finished_good.name}`); return; }
            if (giveQty > (item.finished_good.quantity || 0)) { setSaleError(`Insufficient stock for ${item.finished_good.name}. Available: ${item.finished_good.quantity}`); return; }
        }

        try {
            const now = new Date();
            const fy = now.getMonth() >= 3
                ? `${now.getFullYear()}-${String(now.getFullYear() + 1).slice(-2)}`
                : `${now.getFullYear() - 1}-${String(now.getFullYear()).slice(-2)}`;
            const seq = Math.floor(1000 + Math.random() * 9000);
            const bill_number = `GIPL/SALE/${fy}/${seq}`;

            const gstPct = Number(saleBillForm.gst_percent) || 18;
            const subtotal = itemsToProcess.reduce((acc, item) => acc + Number(item.give_quantity) * Number(item.rate), 0);
            const cgst_amount = subtotal * (gstPct / 2) / 100;
            const sgst_amount = subtotal * (gstPct / 2) / 100;
            const grand_total = subtotal + cgst_amount + sgst_amount;

            const { data: billData, error: billError } = await supabase.from('sale_bills').insert([{
                customer_po_id: selectedCustPoId,
                status: 'Approved',
                bill_number,
                invoice_date: saleBillForm.invoice_date,
                gst_percent: gstPct,
                subtotal,
                cgst_amount,
                sgst_amount,
                grand_total
            }]).select();

            if (billError) throw billError;

            for (const item of itemsToProcess) {
                const giveQty = Number(item.give_quantity);
                const amount = giveQty * Number(item.rate);
                await supabase.from('sale_bill_items').insert([{ sale_bill_id: billData[0].id, finished_good_id: item.finished_good_id, quantity: giveQty, rate: item.rate, amount }]);
                await supabase.from('customer_po_items').update({ dispatched_quantity: item.dispatched_qty + giveQty }).eq('id', item.customer_po_item_id);
                await supabase.from('finished_goods').update({ quantity: item.finished_good.quantity - giveQty }).eq('id', item.finished_good_id);
            }

            const po = customerPOs.find(p => p.id === selectedCustPoId);
            let fullyDispatched = true;
            for (const poItem of po.customer_po_items) {
                const dispatchedSoFar = poItem.dispatched_quantity || 0;
                const processingNow = itemsToProcess.find(i => i.customer_po_item_id === poItem.id)?.give_quantity || 0;
                if (dispatchedSoFar + Number(processingNow) < poItem.quantity) fullyDispatched = false;
            }
            if (fullyDispatched) await supabase.from('customer_pos').update({ status: 'Completed' }).eq('id', selectedCustPoId);

            setSaleMessage(`Sale Bill #${bill_number} approved and dispatched successfully!`);
            setTimeout(() => {
                setSelectedCustPoId('');
                setSaleBillItems([]);
                setSaleBillingView('list');
                fetchSalesData();
            }, 2500);
        } catch (err) {
            setSaleError('Error submitting bill: ' + err.message);
        }
    };

    const handleSalePrint = async (billId) => {
        const { data: bill } = await supabase
            .from('sale_bills')
            .select('*, customer_pos(*, customers(*)), sale_bill_items(*, finished_goods(*))')
            .eq('id', billId)
            .single();
        if (bill) {
            setPrintSaleBill(bill);
            setTimeout(() => { window.print(); setPrintSaleBill(null); }, 500);
        }
    };

    return (
        <div className="space-y-6">
            {/* Print Template */}
            <style>{`
                @media print {
                  body * { visibility: hidden; }
                  #sale-print-section, #sale-print-section * { visibility: visible; }
                  #sale-print-section { position: absolute; left: 0; top: 0; width: 100%; padding: 16px; font-size: 11px; }
                }
            `}</style>

            {printSaleBill && (
                <div id="sale-print-section" className="bg-white text-black" style={{ fontFamily: 'Arial, sans-serif', fontSize: '11px', padding: '16px' }}>
                    <div style={{ textAlign: 'center', borderBottom: '1px solid black', paddingBottom: '4px', marginBottom: '6px', position: 'relative' }}>
                        <div style={{ position: 'absolute', right: 0, top: 0, fontSize: '10px', color: '#555' }}>e-Invoice</div>
                        <div style={{ fontWeight: 'bold', fontSize: '14px' }}>Tax Invoice</div>
                        <div style={{ fontSize: '10px', fontStyle: 'italic' }}>(ORIGINAL FOR RECIPIENT)</div>
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '0' }}>
                        <tbody>
                            <tr>
                                <td style={{ border: '1px solid black', padding: '6px', verticalAlign: 'top', width: '50%' }}>
                                    <div style={{ fontWeight: 'bold', fontSize: '12px' }}>GABRIL INDUSTRIES PRIVATE LIMITED</div>
                                    <div>Factory / Registered Address: B6, 12 &amp; 11,</div>
                                    <div>Gat No. 863, Paramveer Industrial Complex,</div>
                                    <div>Pirangut, Ghulane Indi Area, Mulshi, Pune</div>
                                    <div>MSME NO- MH26B0103407</div>
                                    <div>GSTIN/UIN : 27AAHCG2505J1ZO</div>
                                    <div>State Name : Maharashtra, Code : 27</div>
                                    <div>CIN : U28999PN2018PTC175718</div>
                                    <div>E-Mail : accounts@gabril.in</div>
                                </td>
                                <td style={{ border: '1px solid black', padding: '0', verticalAlign: 'top', width: '50%' }}>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', height: '100%' }}>
                                        <tbody>
                                            <tr>
                                                <td style={{ borderBottom: '1px solid black', borderRight: '1px solid black', padding: '4px 6px', width: '50%' }}>
                                                    <div style={{ fontSize: '9px', color: '#666' }}>Invoice No.</div>
                                                    <div style={{ fontWeight: 'bold' }}>{printSaleBill.bill_number}</div>
                                                </td>
                                                <td style={{ borderBottom: '1px solid black', padding: '4px 6px', width: '50%' }}>
                                                    <div style={{ fontSize: '9px', color: '#666' }}>Dated</div>
                                                    <div style={{ fontWeight: 'bold' }}>{printSaleBill.invoice_date ? new Date(printSaleBill.invoice_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}</div>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td style={{ borderBottom: '1px solid black', borderRight: '1px solid black', padding: '4px 6px' }}>
                                                    <div style={{ fontSize: '9px', color: '#666' }}>Buyer's Order No.</div>
                                                    <div style={{ fontWeight: 'bold' }}>{printSaleBill.customer_pos?.po_number}</div>
                                                </td>
                                                <td style={{ borderBottom: '1px solid black', padding: '4px 6px' }}>
                                                    <div style={{ fontSize: '9px', color: '#666' }}>Mode/Terms of Payment</div>
                                                    <div style={{ fontWeight: 'bold' }}>45 Days</div>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td style={{ borderRight: '1px solid black', padding: '4px 6px' }}>
                                                    <div style={{ fontSize: '9px', color: '#666' }}>Dispatched through</div>
                                                    <div style={{ fontWeight: 'bold' }}>Gabril Industries Pvt Ltd</div>
                                                </td>
                                                <td style={{ padding: '4px 6px' }}>
                                                    <div style={{ fontSize: '9px', color: '#666' }}>Destination</div>
                                                    <div style={{ fontWeight: 'bold' }}>{printSaleBill.customer_pos?.customers?.address?.split(',').slice(-2).join(', ') || '-'}</div>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                    <table style={{ width: '100%', borderCollapse: 'collapse', borderTop: 'none', marginBottom: '0' }}>
                        <tbody>
                            <tr>
                                <td style={{ border: '1px solid black', borderTop: 'none', padding: '6px', verticalAlign: 'top', width: '50%' }}>
                                    <div style={{ fontWeight: 'bold', fontSize: '10px', textTransform: 'uppercase', marginBottom: '2px' }}>Consignee (Ship to)</div>
                                    <div style={{ fontWeight: 'bold' }}>{printSaleBill.customer_pos?.customers?.name}</div>
                                    <div>{printSaleBill.customer_pos?.customers?.address}</div>
                                    <div>GSTIN/UIN : {printSaleBill.customer_pos?.customers?.gstin || 'N/A'}</div>
                                    <div>State Name : Maharashtra, Code : 27</div>
                                    <div>Contact : {printSaleBill.customer_pos?.customers?.phone || 'N/A'}</div>
                                </td>
                                <td style={{ border: '1px solid black', borderTop: 'none', padding: '6px', verticalAlign: 'top', width: '50%' }}>
                                    <div style={{ fontWeight: 'bold', fontSize: '10px', textTransform: 'uppercase', marginBottom: '2px' }}>Buyer (Bill to)</div>
                                    <div style={{ fontWeight: 'bold' }}>{printSaleBill.customer_pos?.customers?.name}</div>
                                    <div>{printSaleBill.customer_pos?.customers?.address}</div>
                                    <div>GSTIN/UIN : {printSaleBill.customer_pos?.customers?.gstin || 'N/A'}</div>
                                    <div>State Name : Maharashtra, Code : 27</div>
                                    <div>Contact : {printSaleBill.customer_pos?.customers?.phone || 'N/A'}</div>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                    <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '8px' }}>
                        <thead>
                            <tr style={{ backgroundColor: '#f0f0f0' }}>
                                <th style={{ border: '1px solid black', padding: '4px', textAlign: 'center', width: '4%' }}>Sl No.</th>
                                <th style={{ border: '1px solid black', padding: '4px', textAlign: 'left', width: '35%' }}>Description of Goods</th>
                                <th style={{ border: '1px solid black', padding: '4px', textAlign: 'center', width: '10%' }}>HSN/SAC</th>
                                <th style={{ border: '1px solid black', padding: '4px', textAlign: 'center', width: '8%' }}>GST Rate</th>
                                <th style={{ border: '1px solid black', padding: '4px', textAlign: 'center', width: '12%' }}>Quantity</th>
                                <th style={{ border: '1px solid black', padding: '4px', textAlign: 'right', width: '10%' }}>Rate</th>
                                <th style={{ border: '1px solid black', padding: '4px', textAlign: 'center', width: '5%' }}>per</th>
                                <th style={{ border: '1px solid black', padding: '4px', textAlign: 'right', width: '16%' }}>Amount</th>
                            </tr>
                        </thead>
                        <tbody>
                            {printSaleBill.sale_bill_items?.map((item, idx) => (
                                <tr key={idx}>
                                    <td style={{ border: '1px solid black', padding: '6px 4px', textAlign: 'center', verticalAlign: 'top' }}>{idx + 1}</td>
                                    <td style={{ border: '1px solid black', padding: '6px 4px', verticalAlign: 'top' }}>
                                        <div style={{ fontWeight: 'bold' }}>{item.finished_goods?.name}</div>
                                        <div>Part No. {item.finished_goods?.part_number}</div>
                                    </td>
                                    <td style={{ border: '1px solid black', padding: '6px 4px', textAlign: 'center', verticalAlign: 'top' }}>{item.finished_goods?.hsn_no || '-'}</td>
                                    <td style={{ border: '1px solid black', padding: '6px 4px', textAlign: 'center', verticalAlign: 'top' }}>{printSaleBill.gst_percent} %</td>
                                    <td style={{ border: '1px solid black', padding: '6px 4px', textAlign: 'center', verticalAlign: 'top' }}>{item.quantity} NOS</td>
                                    <td style={{ border: '1px solid black', padding: '6px 4px', textAlign: 'right', verticalAlign: 'top' }}>{Number(item.rate).toFixed(2)}</td>
                                    <td style={{ border: '1px solid black', padding: '6px 4px', textAlign: 'center', verticalAlign: 'top' }}>NOS</td>
                                    <td style={{ border: '1px solid black', padding: '6px 4px', textAlign: 'right', fontWeight: 'bold', verticalAlign: 'top' }}>{Number(item.amount || (item.quantity * item.rate)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                </tr>
                            ))}
                            <tr>
                                <td colSpan={6} style={{ border: '1px solid black', padding: '4px', textAlign: 'right', fontWeight: 'bold', fontStyle: 'italic' }}>OUTPUT CGST @ {Number(printSaleBill.gst_percent) / 2}%</td>
                                <td style={{ border: '1px solid black', padding: '4px', textAlign: 'center' }}>{Number(printSaleBill.gst_percent) / 2} %</td>
                                <td style={{ border: '1px solid black', padding: '4px', textAlign: 'right' }}>{Number(printSaleBill.cgst_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            </tr>
                            <tr>
                                <td colSpan={6} style={{ border: '1px solid black', padding: '4px', textAlign: 'right', fontWeight: 'bold', fontStyle: 'italic' }}>OUTPUT SGST @ {Number(printSaleBill.gst_percent) / 2}%</td>
                                <td style={{ border: '1px solid black', padding: '4px', textAlign: 'center' }}>{Number(printSaleBill.gst_percent) / 2} %</td>
                                <td style={{ border: '1px solid black', padding: '4px', textAlign: 'right' }}>{Number(printSaleBill.sgst_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            </tr>
                        </tbody>
                        <tfoot>
                            <tr style={{ fontWeight: 'bold' }}>
                                <td colSpan={4} style={{ border: '1px solid black', padding: '4px', textAlign: 'right' }}>Total</td>
                                <td style={{ border: '1px solid black', padding: '4px', textAlign: 'center' }}>{printSaleBill.sale_bill_items?.reduce((acc, i) => acc + Number(i.quantity), 0)} NOS</td>
                                <td colSpan={2} style={{ border: '1px solid black', padding: '4px' }}></td>
                                <td style={{ border: '1px solid black', padding: '4px', textAlign: 'right' }}>RS. {Number(printSaleBill.grand_total).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            </tr>
                        </tfoot>
                    </table>
                    <div style={{ border: '1px solid black', borderTop: 'none', padding: '5px 6px', marginBottom: '4px' }}>
                        <span style={{ fontWeight: 'bold' }}>Amount Chargeable (in words) </span>
                        <span style={{ fontStyle: 'italic', fontSize: '10px' }}>E. &amp; O.E</span>
                        <div style={{ fontWeight: 'bold', marginTop: '2px' }}>{numberToWords(printSaleBill.grand_total)}</div>
                    </div>
                    <div style={{ border: '1px solid black', padding: '6px', marginBottom: '4px', fontSize: '10px' }}>
                        <span style={{ fontWeight: 'bold' }}>Tax Amount (in words) : </span>
                        <span style={{ fontWeight: 'bold', textTransform: 'uppercase' }}>{numberToWords(Number(printSaleBill.cgst_amount) + Number(printSaleBill.sgst_amount))}</span>
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <tbody>
                            <tr>
                                <td style={{ border: '1px solid black', padding: '6px', verticalAlign: 'top', width: '55%' }}>
                                    <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Company's Bank Details</div>
                                    <div>A/c Holder's Name : <strong>GABRIL INDUSTRIES PRIVATE LIMITED</strong></div>
                                    <div>Bank Name : <strong>SVC Co-Operative Bank Ltd. (India)</strong></div>
                                    <div>A/c No. : <strong>300002000004077</strong></div>
                                    <div>Branch &amp; IFS Code : <strong>KOTHRUD &amp; SVCB0000104</strong></div>
                                    <div style={{ marginTop: '6px' }}><strong>Company's PAN : AAHCG2505J</strong></div>
                                    <div style={{ marginTop: '6px', fontSize: '9px', color: '#444' }}>
                                        <strong>Declaration:</strong> We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
                                    </div>
                                </td>
                                <td style={{ border: '1px solid black', padding: '6px', textAlign: 'center', verticalAlign: 'top', width: '45%' }}>
                                    <div style={{ fontWeight: 'bold', marginBottom: '40px' }}>for GABRIL INDUSTRIES PRIVATE LIMITED</div>
                                    <div style={{ borderTop: '1px solid black', paddingTop: '4px', fontWeight: 'bold' }}>Authorised Signatory</div>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                    <div style={{ textAlign: 'center', fontSize: '9px', marginTop: '6px', color: '#555' }}>This is a Computer Generated Invoice</div>
                </div>
            )}

            {/* Header */}
            <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <div>
                    <h2 className="text-xl font-bold text-slate-800">Sale Billing</h2>
                    <p className="text-sm text-slate-500">Create dispatch invoices against customer POs</p>
                </div>
                <div className="flex gap-3">
                    <button onClick={() => setSaleBillingView('list')} className={`px-4 py-2 rounded font-bold text-sm transition-colors ${saleBillingView === 'list' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>Bills List</button>
                    <button onClick={() => setSaleBillingView('new')} className={`px-4 py-2 rounded font-bold text-sm transition-colors ${saleBillingView === 'new' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>+ New Dispatch</button>
                </div>
            </div>

            {/* LIST VIEW */}
            {saleBillingView === 'list' && (
                <div className="bg-white shadow-sm border border-slate-200 rounded-xl overflow-hidden">
                    <table className="min-w-full divide-y divide-slate-200">
                        <thead className="bg-slate-50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Bill Number</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Customer</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Date</th>
                                <th className="px-6 py-3 text-right text-xs font-bold text-slate-500 uppercase">Grand Total</th>
                                <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Status</th>
                                <th className="px-6 py-3 text-right text-xs font-bold text-slate-500 uppercase">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-slate-200 text-sm">
                            {saleBills.length === 0 ? (
                                <tr><td colSpan="6" className="px-6 py-8 text-center text-slate-500">No sale bills found.</td></tr>
                            ) : saleBills.map(bill => (
                                <tr key={bill.id} className="hover:bg-slate-50">
                                    <td className="px-6 py-4 font-bold text-teal-700">{bill.bill_number}</td>
                                    <td className="px-6 py-4 text-slate-700">{bill.customer_pos?.customers?.name}</td>
                                    <td className="px-6 py-4 text-slate-500">{bill.invoice_date ? new Date(bill.invoice_date).toLocaleDateString() : '-'}</td>
                                    <td className="px-6 py-4 text-right font-bold text-slate-900">₹{Number(bill.grand_total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                    <td className="px-6 py-4 text-center">
                                        <span className="px-2 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">{bill.status}</span>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <button onClick={() => handleSalePrint(bill.id)} className="text-slate-400 hover:text-teal-700 p-2 rounded hover:bg-teal-50 transition-all flex items-center gap-1 ml-auto">
                                            <Printer size={16} /> <span className="text-xs font-bold">Print</span>
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* NEW DISPATCH VIEW */}
            {saleBillingView === 'new' && (
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                    <h2 className="text-sm font-bold text-slate-800 mb-4 uppercase">Select Customer PO to Dispatch Against</h2>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-2">
                            <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">Customer PO *</label>
                            <select value={selectedCustPoId} onChange={(e) => handleCustPoSelect(e.target.value)} className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 font-medium text-slate-700">
                                <option value="">-- Select a Customer PO --</option>
                                {customerPOs.filter(p => p.status !== 'Completed').map(po => (
                                    <option key={po.id} value={po.id}>{po.po_number} — {po.customers?.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">Invoice Date *</label>
                            <input type="date" value={saleBillForm.invoice_date} onChange={e => setSaleBillForm({...saleBillForm, invoice_date: e.target.value})} className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 font-medium" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">GST % *</label>
                            <input type="number" value={saleBillForm.gst_percent} onChange={e => setSaleBillForm({...saleBillForm, gst_percent: e.target.value})} className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 font-medium" min="0" max="28" step="0.1" />
                        </div>
                    </div>
                </div>
            )}

            {saleBillingView === 'new' && selectedCustPoId && (
                <form onSubmit={submitSaleBill} className="bg-white shadow-lg border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-teal-900 border-b border-teal-800 px-6 py-4 flex items-center justify-between">
                        <h3 className="font-bold text-white uppercase tracking-wider text-sm flex items-center gap-2">
                            <ShoppingCart size={18} /> Dispatch Items
                        </h3>
                    </div>

                    {saleError && (
                        <div className="m-6 p-4 rounded-md bg-red-50 text-red-800 border border-red-200 flex items-start gap-3">
                            <AlertCircle size={20} className="mt-0.5 flex-shrink-0" />
                            <div><p className="font-bold mb-1">Error</p><p className="text-sm">{saleError}</p></div>
                        </div>
                    )}
                    {saleMessage && (
                        <div className="m-6 p-4 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-start gap-3">
                            <CheckCircle size={20} className="mt-0.5 flex-shrink-0" />
                            <div><p className="font-bold mb-1">Success</p><p className="text-sm">{saleMessage}</p></div>
                        </div>
                    )}

                    <div className="p-6 space-y-6">
                        <table className="min-w-full border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b">
                                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase">Item</th>
                                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-500 uppercase">Ordered</th>
                                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-500 uppercase">Dispatched</th>
                                    <th className="px-4 py-3 text-center text-xs font-bold text-slate-500 uppercase">Stock</th>
                                    <th className="px-4 py-3 text-right text-xs font-bold text-slate-500 uppercase">Rate (₹)</th>
                                    <th className="px-4 py-3 text-right text-xs font-bold text-slate-500 uppercase w-48">Dispatch Qty</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {saleBillItems.map((item, idx) => {
                                    const remaining = item.ordered_qty - item.dispatched_qty;
                                    const stock = item.finished_good?.quantity || 0;
                                    return (
                                        <tr key={idx}>
                                            <td className="px-4 py-4">
                                                <div className="font-bold text-slate-800">{item.finished_good?.name}</div>
                                                <div className="text-xs text-slate-500">Part: {item.finished_good?.part_number}</div>
                                            </td>
                                            <td className="px-4 py-4 text-center font-medium">{item.ordered_qty}</td>
                                            <td className="px-4 py-4 text-center font-medium text-amber-600">{item.dispatched_qty}</td>
                                            <td className="px-4 py-4 text-center font-medium text-emerald-600">{stock}</td>
                                            <td className="px-4 py-4 text-right font-medium text-slate-700">₹{Number(item.rate).toFixed(2)}</td>
                                            <td className="px-4 py-4 text-right">
                                                <input
                                                    type="number" min="0" max={Math.min(remaining, stock)}
                                                    value={item.give_quantity}
                                                    onChange={e => handleSaleBillItemChange(idx, e.target.value)}
                                                    placeholder={`Max ${Math.min(remaining, stock)}`}
                                                    className="w-full px-3 py-2 border rounded-md shadow-inner text-right font-bold focus:ring-2 focus:ring-teal-500"
                                                    disabled={remaining === 0 || stock === 0}
                                                />
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <div className="bg-slate-100 p-6 border-t border-slate-200 flex justify-between items-center">
                        <div className="text-sm text-slate-600">
                            <span className="font-bold">Est. Subtotal: </span>
                            ₹{saleBillItems.reduce((acc, i) => acc + (Number(i.give_quantity) || 0) * Number(i.rate), 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            <span className="ml-4 font-bold">GST ({saleBillForm.gst_percent}%): </span>
                            ₹{(saleBillItems.reduce((acc, i) => acc + (Number(i.give_quantity) || 0) * Number(i.rate), 0) * Number(saleBillForm.gst_percent) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-3 rounded-md font-bold shadow-lg transition-all flex items-center gap-2">
                            Approve &amp; Dispatch
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
}
