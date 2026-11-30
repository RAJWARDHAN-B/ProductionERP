import React, { useState } from 'react';
import { Plus, Search, Upload, Edit2, Trash2, Check, X } from 'lucide-react';
import { supabase } from '../../supabaseClient';

export default function PurchaseSuppliersTab({ suppliers, fetchSuppliers, supplierLoading }) {
  const [newSupplier, setNewSupplier] = useState({ 
    name: '', address: '', gst_number: '', contact: '', current_balance: 0, category: 'Raw Material', pan_no: '', bank_acc_no: '', bank_name: '', msme_no: '' 
  });
  const [supplierSearch, setSupplierSearch] = useState('');
  const [supplierCategoryFilter, setSupplierCategoryFilter] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState(null);
  const [editSupplierForm, setEditSupplierForm] = useState({});

  const handleEditClick = (supplier) => {
    setEditingSupplierId(supplier.id);
    setEditSupplierForm(supplier);
  };

  const handleUpdateSupplier = async () => {
    const { error } = await supabase.from('suppliers').update({
      name: editSupplierForm.name,
      category: editSupplierForm.category,
      address: editSupplierForm.address,
      gst_number: editSupplierForm.gst_number,
      contact: editSupplierForm.contact,
      pan_no: editSupplierForm.pan_no,
      bank_name: editSupplierForm.bank_name,
      bank_acc_no: editSupplierForm.bank_acc_no,
      msme_no: editSupplierForm.msme_no,
    }).eq('id', editSupplierForm.id);

    if (!error) {
      setEditingSupplierId(null);
      fetchSuppliers();
    } else {
      alert("Error updating supplier: " + error.message);
    }
  };

  const handleDeleteSupplier = async (id) => {
    if(!window.confirm("Are you sure you want to delete this supplier?")) return;
    const { error } = await supabase.from('suppliers').delete().eq('id', id);
    if (!error) {
      fetchSuppliers();
    } else {
      alert("Error deleting supplier: " + error.message);
    }
  };

  const handleAddSupplier = async (e) => {
    e.preventDefault();
    if (!newSupplier.name) return;
    setIsSubmitting(true);

    let prefix = 's';
    if (newSupplier.category === 'Raw Material') prefix = 'rm';
    else if (newSupplier.category === 'Tooling') prefix = 't';
    else if (newSupplier.category === 'Packaging') prefix = 'pkg';
    else if (newSupplier.category === 'Job Work') prefix = 'jw';
    else if (newSupplier.category === 'Consumable') prefix = 'c';
    
    const { data: existingSuppliers } = await supabase.from('suppliers').select('supplier_code').eq('category', newSupplier.category);
    
    let maxSeq = 0;
    if (existingSuppliers) {
      existingSuppliers.forEach(s => {
        if (s.supplier_code && s.supplier_code.toLowerCase().startsWith(prefix)) {
          const numStr = s.supplier_code.substring(prefix.length);
          const num = parseInt(numStr, 10);
          if (!isNaN(num) && num > maxSeq) {
            maxSeq = num;
          }
        }
      });
    }
    const nextSeq = maxSeq + 1;
    const newCode = `${prefix}${String(nextSeq).padStart(3, '0')}`;
    
    const supplierToInsert = { ...newSupplier, supplier_code: newCode };

    const { error } = await supabase.from('suppliers').insert([supplierToInsert]);
    if (!error) {
      setNewSupplier({ name: '', address: '', gst_number: '', contact: '', current_balance: 0, category: 'Raw Material', pan_no: '', bank_acc_no: '', bank_name: '', msme_no: '' });
      fetchSuppliers();
    } else {
      alert("Error adding supplier: " + error.message);
    }
    setIsSubmitting(false);
  };

  const parseCSV = (csvText) => {
    const rows = [];
    let currentRow = [];
    let currentCell = '';
    let inQuotes = false;
    for (let i = 0; i < csvText.length; i++) {
        const char = csvText[i];
        if (inQuotes) {
            if (char === '"' && csvText[i+1] === '"') {
                currentCell += '"'; i++;
            } else if (char === '"') {
                inQuotes = false;
            } else {
                currentCell += char;
            }
        } else {
            if (char === '"') inQuotes = true;
            else if (char === ',') { currentRow.push(currentCell.trim()); currentCell = ''; }
            else if (char === '\n' || char === '\r') {
                if (char === '\r' && csvText[i+1] === '\n') i++;
                if (currentCell || currentRow.length > 0) {
                    currentRow.push(currentCell.trim()); rows.push(currentRow);
                }
                currentRow = []; currentCell = '';
            } else {
                currentCell += char;
            }
        }
    }
    if (currentCell || currentRow.length > 0) {
        currentRow.push(currentCell.trim()); rows.push(currentRow);
    }
    return rows;
  };

  const handleBulkUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setIsSubmitting(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const csvData = event.target.result;
        const rows = parseCSV(csvData);
        if (rows.length < 2) {
          alert("CSV seems empty or invalid.");
          setIsSubmitting(false);
          return;
        }
        
        const { data: existingSuppliers } = await supabase.from('suppliers').select('supplier_code, category');
        const maxSeqByCategory = {};
        if (existingSuppliers) {
          existingSuppliers.forEach(s => {
            let prefix = 's';
            if (s.category === 'Raw Material') prefix = 'rm';
            else if (s.category === 'Tooling') prefix = 't';
            else if (s.category === 'Packaging') prefix = 'pkg';
            else if (s.category === 'Job Work') prefix = 'jw';
            else if (s.category === 'Consumable') prefix = 'c';
            
            if (s.supplier_code && s.supplier_code.toLowerCase().startsWith(prefix)) {
              const numStr = s.supplier_code.substring(prefix.length);
              const num = parseInt(numStr, 10);
              if (!isNaN(num)) {
                 maxSeqByCategory[s.category] = Math.max(maxSeqByCategory[s.category] || 0, num);
              }
            }
          });
        }
  
        const toInsert = [];
        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (row.length < 2 || !row[0]) continue;
          
          const category = row[1] || 'Raw Material';
          let prefix = 's';
          if (category === 'Raw Material') prefix = 'rm';
          else if (category === 'Tooling') prefix = 't';
          else if (category === 'Packaging') prefix = 'pkg';
          else if (category === 'Job Work') prefix = 'jw';
          else if (category === 'Consumable') prefix = 'c';
          
          const maxSeq = maxSeqByCategory[category] || 0;
          const nextSeq = maxSeq + 1;
          maxSeqByCategory[category] = nextSeq;
          const newCode = `${prefix}${String(nextSeq).padStart(3, '0')}`;
          
          toInsert.push({
            name: row[0],
            category: category,
            address: row[2] || '',
            gst_number: row[3] || '',
            contact: row[4] || '',
            pan_no: row[5] || '',
            bank_name: row[6] || '',
            bank_acc_no: row[7] || '',
            msme_no: row[8] || '',
            supplier_code: newCode
          });
        }
  
        if (toInsert.length > 0) {
          const { error } = await supabase.from('suppliers').insert(toInsert);
          if (error) alert("Error bulk inserting: " + error.message);
          else {
            alert(`Successfully uploaded ${toInsert.length} suppliers.`);
            fetchSuppliers();
          }
        }
      } catch (err) {
        alert("Error reading file: " + err.message);
      }
      setIsSubmitting(false);
      e.target.value = null;
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-slate-800">Master Data: Suppliers DB</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="col-span-1">
          <form onSubmit={handleAddSupplier} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 top-24 sticky">
            <h3 className="font-bold text-slate-800 mb-4 text-lg border-b pb-2">Add Registered Supplier</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">Supplier Name *</label>
                <input type="text" required value={newSupplier.name} onChange={e => setNewSupplier({...newSupplier, name: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">Supplier Category *</label>
                <select required value={newSupplier.category} onChange={e => setNewSupplier({...newSupplier, category: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm">
                  <option value="Raw Material">Raw Material</option>
                  <option value="Service">Service</option>
                  <option value="Tooling">Tooling</option>
                  <option value="Packaging">Packaging</option>
                  <option value="Job Work">Job Work</option>
                  <option value="Consumable">Consumable</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">Full Address</label>
                <textarea rows="2" required value={newSupplier.address} onChange={e => setNewSupplier({...newSupplier, address: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm"></textarea>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">GSTIN Number</label>
                <input type="text" value={newSupplier.gst_number} onChange={e => setNewSupplier({...newSupplier, gst_number: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm uppercase" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">Contact E-Mail/Phone</label>
                <input type="text" value={newSupplier.contact} onChange={e => setNewSupplier({...newSupplier, contact: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">PAN No.</label>
                <input type="text" value={newSupplier.pan_no} onChange={e => setNewSupplier({...newSupplier, pan_no: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm uppercase" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">Bank Name</label>
                <input type="text" value={newSupplier.bank_name} onChange={e => setNewSupplier({...newSupplier, bank_name: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">Bank Account No.</label>
                <input type="text" value={newSupplier.bank_acc_no} onChange={e => setNewSupplier({...newSupplier, bank_acc_no: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">MSME No.</label>
                <input type="text" value={newSupplier.msme_no} onChange={e => setNewSupplier({...newSupplier, msme_no: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 focus:border-cyan-500 sm:text-sm uppercase" />
              </div>
              <button type="submit" disabled={isSubmitting} className="w-full bg-slate-800 hover:bg-slate-900 text-white py-3 rounded-lg font-bold shadow-md transition-colors disabled:opacity-70 mt-2 mb-2">
                <Plus size={18} className="inline mr-2 -mt-1"/> Publish Supplier
              </button>
              
              <div className="relative border-t border-slate-200 pt-4 mt-4 text-center">
                 <span className="absolute -top-3 left-1/2 transform -translate-x-1/2 bg-white px-2 text-xs font-bold text-slate-400">OR</span>
                 <label className="w-full flex items-center justify-center gap-2 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 py-3 rounded-lg font-bold cursor-pointer transition-colors shadow-sm">
                   <Upload size={18} /> Bulk Upload CSV
                   <input type="file" accept=".csv" className="hidden" onChange={handleBulkUpload} disabled={isSubmitting} />
                 </label>
              </div>
            </div>
          </form>
        </div>
        <div className="col-span-2">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">

            <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by name, code, contact, GSTIN..."
                  value={supplierSearch}
                  onChange={e => setSupplierSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-cyan-500 outline-none"
                />
              </div>
              <select
                value={supplierCategoryFilter}
                onChange={e => setSupplierCategoryFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-cyan-500 outline-none bg-white font-medium text-slate-700"
              >
                <option value="">All Categories</option>
                <option value="Raw Material">Raw Material</option>
                <option value="Service">Service</option>
                <option value="Tooling">Tooling</option>
                <option value="Packaging">Packaging</option>
                <option value="Job Work">Job Work</option>
                <option value="Consumable">Consumable</option>
              </select>
              <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
                {(() => {
                  const filtered = suppliers.filter(s => {
                    const q = supplierSearch.toLowerCase();
                    const matchSearch = !q || [s.name, s.supplier_code, s.contact, s.gst_number].some(v => String(v || '').toLowerCase().includes(q));
                    const matchCat = !supplierCategoryFilter || s.category === supplierCategoryFilter;
                    return matchSearch && matchCat;
                  });
                  return `${filtered.length} of ${suppliers.length} suppliers`;
                })()}
              </span>
            </div>

            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-900">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-200 uppercase tracking-wider">Supplier Profiler</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-200 uppercase tracking-wider border-l border-slate-700">Tax Identity</th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-slate-200 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200 text-sm">
                {(() => {
                  const q = supplierSearch.toLowerCase();
                  const filtered = suppliers.filter(s => {
                    const matchSearch = !q || [s.name, s.supplier_code, s.contact, s.gst_number].some(v => String(v || '').toLowerCase().includes(q));
                    const matchCat = !supplierCategoryFilter || s.category === supplierCategoryFilter;
                    return matchSearch && matchCat;
                  });
                  if (filtered.length === 0) return (
                    <tr><td colSpan="3" className="px-6 py-8 text-center text-slate-500 font-medium">No suppliers match your search.</td></tr>
                  );
                  return filtered.map(s => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      {editingSupplierId === s.id ? (
                        <td colSpan="3" className="px-6 py-4">
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 bg-slate-100 p-4 rounded-lg">
                            <div><label className="text-xs font-bold">Name</label><input type="text" className="w-full border px-2 py-1 rounded text-sm" value={editSupplierForm.name} onChange={e => setEditSupplierForm({...editSupplierForm, name: e.target.value})} /></div>
                            <div><label className="text-xs font-bold">Category</label><select className="w-full border px-2 py-1 rounded text-sm" value={editSupplierForm.category} onChange={e => setEditSupplierForm({...editSupplierForm, category: e.target.value})}><option value="Raw Material">Raw Material</option><option value="Service">Service</option><option value="Tooling">Tooling</option><option value="Packaging">Packaging</option><option value="Job Work">Job Work</option><option value="Consumable">Consumable</option></select></div>
                            <div><label className="text-xs font-bold">Address</label><input type="text" className="w-full border px-2 py-1 rounded text-sm" value={editSupplierForm.address} onChange={e => setEditSupplierForm({...editSupplierForm, address: e.target.value})} /></div>
                            <div><label className="text-xs font-bold">Contact</label><input type="text" className="w-full border px-2 py-1 rounded text-sm" value={editSupplierForm.contact} onChange={e => setEditSupplierForm({...editSupplierForm, contact: e.target.value})} /></div>
                            <div><label className="text-xs font-bold">GSTIN</label><input type="text" className="w-full border px-2 py-1 rounded text-sm" value={editSupplierForm.gst_number} onChange={e => setEditSupplierForm({...editSupplierForm, gst_number: e.target.value})} /></div>
                            <div><label className="text-xs font-bold">PAN</label><input type="text" className="w-full border px-2 py-1 rounded text-sm" value={editSupplierForm.pan_no} onChange={e => setEditSupplierForm({...editSupplierForm, pan_no: e.target.value})} /></div>
                            <div className="col-span-full flex justify-end gap-2 mt-2">
                              <button onClick={() => setEditingSupplierId(null)} className="px-3 py-1 text-sm bg-slate-200 hover:bg-slate-300 rounded font-medium flex items-center gap-1"><X size={14}/> Cancel</button>
                              <button onClick={handleUpdateSupplier} className="px-3 py-1 text-sm bg-cyan-600 hover:bg-cyan-700 text-white rounded font-medium flex items-center gap-1"><Check size={14}/> Save</button>
                            </div>
                          </div>
                        </td>
                      ) : (
                        <>
                          <td className="px-6 py-4">
                              <p className="font-bold text-slate-900 text-base">{s.name} {s.supplier_code && <span className="text-xs bg-cyan-100 text-cyan-800 px-2 py-0.5 rounded ml-2 uppercase border border-cyan-200">{s.supplier_code}</span>}</p>
                              <p className="text-slate-500 mt-1">{s.address}</p>
                              <p className="text-cyan-700 font-medium text-xs mt-1">📞 {s.contact || 'No Contact'} • <span className="text-slate-500">{s.category || 'Raw Material'}</span></p>
                          </td>
                          <td className="px-6 py-4 border-l border-slate-100">
                              <p className="font-mono text-slate-700 p-1 bg-slate-100 uppercase rounded text-xs inline-block shadow-inner">{s.gst_number || 'UNREGISTERED'}</p>
                              <p className="mt-4 font-bold text-slate-800"><span className="text-slate-400 font-normal">Ledger Bal:</span> ₹{Number(s.current_balance || 0).toFixed(2)}</p>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <button onClick={() => handleEditClick(s)} className="text-blue-600 hover:text-blue-800 p-2"><Edit2 size={16} /></button>
                            <button onClick={() => handleDeleteSupplier(s.id)} className="text-red-600 hover:text-red-800 p-2"><Trash2 size={16} /></button>
                          </td>
                        </>
                      )}
                    </tr>
                  ));
                })()}
                {suppliers.length === 0 && !supplierLoading && (
                  <tr><td colSpan="3" className="px-6 py-4 text-center text-slate-500 font-medium">No supplier profiles activated.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
