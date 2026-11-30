import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { Building } from 'lucide-react';
import { EmptyState } from './adminComponents';

export default function AdminSuppliersTab() {
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSupplier, setSelectedSupplier] = useState(null);

  useEffect(() => { fetchSuppliers(); }, []);

  const fetchSuppliers = async () => {
    setLoading(true);
    const { data } = await supabase.from('suppliers').select('*').order('name');
    if (data) setSuppliers(data);
    setLoading(false);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h2 className="text-xl font-extrabold text-slate-800">Suppliers Database</h2>
        <p className="text-sm text-slate-500">View registered suppliers and their full details.</p>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <p className="p-8 text-center text-slate-500">Loading suppliers...</p>
        ) : suppliers.length === 0 ? (
          <EmptyState message="No suppliers found." />
        ) : (
          <div className="overflow-x-auto">
             <table className="min-w-full divide-y divide-slate-100 text-sm">
               <thead className="bg-slate-50 sticky top-0">
                 <tr>
                   <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">Supplier Name</th>
                   <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">Category</th>
                   <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">Contact</th>
                   <th className="px-5 py-3 text-left font-bold text-slate-500 uppercase">GST No.</th>
                 </tr>
               </thead>
               <tbody className="divide-y divide-slate-100 cursor-pointer">
                 {suppliers.map(sup => (
                   <tr key={sup.id} className="hover:bg-slate-50" onClick={() => setSelectedSupplier(sup)}>
                     <td className="px-5 py-4 font-bold text-slate-800">{sup.name} {sup.supplier_code && <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded ml-2 border border-emerald-200">{sup.supplier_code}</span>}</td>
                     <td className="px-5 py-4 text-slate-600">{sup.category || 'Raw Material'}</td>
                     <td className="px-5 py-4 text-slate-600">{sup.contact || 'N/A'}</td>
                     <td className="px-5 py-4 font-mono text-slate-600">{sup.gst_number || 'UNREGISTERED'}</td>
                   </tr>
                 ))}
               </tbody>
             </table>
          </div>
        )}
      </div>

      {selectedSupplier && (
        <div className="fixed inset-0 bg-slate-900 bg-opacity-75 flex justify-center items-center z-50 p-4" onClick={() => setSelectedSupplier(null)}>
           <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full" onClick={e => e.stopPropagation()}>
              <div className="bg-slate-900 px-6 py-4 flex justify-between items-center rounded-t-xl">
                 <h2 className="text-white font-bold tracking-widest flex items-center gap-2"><Building size={18} /> SUPPLIER DETAILS</h2>
                 <button onClick={() => setSelectedSupplier(null)} className="text-slate-400 hover:text-white transition-colors bg-slate-800 p-1.5 rounded">✕</button>
              </div>
              <div className="p-6 grid grid-cols-2 gap-6">
                 <div className="col-span-2">
                    <p className="text-xs font-bold text-slate-500 uppercase">Supplier Name</p>
                    <p className="font-black text-slate-900 text-xl">{selectedSupplier.name} {selectedSupplier.supplier_code && <span className="text-sm font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded ml-2 align-middle border border-emerald-200">{selectedSupplier.supplier_code}</span>}</p>
                 </div>
                 <div className="col-span-2">
                    <p className="text-xs font-bold text-slate-500 uppercase">Address</p>
                    <p className="font-semibold text-slate-900">{selectedSupplier.address || 'N/A'}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Category</p>
                    <p className="font-semibold text-slate-900">{selectedSupplier.category || 'Raw Material'}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Contact</p>
                    <p className="font-semibold text-slate-900">{selectedSupplier.contact || 'N/A'}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">GST Number</p>
                    <p className="font-mono text-slate-700">{selectedSupplier.gst_number || 'N/A'}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">PAN No.</p>
                    <p className="font-mono text-slate-700">{selectedSupplier.pan_no || 'N/A'}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Bank Name</p>
                    <p className="font-semibold text-slate-900">{selectedSupplier.bank_name || 'N/A'}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Bank Account No.</p>
                    <p className="font-mono text-slate-700">{selectedSupplier.bank_acc_no || 'N/A'}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">MSME No.</p>
                    <p className="font-mono text-slate-700">{selectedSupplier.msme_no || 'N/A'}</p>
                 </div>
                 <div>
                    <p className="text-xs font-bold text-slate-500 uppercase">Ledger Balance</p>
                    <p className="font-bold text-slate-900">₹{Number(selectedSupplier.current_balance || 0).toFixed(2)}</p>
                 </div>
              </div>
           </div>
        </div>
      )}
    </div>
  );
}
