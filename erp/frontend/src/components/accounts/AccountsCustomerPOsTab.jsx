import React, { useState } from 'react';
import { supabase } from '../../supabaseClient';

export default function AccountsCustomerPOsTab({ customers, finishedGoods, customerPOs, fetchSalesData }) {
    const [showAddCustomer, setShowAddCustomer] = useState(false);
    const [customerForm, setCustomerForm] = useState({ name: '', gstin: '', address: '', phone: '', bank_details: '' });

    const [showAddPO, setShowAddPO] = useState(false);
    const [poForm, setPoForm] = useState({ customer_id: '', po_number: '' });
    const [poItems, setPoItems] = useState([]);

    const handleAddCustomer = async (e) => {
        e.preventDefault();
        const { error } = await supabase.from('customers').insert([customerForm]);
        if (!error) {
            setShowAddCustomer(false);
            setCustomerForm({ name: '', gstin: '', address: '', phone: '', bank_details: '' });
            fetchSalesData();
            alert('Customer added successfully!');
        } else {
            alert('Error adding customer: ' + error.message);
        }
    };

    const addPoItemRow = () => {
        setPoItems([...poItems, { finished_good_id: '', quantity: '', rate: '', discount: '0' }]);
    };

    const handlePoItemChange = (index, field, value) => {
        const updated = [...poItems];
        updated[index][field] = value;
        if (field === 'finished_good_id') {
            const fg = finishedGoods.find(g => g.id === value);
            if (fg) updated[index].rate = fg.rate;
        }
        setPoItems(updated);
    };

    const submitCustomerPo = async (e) => {
        e.preventDefault();
        if (!poForm.customer_id || !poForm.po_number || poItems.length === 0) {
            alert('Please fill all fields and add at least one item.');
            return;
        }
        try {
            const { data: poData, error: poError } = await supabase.from('customer_pos').insert([{
                customer_id: poForm.customer_id,
                po_number: poForm.po_number,
                status: 'Pending'
            }]).select();

            if (poError) throw poError;

            const itemsToInsert = poItems.map(item => ({
                customer_po_id: poData[0].id,
                finished_good_id: item.finished_good_id,
                quantity: Number(item.quantity),
                rate: Number(item.rate),
                discount: Number(item.discount || 0)
            }));

            const { error: itemsError } = await supabase.from('customer_po_items').insert(itemsToInsert);
            if (itemsError) throw itemsError;

            setShowAddPO(false);
            setPoForm({ customer_id: '', po_number: '' });
            setPoItems([]);
            fetchSalesData();
            alert('Customer PO created successfully!');
        } catch (error) {
            alert('Error creating PO: ' + error.message);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <div>
                    <h2 className="text-xl font-bold text-slate-800">Customer Purchase Orders</h2>
                    <p className="text-sm text-slate-500">Manage customers and their incoming orders</p>
                </div>
                <div className="flex gap-4">
                    <button onClick={() => setShowAddCustomer(true)} className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded shadow transition-colors font-bold text-sm">
                        + Add Customer
                    </button>
                    <button onClick={() => setShowAddPO(true)} className="bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded shadow transition-colors font-bold text-sm">
                        + Create Customer PO
                    </button>
                </div>
            </div>

            {/* Add Customer Modal */}
            {showAddCustomer && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
                        <div className="bg-slate-800 px-6 py-4 flex justify-between items-center">
                            <h3 className="font-bold text-white uppercase tracking-wider text-sm">Add New Customer</h3>
                            <button onClick={() => setShowAddCustomer(false)} className="text-slate-400 hover:text-white">✕</button>
                        </div>
                        <form onSubmit={handleAddCustomer} className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Name *</label>
                                <input required type="text" value={customerForm.name} onChange={e => setCustomerForm({...customerForm, name: e.target.value})} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">GSTIN</label>
                                <input type="text" value={customerForm.gstin} onChange={e => setCustomerForm({...customerForm, gstin: e.target.value})} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Address</label>
                                <textarea value={customerForm.address} onChange={e => setCustomerForm({...customerForm, address: e.target.value})} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500"></textarea>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Phone</label>
                                    <input type="text" value={customerForm.phone} onChange={e => setCustomerForm({...customerForm, phone: e.target.value})} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Bank Details</label>
                                    <input type="text" value={customerForm.bank_details} onChange={e => setCustomerForm({...customerForm, bank_details: e.target.value})} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500" />
                                </div>
                            </div>
                            <div className="pt-4 flex justify-end gap-3">
                                <button type="button" onClick={() => setShowAddCustomer(false)} className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-100 rounded">Cancel</button>
                                <button type="submit" className="bg-teal-600 text-white px-6 py-2 rounded font-bold hover:bg-teal-700 shadow">Save</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Add PO Modal */}
            {showAddPO && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
                        <div className="bg-teal-900 px-6 py-4 flex justify-between items-center">
                            <h3 className="font-bold text-white uppercase tracking-wider text-sm">Create Customer PO</h3>
                            <button onClick={() => setShowAddPO(false)} className="text-teal-300 hover:text-white">✕</button>
                        </div>
                        <div className="p-6 overflow-y-auto flex-1">
                            <div className="grid grid-cols-2 gap-6 mb-6">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Customer *</label>
                                    <select required value={poForm.customer_id} onChange={e => setPoForm({...poForm, customer_id: e.target.value})} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500">
                                        <option value="">Select Customer</option>
                                        {customers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.gstin})</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Customer PO Number *</label>
                                    <input required type="text" value={poForm.po_number} onChange={e => setPoForm({...poForm, po_number: e.target.value})} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500" />
                                </div>
                            </div>
                            <div className="mb-4 flex justify-between items-end border-b pb-2">
                                <h4 className="font-bold text-slate-800">PO Items (Finished Goods)</h4>
                                <button type="button" onClick={addPoItemRow} className="text-sm bg-slate-100 text-slate-700 px-3 py-1 rounded font-bold hover:bg-slate-200">+ Add Item</button>
                            </div>
                            <div className="space-y-4">
                                {poItems.map((item, idx) => (
                                    <div key={idx} className="flex gap-4 items-end bg-slate-50 p-4 rounded border">
                                        <div className="flex-1">
                                            <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Item *</label>
                                            <select required value={item.finished_good_id} onChange={e => handlePoItemChange(idx, 'finished_good_id', e.target.value)} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500">
                                                <option value="">Select Finished Good</option>
                                                {finishedGoods.map(fg => <option key={fg.id} value={fg.id}>{fg.name} - Part: {fg.part_number} (HSN: {fg.hsn_no})</option>)}
                                            </select>
                                        </div>
                                        <div className="w-32">
                                            <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Rate *</label>
                                            <input required type="number" step="0.01" value={item.rate} onChange={e => handlePoItemChange(idx, 'rate', e.target.value)} className="w-full px-3 py-2 border rounded bg-slate-100 focus:ring-2 focus:ring-teal-500" />
                                        </div>
                                        <div className="w-32">
                                            <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Qty *</label>
                                            <input required type="number" value={item.quantity} onChange={e => handlePoItemChange(idx, 'quantity', e.target.value)} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500" />
                                        </div>
                                        <div className="w-32">
                                            <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">Discount (%)</label>
                                            <input type="number" step="0.01" value={item.discount} onChange={e => handlePoItemChange(idx, 'discount', e.target.value)} className="w-full px-3 py-2 border rounded focus:ring-2 focus:ring-teal-500" />
                                        </div>
                                        <button type="button" onClick={() => setPoItems(poItems.filter((_, i) => i !== idx))} className="px-3 py-2 bg-red-100 text-red-600 rounded hover:bg-red-200 font-bold">X</button>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="bg-slate-100 px-6 py-4 border-t flex justify-end gap-3">
                            <button type="button" onClick={() => setShowAddPO(false)} className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-200 rounded">Cancel</button>
                            <button type="button" onClick={submitCustomerPo} className="bg-teal-600 text-white px-6 py-2 rounded font-bold hover:bg-teal-700 shadow">Save PO</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Customer PO List */}
            <div className="bg-white shadow-sm border border-slate-200 rounded-xl overflow-hidden">
                <table className="min-w-full divide-y divide-slate-200">
                    <thead className="bg-slate-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">PO Number</th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Customer</th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Items</th>
                            <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-200 text-sm">
                        {customerPOs.length === 0 ? (
                            <tr><td colSpan="4" className="px-6 py-8 text-center text-slate-500">No customer POs found.</td></tr>
                        ) : customerPOs.map(po => (
                            <tr key={po.id} className="hover:bg-slate-50">
                                <td className="px-6 py-4 font-bold text-teal-700">{po.po_number}</td>
                                <td className="px-6 py-4 text-slate-700">{po.customers?.name}</td>
                                <td className="px-6 py-4 text-slate-500 text-xs">{po.customer_po_items?.length || 0} line items</td>
                                <td className="px-6 py-4">
                                    <span className={`px-2 py-1 rounded-full text-xs font-bold ${po.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                                        {po.status}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
