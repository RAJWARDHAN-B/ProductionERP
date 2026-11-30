import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { EmptyState } from './adminComponents';

export default function AdminPoManagementTab() {
  const [pos, setPos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchPos(); }, []);

  const fetchPos = async () => {
    const { data } = await supabase.from('purchase_orders').select('*').order('created_at', { ascending: false });
    if (data) setPos(data);
    setLoading(false);
  };

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      <div>
        <h2 className="text-xl font-extrabold text-slate-800">Purchase Orders Overview</h2>
        <p className="text-sm text-slate-500">View-only summary of all system purchase orders.</p>
      </div>
      
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
           <p className="p-8 text-center text-slate-500">Loading...</p>
        ) : pos.length === 0 ? (
           <EmptyState message="No purchase orders found." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50 sticky top-0">
                <tr>
                  {['Date', 'PO Number', 'Supplier', 'Amount', 'Status'].map(h => (
                    <th key={h} className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                {pos.map(po => (
                  <tr key={po.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3.5 text-slate-600">{new Date(po.po_date).toLocaleDateString()}</td>
                    <td className="px-5 py-3.5 font-bold text-slate-900">{po.po_number}</td>
                    <td className="px-5 py-3.5 text-slate-600">{po.supplier_name}</td>
                    <td className="px-5 py-3.5 font-black text-slate-800">₹{Number(po.grand_total).toFixed(2)}</td>
                    <td className="px-5 py-3.5">
                       <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                          po.status === 'pending' ? 'bg-amber-100 text-amber-800' :
                          po.status === 'approved' ? 'bg-blue-100 text-blue-800' :
                          po.status === 'received' ? 'bg-emerald-100 text-emerald-800' :
                          'bg-slate-100 text-slate-800'
                        }`}>
                          {po.status}
                       </span>
                    </td>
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
