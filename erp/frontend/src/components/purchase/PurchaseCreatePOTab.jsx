import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../supabaseClient';

export default function PurchaseCreatePOTab({ suppliers, items, purchaseOrders, session, setActiveTab }) {
  const [currentDateTime, setCurrentDateTime] = useState('');
  const [poForm, setPoForm] = useState({
    po_number: '',
    supplier_name: '',
    purchase_ledger: 'Purchase GST @ 18%',
    gst_percent: 18,
    narration: '',
    delivery_date: '',
    delivery_terms: '',
    reference_number: '',
    payment_terms: '45 Days',
    dispatched_through: 'Supplier Transport',
    other_references: '06',
    destination: 'GIPL, Pirangut',
    remarks: '',
    po_type: 'Raw Material'
  });
  const [lineItems, setLineItems] = useState([
    { id: 1, item_name: '', hsn_sac: '', item_description: '', quantity: 1, unit: 'NOS', rate: 0, discount_percent: 0, amount: 0 }
  ]);
  const [poSubmitting, setPoSubmitting] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const timerId = setInterval(() => {
       const now = new Date();
       setCurrentDateTime(now.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }));
    }, 1000);
    return () => clearInterval(timerId);
  }, []);

  useEffect(() => {
    const nextNumber = purchaseOrders.length + 1;
    const formattedNum = String(nextNumber).padStart(3, '0');
    const nextPoStr = `GIPL/PUR/${formattedNum}/2026-27`;
    setPoForm(prev => ({ 
        ...prev, 
        po_number: nextPoStr,
        reference_number: nextPoStr
    }));
  }, [purchaseOrders.length]);

  const calculateLineAmount = (qty, rate, disc) => {
    const total = qty * rate;
    const discount = total * (disc / 100);
    return total - discount;
  };

  const updateLineItem = (index, field, value) => {
    const updated = [...lineItems];
    updated[index][field] = value;
    
    if (field === 'item_name') {
       const selectedItem = items.find(i => i.item_name === value && i.supplier_name === poForm.supplier_name);
       if (selectedItem) {
          updated[index].hsn_sac = selectedItem.hsn_sac || '';
          updated[index].rate = selectedItem.rate || 0;
          updated[index].unit = selectedItem.unit || 'NOS';
       }
    }

    if (['quantity', 'rate', 'discount_percent', 'item_name'].includes(field)) {
       updated[index].amount = calculateLineAmount(
         updated[index].quantity, 
         updated[index].rate, 
         updated[index].discount_percent
       );
    }
    setLineItems(updated);
  };

  const addLineItem = () => {
    setLineItems([
      ...lineItems,
      { id: Date.now(), item_name: '', hsn_sac: '', item_description: '', quantity: 1, unit: 'NOS', rate: 0, discount_percent: 0, amount: 0 }
    ]);
  };

  const removeLineItem = (index) => {
    const updated = lineItems.filter((_, i) => i !== index);
    setLineItems(updated);
  };

  const calculateTotals = () => {
    const subtotal = lineItems.reduce((sum, item) => sum + Number(item.amount), 0);
    const tax = subtotal * (poForm.gst_percent / 100);
    return { subtotal, tax, grandTotal: subtotal + tax };
  };

  const handleCreatePO = async (e) => {
    e.preventDefault();
    setPoSubmitting(true);
    setMessage('');
    
    try {
      const totals = calculateTotals();
      
      const { data: poData, error: poError } = await supabase.from('purchase_orders').insert([{
        po_number: poForm.po_number,
        po_date: new Date().toISOString(),
        supplier_name: poForm.supplier_name,
        purchase_ledger: poForm.purchase_ledger,
        gst_percent: poForm.gst_percent,
        narration: poForm.narration,
        delivery_date: poForm.delivery_date,
        delivery_terms: poForm.delivery_terms,
        reference_number: poForm.reference_number,
        payment_terms: poForm.payment_terms,
        dispatched_through: poForm.dispatched_through,
        other_references: poForm.other_references,
        destination: poForm.destination,
        remarks: poForm.remarks,
        po_type: poForm.po_type,
        total_amount: totals.subtotal,
        tax_amount: totals.tax,
        grand_total: totals.grandTotal,
        status: 'open',
        created_by: session.user.id
      }]).select();

      if (poError) throw poError;

      const poId = poData[0].id;

      const itemsToInsert = lineItems.map(item => ({
        po_id: poId,
        item_name: item.item_name,
        item_description: item.item_description,
        quantity: item.quantity,
        unit: item.unit,
        rate: item.rate,
        discount_percent: item.discount_percent,
        amount: item.amount
      }));

      const { error: itemsError } = await supabase.from('po_items').insert(itemsToInsert);
      
      if (itemsError) throw itemsError;

      setMessage('Purchase Order created successfully!');
      
      setPoForm({ ...poForm, supplier_name: '', narration: '', delivery_date: '', delivery_terms: '', remarks: '' });
      setLineItems([{ id: Date.now(), item_name: '', hsn_sac: '', item_description: '', quantity: 1, unit: 'NOS', rate: 0, discount_percent: 0, amount: 0 }]);
      setActiveTab('orders');
      
    } catch (error) {
      setMessage(`Error: ${error.message}`);
    } finally {
      setPoSubmitting(false);
    }
  };

  const { subtotal, tax, grandTotal } = calculateTotals();

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-slate-800">Create Purchase Order</h2>
      {message && (
        <div className={`p-4 rounded-md ${message.includes('Error') ? 'bg-red-50 text-red-800' : 'bg-cyan-50 text-cyan-800'} border flex items-center gap-2`}>
          {message.includes('Error') ? <AlertCircle size={20} /> : <CheckCircle size={20} />}
          {message}
        </div>
      )}
      <form onSubmit={handleCreatePO} className="bg-white shadow-sm border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 bg-slate-50">
          <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Supplier Name</label>
                <select required value={poForm.supplier_name} onChange={e => {
                    setPoForm({...poForm, supplier_name: e.target.value});
                    const resetLines = lineItems.map(m => ({...m, item_name:'', hsn_sac:'', rate:0}));
                    setLineItems(resetLines);
                }} className="w-full px-3 py-2 border border-slate-300 rounded-lg shadow-sm focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm">
                  <option value="">Select Supplier to Load Items</option>
                  {suppliers.map(s => <option key={s.id} value={s.name}>{s.name} {s.gst_number ? `(${s.gst_number})` : ''}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">PO Category</label>
                  <select value={poForm.po_type} onChange={e => {
                    const isRaw = e.target.value === 'Raw Material';
                    setPoForm({...poForm, po_type: e.target.value, other_references: isRaw ? '06' : 'GIPL/PUR/F07'});
                  }} className="w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-cyan-500 sm:text-sm">
                    <option value="Raw Material">Raw Material</option>
                    <option value="Others">Others</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Reference No.</label>
                  <input type="text" required value={poForm.reference_number} onChange={e => setPoForm({...poForm, reference_number: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-cyan-500 sm:text-sm" />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Expected Delivery Date</label>
                  <input type="date" value={poForm.delivery_date} onChange={e => setPoForm({...poForm, delivery_date: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-cyan-500 sm:text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Delivery Terms</label>
                  <select value={poForm.delivery_terms} onChange={e => setPoForm({...poForm, delivery_terms: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-cyan-500 sm:text-sm">
                    <option value="">Select Term</option>
                    <option value="Door Delivery, GIPL, Pirangut">Door Delivery</option>
                    <option value="Pickup delivery">Pickup delivery</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Dispatched Through</label>
                  <input type="text" value={poForm.dispatched_through} onChange={e => setPoForm({...poForm, dispatched_through: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-cyan-500 sm:text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Mode/Terms of Payment</label>
                  <input type="text" value={poForm.payment_terms} onChange={e => setPoForm({...poForm, payment_terms: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-cyan-500 sm:text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Destination</label>
                  <input type="text" value={poForm.destination} onChange={e => setPoForm({...poForm, destination: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-cyan-500 sm:text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Special Remarks (E.g. Repeat PO)</label>
                  <input type="text" value={poForm.remarks} onChange={e => setPoForm({...poForm, remarks: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-cyan-500 sm:text-sm" />
                </div>
              </div>
          </div>
          
          <div className="space-y-4 bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">System PO Number</label>
                  <input type="text" readOnly disabled value={poForm.po_number} className="w-full px-3 py-2 border border-slate-200 bg-slate-100 rounded-md shadow-inner text-slate-500 font-bold sm:text-sm cursor-not-allowed" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">System Authorized Date</label>
                  <input type="text" readOnly disabled value={currentDateTime} placeholder="Connecting to time server..." className="w-full px-3 py-2 border border-slate-200 bg-slate-100 rounded-md shadow-inner text-slate-500 font-medium sm:text-sm cursor-not-allowed" />
                </div>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Purchase Ledger / GST %</label>
                <div className="flex gap-2">
                  <select required value={poForm.purchase_ledger} onChange={e => setPoForm({...poForm, purchase_ledger: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm">
                    <option value="Purchase IGST">Purchase IGST</option>
                    <option value="Purchase SGST/CGST">Purchase SGST/CGST</option>
                  </select>
                  <select required value={poForm.gst_percent} onChange={e => setPoForm({...poForm, gst_percent: Number(e.target.value)})} className="w-24 px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm">
                    <option value="0">0%</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </select>
                </div>
              </div>
          </div>
        </div>

        <div className="p-6">
          <div className="flex justify-between items-end mb-4">
             <h3 className="text-lg font-bold text-slate-800">Linked Supplier Items</h3>
             {!poForm.supplier_name && <p className="text-xs text-amber-600 bg-amber-50 px-3 py-1 rounded-full border border-amber-200 font-medium">Select a supplier above to autofill item rates.</p>}
          </div>
          
          <datalist id="supplier-items-list">
              {items.filter(i => i.supplier_name === poForm.supplier_name).map(i => (
                  <option key={i.id} value={i.item_name} />
              ))}
          </datalist>

          <div className="overflow-x-auto overflow-y-visible pb-4">
            <table className="min-w-full divide-y divide-slate-200">
              <thead>
                <tr>
                  <th className="px-2 py-2 text-left text-xs font-bold text-slate-500 uppercase">Item Name / HSN</th>
                  <th className="px-2 py-2 text-left text-xs font-bold text-slate-500 uppercase w-24">Qty</th>
                  <th className="px-2 py-2 text-left text-xs font-bold text-slate-500 uppercase w-20">Unit</th>
                  <th className="px-2 py-2 text-right text-xs font-bold text-slate-500 uppercase w-28">Rate (₹)</th>
                  <th className="px-2 py-2 text-right text-xs font-bold text-slate-500 uppercase w-20">Disc %</th>
                  <th className="px-2 py-2 text-right text-xs font-bold text-slate-500 uppercase w-32">Amount</th>
                  <th className="px-2 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lineItems.map((item, index) => (
                  <tr key={item.id} className="group">
                    <td className="px-2 py-3 align-top relative">
                      <input 
                        type="text" 
                        required 
                        list="supplier-items-list"
                        value={item.item_name} 
                        onChange={e => updateLineItem(index, 'item_name', e.target.value)} 
                        placeholder="Search registered item..." 
                        className="w-full px-2 py-1.5 border border-slate-300 rounded focus:ring-2 focus:outline-none focus:ring-cyan-500 sm:text-sm font-semibold text-slate-800" 
                        disabled={!poForm.supplier_name}
                      />
                      <div className="flex gap-2 mt-1.5">
                         <input type="text" value={item.hsn_sac} onChange={e => updateLineItem(index, 'hsn_sac', e.target.value)} placeholder="HSN/SAC Code" className="w-[100px] px-2 py-1 border border-slate-200 rounded sm:text-xs text-slate-600 bg-slate-50" />
                         <input type="text" value={item.item_description} onChange={e => updateLineItem(index, 'item_description', e.target.value)} placeholder="Description (optional)" className="flex-1 w-full px-2 py-1 border border-slate-200 rounded sm:text-xs text-slate-500 bg-slate-50" />
                      </div>
                    </td>
                    <td className="px-2 py-3 align-top"><input type="number" required min={item.unit === 'NOS' ? "1" : "0.01"} step={item.unit === 'NOS' ? '1' : '0.01'} value={item.quantity} onChange={e => updateLineItem(index, 'quantity', Number(e.target.value))} className="w-full px-2 py-1.5 border border-slate-300 rounded focus:ring-cyan-500 sm:text-sm font-medium" /></td>
                    <td className="px-2 py-3 align-top">
                      <select value={item.unit} onChange={e => updateLineItem(index, 'unit', e.target.value)} className="w-full px-2 py-1.5 border border-slate-300 rounded focus:ring-cyan-500 sm:text-sm font-medium">
                        <option value="NOS">NOS</option>
                        <option value="LITRES">LITRES</option>
                        <option value="KG">KG</option>
                        <option value="Grams">Grams</option>
                      </select>
                    </td>
                    <td className="px-2 py-3 align-top"><input type="number" required min="0" step="0.01" value={item.rate} onChange={e => updateLineItem(index, 'rate', Number(e.target.value))} className="w-full px-2 py-1.5 text-right border border-slate-300 rounded focus:ring-cyan-500 sm:text-sm font-medium text-cyan-800" /></td>
                    <td className="px-2 py-3 align-top"><input type="number" min="0" max="100" step="0.1" value={item.discount_percent} onChange={e => updateLineItem(index, 'discount_percent', Number(e.target.value))} className="w-full px-2 py-1.5 text-right border border-slate-300 rounded focus:ring-cyan-500 sm:text-sm" /></td>
                    <td className="px-2 py-3 align-top text-right font-black text-slate-900 bg-slate-50 rounded shadow-inner">₹{item.amount.toFixed(2)}</td>
                    <td className="px-2 py-3 align-top pr-0">
                      {lineItems.length > 1 && (
                        <button type="button" onClick={() => removeLineItem(index)} className="text-red-400 hover:text-red-600 disabled:opacity-50 p-1 bg-red-50 rounded hover:bg-red-100 transition-colors"><Trash2 size={16} /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={addLineItem} className="mt-4 flex items-center gap-1 text-sm bg-slate-800 text-white px-3 py-1.5 rounded shadow-sm hover:bg-slate-900 font-medium transition-colors"><Plus size={16} /> Add Item Row</button>
        </div>

        <div className="bg-slate-50 p-6 border-t border-slate-200">
          <div className="flex flex-col md:flex-row justify-between gap-6">
            <div className="flex-grow">
              <label className="block text-sm font-medium text-slate-700 mb-1">Narration / Notes</label>
              <textarea rows="3" value={poForm.narration} onChange={e => setPoForm({...poForm, narration: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm"></textarea>
            </div>
            <div className="w-full md:w-72 space-y-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex justify-between text-sm text-slate-600"><span>Taxable Value:</span> <span className="font-bold">₹{subtotal.toFixed(2)}</span></div>
              <div className="flex justify-between text-sm text-slate-600"><span>GST Tax ({poForm.gst_percent}%):</span> <span className="font-bold">₹{tax.toFixed(2)}</span></div>
              <div className="flex justify-between text-xl font-black text-cyan-800 pt-3 border-t-2 border-cyan-100"><span>Total:</span> <span>₹{grandTotal.toFixed(2)}</span></div>
            </div>
          </div>
          <div className="mt-6 flex justify-end">
            <button type="submit" disabled={poSubmitting || !poForm.supplier_name} className="bg-cyan-600 hover:bg-cyan-700 text-white px-8 py-3 rounded-lg font-bold shadow-md transition-colors disabled:opacity-70 disabled:cursor-not-allowed text-lg">
              {poSubmitting ? 'Finalizing PO...' : 'Secure & Issue Purchase Order'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
