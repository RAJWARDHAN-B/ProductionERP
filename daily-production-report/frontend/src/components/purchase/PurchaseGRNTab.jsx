import React, { useState, useEffect } from 'react';
import { CheckCircle, ClipboardList } from 'lucide-react';
import { supabase } from '../../supabaseClient';

export default function PurchaseGRNTab({ purchaseOrders, grnEntries, fetchGrns, fetchPurchaseOrders, session, setActiveTab }) {
  const [grnForm, setGrnForm] = useState({ 
    grn_number: '', 
    grn_date: new Date().toISOString().split('T')[0], 
    po_id: '', 
    supplier_name: '', 
    narration: '', 
    challan_number: '' 
  });
  const [grnItems, setGrnItems] = useState([]);
  const [grnSubmitting, setGrnSubmitting] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const nextNumber = grnEntries.length + 1;
    const formattedNum = String(nextNumber).padStart(3, '0');
    setGrnForm(prev => ({
        ...prev,
        grn_number: `GIPL/GRN/${formattedNum}/2026-27`
    }));
  }, [grnEntries.length]);

  const loadPoForGrn = async (poId) => {
    setGrnForm({ ...grnForm, po_id: poId });
    if (!poId) { setGrnItems([]); return; }
    
    const { data } = await supabase.from('purchase_orders').select('supplier_name, po_items(*)').eq('id', poId).single();
    if (data) {
      setGrnForm(prev => ({ ...prev, supplier_name: data.supplier_name }));
      setGrnItems(data.po_items.map(item => ({
        item_name: item.item_name,
        item_description: item.item_description,
        quantity: item.quantity, 
        unit: item.unit,
        rate: item.rate,
        amount: item.amount
      })));
    }
  };

  const submitGrn = async (e) => {
    e.preventDefault();
    setGrnSubmitting(true);
    try {
      const total_amount = grnItems.reduce((acc, item) => acc + (item.quantity * item.rate), 0);
      const total_quantity = grnItems.reduce((acc, item) => acc + Number(item.quantity), 0);
      
      const { data: pastGrns } = await supabase.from('grn_entries').select('id').eq('po_id', grnForm.po_id);
      let pastReceived = {};
      if (pastGrns && pastGrns.length > 0) {
          const pastGrnIds = pastGrns.map(g => g.id);
          const { data: pastItems } = await supabase.from('grn_items').select('*').in('grn_id', pastGrnIds);
          if (pastItems) {
              pastItems.forEach(item => {
                  pastReceived[item.item_name] = (pastReceived[item.item_name] || 0) + Number(item.quantity);
              });
          }
      }
      
      let isExcess = false;
      let isPartial = false;
      const { data: poData } = await supabase.from('purchase_orders').select('po_items(*), status').eq('id', grnForm.po_id).single();
      
      if (poData && poData.po_items) {
          poData.po_items.forEach(poItem => {
              const currentGrnItem = grnItems.find(gi => gi.item_name === poItem.item_name);
              const currentQty = currentGrnItem ? Number(currentGrnItem.quantity) : 0;
              const pastQty = pastReceived[poItem.item_name] || 0;
              const totalAfterGrn = pastQty + currentQty;

              if (totalAfterGrn > poItem.quantity) isExcess = true;
              if (totalAfterGrn < poItem.quantity) isPartial = true;
          });
      }

      if (isExcess) {
          alert('received goods > PO, kindly amend po quantity');
          setGrnSubmitting(false);
          return;
      }

      const { data: grnData, error: grnError } = await supabase.from('grn_entries').insert([{
        grn_number: grnForm.grn_number,
        grn_date: grnForm.grn_date,
        po_id: grnForm.po_id,
        supplier_name: grnForm.supplier_name,
        challan_number: grnForm.challan_number,
        narration: grnForm.narration,
        total_quantity,
        total_amount,
        created_by: session.user.id
      }]).select();

      if (grnError) throw grnError;

      const itemsToInsert = grnItems.map(item => ({
        grn_id: grnData[0].id,
        item_name: item.item_name,
        quantity: item.quantity,
        unit: item.unit,
        rate: item.rate,
        amount: item.quantity * item.rate
      }));

      await supabase.from('grn_items').insert(itemsToInsert);
      
      let newPoStatus = 'closed';
      if (isPartial) newPoStatus = 'open';
      
      await supabase.from('purchase_orders').update({ status: newPoStatus }).eq('id', grnForm.po_id);
      
      setMessage('GRN recorded successfully!');
      setTimeout(() => { setMessage(''); setActiveTab('orders'); fetchGrns(); fetchPurchaseOrders(); }, 3000);
    } catch (err) {
      alert("Error: " + err.message);
    }
    setGrnSubmitting(false);
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-slate-800">Goods Receipt Verification (GRN)</h2>
      {message && (
        <div className="p-4 rounded-md bg-cyan-50 text-cyan-800 border flex items-center gap-2">
          <CheckCircle size={20} /> {message}
        </div>
      )}
      <form onSubmit={submitGrn} className="bg-white shadow-sm border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-6 bg-slate-50">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Select Purchase Order</label>
            <select required value={grnForm.po_id} onChange={(e) => loadPoForGrn(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500">
              <option value="">Awaiting Physical Receipt...</option>
              {purchaseOrders.filter(p => !['closed', 'received'].includes(p.status)).map(po => <option key={po.id} value={po.id}>{po.po_number}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">System GRN Number</label>
            <input type="text" readOnly disabled value={grnForm.grn_number} className="w-full px-3 py-2 border border-slate-200 bg-slate-100 rounded focus:ring-cyan-500 font-bold cursor-not-allowed text-slate-600" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Invoice Number (Challan No.)</label>
            <input type="text" required value={grnForm.challan_number} onChange={e => setGrnForm({...grnForm, challan_number: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Receipt Date</label>
            <input type="date" required value={grnForm.grn_date} onChange={e => setGrnForm({...grnForm, grn_date: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500" />
          </div>
        </div>
        
        {grnItems.length > 0 && (
          <>
            <div className="p-6">
              <h3 className="text-lg font-medium text-slate-800 mb-4 bg-cyan-50 p-2 rounded text-cyan-800 border border-cyan-100 flex items-center gap-2">
                <ClipboardList size={20} /> Verify Incoming Quantities against Original PO
              </h3>
              <table className="min-w-full divide-y divide-slate-200">
                <thead>
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-bold text-slate-500 uppercase">PO Line Item Config</th>
                    <th className="px-3 py-2 text-left text-xs font-bold text-slate-500 uppercase w-48 bg-cyan-50 rounded-tl rounded-tr">Actual Received Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {grnItems.map((item, idx) => (
                    <tr key={idx}>
                      <td className="px-2 py-4">
                          <p className="font-bold text-slate-900 border-l-4 border-slate-300 pl-2">{item.item_name}</p>
                          <p className="text-xs text-slate-500 pl-3 leading-loose">Ordered: <b>{item.quantity} {item.unit}</b> at ₹{item.rate}</p>
                      </td>
                      <td className="px-2 py-4 bg-cyan-50/30">
                        <div className="flex items-center gap-2">
                          <input type="number" required min="0" step={item.unit === 'NOS' ? '1' : '0.01'} value={item.quantity} onChange={(e) => {
                            const newItems = [...grnItems];
                            newItems[idx].quantity = e.target.value;
                            setGrnItems(newItems);
                          }} className="w-full px-3 py-2 text-lg border-2 border-cyan-300 rounded focus:ring-cyan-500 bg-white font-black text-center text-cyan-900" />
                          <span className="font-bold text-slate-600">{item.unit}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="bg-slate-50 p-6 border-t border-slate-200 flex flex-col items-end">
              <div className="w-full max-w-lg mb-4">
                <label className="block text-sm font-medium text-slate-700 mb-1">Quality Control / Inspector Notes</label>
                <input type="text" value={grnForm.narration} onChange={e => setGrnForm({...grnForm, narration: e.target.value})} placeholder="Pass/Fail specs, damages, specific bin locations..." className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500" />
              </div>
              <button type="submit" disabled={grnSubmitting} className="w-full max-w-lg bg-cyan-600 hover:bg-cyan-700 text-white px-6 py-3 rounded-md font-bold shadow-sm transition-colors text-lg flex items-center justify-center gap-2 border-b-4 border-cyan-900">
                <CheckCircle size={20} /> {grnSubmitting ? 'Locking Record...' : 'Confirm Goods Receipt & Move to Accounts'}
              </button>
            </div>
          </>
        )}
      </form>

      <div className="mt-8 bg-white shadow-sm border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50">
          <h3 className="font-bold text-slate-800">Recent GRNs</h3>
        </div>
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Date</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">GRN No</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">PO No</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Supplier</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Total Qty</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-200 text-sm">
            {grnEntries.map(grn => (
              <tr key={grn.id} className="hover:bg-slate-50">
                <td className="px-6 py-4 whitespace-nowrap text-slate-600">{new Date(grn.grn_date).toLocaleDateString()}</td>
                <td className="px-6 py-4 whitespace-nowrap font-medium text-slate-900">{grn.grn_number}</td>
                <td className="px-6 py-4 whitespace-nowrap text-slate-600">{grn.purchase_orders?.po_number || 'N/A'}</td>
                <td className="px-6 py-4 whitespace-nowrap text-slate-600">{grn.supplier_name}</td>
                <td className="px-6 py-4 whitespace-nowrap font-medium">{grn.total_quantity}</td>
              </tr>
            ))}
            {grnEntries.length === 0 && (
              <tr><td colSpan="5" className="px-6 py-8 text-center text-slate-500 font-medium">No GRNs recorded.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
