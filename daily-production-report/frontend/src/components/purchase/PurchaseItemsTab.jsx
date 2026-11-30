import React, { useState } from 'react';
import { PackageSearch, Edit2, Trash2, Check, X } from 'lucide-react';
import { supabase } from '../../supabaseClient';

export default function PurchaseItemsTab({ items, fetchItems, suppliers, itemLoading }) {
  const [newItem, setNewItem] = useState({ item_name: '', supplier_names: [], hsn_sac: '', rate: 0, unit: 'NOS' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingItemId, setEditingItemId] = useState(null);
  const [editItemForm, setEditItemForm] = useState({});

  const handleEditClick = (item) => {
    setEditingItemId(item.id);
    setEditItemForm(item);
  };

  const handleUpdateItem = async () => {
    const { error } = await supabase.from('items').update({
      item_name: editItemForm.item_name,
      supplier_name: editItemForm.supplier_name,
      hsn_sac: editItemForm.hsn_sac,
      rate: editItemForm.rate,
      unit: editItemForm.unit
    }).eq('id', editItemForm.id);

    if (!error) {
      setEditingItemId(null);
      fetchItems();
    } else {
      alert("Error updating item: " + error.message);
    }
  };

  const handleDeleteItem = async (id) => {
    if(!window.confirm("Are you sure you want to delete this item?")) return;
    const { error } = await supabase.from('items').delete().eq('id', id);
    if (!error) {
      fetchItems();
    } else {
      alert("Error deleting item: " + error.message);
    }
  };

  const handleAddItem = async (e) => {
    e.preventDefault();
    if (!newItem.item_name || newItem.supplier_names.length === 0) return;
    setIsSubmitting(true);
    
    const itemsToInsert = newItem.supplier_names.map(supplier => ({
      item_name: newItem.item_name,
      supplier_name: supplier,
      hsn_sac: newItem.hsn_sac,
      rate: newItem.rate,
      unit: newItem.unit
    }));

    const { error } = await supabase.from('items').insert(itemsToInsert);
    if (!error) {
      setNewItem({ item_name: '', supplier_names: [], hsn_sac: '', rate: 0, unit: 'NOS' });
      fetchItems();
    } else {
      alert("Error adding item: " + error.message);
    }
    setIsSubmitting(false);
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-slate-800">Global Items Master DB</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="col-span-1">
          <form onSubmit={handleAddItem} className="bg-white p-6 rounded-xl shadow-sm border border-cyan-200 top-24 sticky">
            <div className="flex items-center gap-2 mb-4 border-b border-cyan-100 pb-2">
               <PackageSearch size={20} className="text-cyan-600"/>
               <h3 className="font-bold text-slate-800 text-lg">Map New SKU</h3>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">Item Name / Nomenclature *</label>
                <input type="text" required value={newItem.item_name} onChange={e => setNewItem({...newItem, item_name: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 sm:text-sm" placeholder="e.g. MS Plate 10mm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">Linked Supplier(s) *</label>
                <select multiple required value={newItem.supplier_names} onChange={e => {
                  const values = Array.from(e.target.selectedOptions, option => option.value);
                  setNewItem({...newItem, supplier_names: values});
                }} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 sm:text-sm font-medium text-slate-700 bg-cyan-50 h-32">
                  {suppliers.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                </select>
                <p className="text-xs text-slate-500 mt-1">Hold Ctrl (Windows) or Cmd (Mac) to select multiple suppliers.</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">HSN/SAC Code</label>
                    <input type="text" value={newItem.hsn_sac} onChange={e => setNewItem({...newItem, hsn_sac: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 sm:text-sm uppercase font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">Purch Unit</label>
                    <select required value={newItem.unit} onChange={e => setNewItem({...newItem, unit: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 sm:text-sm">
                      <option value="NOS">NOS</option>
                      <option value="LITRES">LITRES</option>
                      <option value="KG">KG</option>
                      <option value="Grams">Grams</option>
                    </select>
                  </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">Standard Base Rate (₹)</label>
                <input type="number" step="0.01" required value={newItem.rate} onChange={e => setNewItem({...newItem, rate: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-cyan-500 sm:text-sm font-bold text-cyan-800" />
              </div>

              <button type="submit" disabled={isSubmitting} className="w-full bg-cyan-600 hover:bg-cyan-700 text-white py-3 rounded-lg font-bold shadow-md transition-colors mt-2">
                 Map Global SKU
              </button>
            </div>
          </form>
        </div>
        
        <div className="col-span-2">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Item Nomenclature</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Supplier</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">HSN Info</th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-slate-500 uppercase">Rate/Unit</th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-slate-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100 text-sm">
                {items.map(s => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    {editingItemId === s.id ? (
                      <>
                        <td className="px-6 py-4 whitespace-nowrap"><input type="text" className="border px-2 py-1 w-full" value={editItemForm.item_name} onChange={e => setEditItemForm({...editItemForm, item_name: e.target.value})} /></td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <select className="border px-2 py-1 w-full" value={editItemForm.supplier_name} onChange={e => setEditItemForm({...editItemForm, supplier_name: e.target.value})}>
                            {suppliers.map(sup => <option key={sup.id} value={sup.name}>{sup.name}</option>)}
                          </select>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap"><input type="text" className="border px-2 py-1 w-full uppercase" value={editItemForm.hsn_sac} onChange={e => setEditItemForm({...editItemForm, hsn_sac: e.target.value})} /></td>
                        <td className="px-6 py-4 whitespace-nowrap text-right">
                          <div className="flex gap-2 justify-end">
                            <input type="number" step="0.01" className="border px-2 py-1 w-20" value={editItemForm.rate} onChange={e => setEditItemForm({...editItemForm, rate: e.target.value})} />
                            <select className="border px-2 py-1" value={editItemForm.unit} onChange={e => setEditItemForm({...editItemForm, unit: e.target.value})}>
                              <option value="NOS">NOS</option>
                              <option value="LITRES">LITRES</option>
                              <option value="KG">KG</option>
                              <option value="Grams">Grams</option>
                            </select>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right">
                          <button onClick={handleUpdateItem} className="text-green-600 hover:text-green-800 mr-3"><Check size={18} /></button>
                          <button onClick={() => setEditingItemId(null)} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-6 py-4 whitespace-nowrap font-bold text-slate-900 border-l-4 border-transparent hover:border-cyan-500">{s.item_name}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-slate-600 font-medium">{s.supplier_name}</td>
                        <td className="px-6 py-4 whitespace-nowrap"><span className="text-slate-700 font-mono text-xs bg-slate-100 px-2 py-0.5 border border-slate-200 rounded">{s.hsn_sac || 'N/A'}</span></td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-cyan-800 font-black">₹{Number(s.rate).toFixed(2)} <span className="text-slate-500 font-medium text-[10px]">/{s.unit}</span></td>
                        <td className="px-6 py-4 whitespace-nowrap text-right">
                          <button onClick={() => handleEditClick(s)} className="text-blue-600 hover:text-blue-800 mr-3"><Edit2 size={16} /></button>
                          <button onClick={() => handleDeleteItem(s.id)} className="text-red-600 hover:text-red-800"><Trash2 size={16} /></button>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
                {items.length === 0 && !itemLoading && (
                  <tr><td colSpan="5" className="px-6 py-8 text-center text-slate-500 font-medium">No master items mapped yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
