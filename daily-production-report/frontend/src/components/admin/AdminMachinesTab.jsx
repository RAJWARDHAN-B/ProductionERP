import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { Edit2, Plus, Save, X, Trash2, AlertCircle } from 'lucide-react';
import { SectionHeader, Badge, EmptyState } from './adminComponents';

export default function AdminMachinesTab() {
  const [items, setItems] = useState([]);
  const [inputVal, setInputVal] = useState('');
  const [machineType, setMachineType] = useState('both');
  const [machineCapacity, setMachineCapacity] = useState('');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { fetchItems(); }, []);

  const fetchItems = async () => {
    const { data } = await supabase.from('machines').select('*').order('name');
    if (data) setItems(data);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!inputVal.trim()) return;
    setError('');
    setSaving(true);

    let res;
    const machinePayload = { 
      name: inputVal.trim(), 
      machine_type: machineType,
      prod_per_hr: machineCapacity !== '' ? parseInt(machineCapacity) : null
    };
    if (editing) {
      res = await supabase.from('machines').update(machinePayload).eq('id', editing.id);
    } else {
      res = await supabase.from('machines').insert([machinePayload]);
    }

    if (res.error) {
      setError(res.error.message.includes('unique') ? `"${inputVal.trim()}" already exists.` : res.error.message);
    } else {
      setInputVal('');
      setMachineType('both');
      setMachineCapacity('');
      setEditing(null);
      fetchItems();
    }
    setSaving(false);
  };

  const handleEdit = (item) => {
    setEditing(item);
    setInputVal(item.name);
    setMachineType(item.machine_type || 'both');
    setMachineCapacity(item.prod_per_hr != null ? String(item.prod_per_hr) : '');
    setError('');
  };

  const handleDelete = async (id) => {
    if (!window.confirm(`Delete this machine?`)) return;
    await supabase.from('machines').delete().eq('id', id);
    fetchItems();
  };

  const cancelEdit = () => { setEditing(null); setInputVal(''); setMachineType('both'); setMachineCapacity(''); setError(''); };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div>
        <h2 className="text-xl font-extrabold text-slate-800">Machine Management</h2>
        <p className="text-sm text-slate-500">Manage machines and designate them for Primary Ops, Secondary Ops, or Both.</p>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <SectionHeader icon={editing ? Edit2 : Plus} title={editing ? `Edit Machine` : `Add New Machine`} color="text-emerald-600" />
        <form onSubmit={handleSave} className="p-5 flex gap-3 items-end bg-slate-50 border-b border-slate-200 flex-wrap">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1.5">Machine Number</label>
            <input
              type="text"
              value={inputVal}
              onChange={e => { setInputVal(e.target.value); setError(''); }}
              placeholder="Enter machine number..."
              className="block w-full border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm font-medium p-2.5 transition-colors shadow-sm"
              required
            />
          </div>
          <div className="w-48">
             <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1.5">Usage Type</label>
             <select
               value={machineType}
               onChange={e => setMachineType(e.target.value)}
               className="block w-full border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm font-medium p-2.5 transition-colors shadow-sm"
             >
                <option value="both">Both</option>
                <option value="primary">Primary Ops Only</option>
                <option value="secondary">Secondary Ops Only</option>
             </select>
          </div>
          <div className="w-40">
             <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1.5">Prod / Hr <span className="text-slate-400 font-normal normal-case">(default)</span></label>
             <input
               type="number"
               min="1"
               value={machineCapacity}
               onChange={e => { setMachineCapacity(e.target.value); setError(''); }}
               placeholder="e.g. 120"
               className="block w-full border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm font-medium p-2.5 transition-colors shadow-sm"
             />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-emerald-600 text-white font-bold rounded-md hover:bg-emerald-700 transition-colors text-sm flex items-center gap-2 shadow-sm disabled:opacity-60"
          >
            <Save size={15} /> {editing ? 'Update' : 'Add'}
          </button>
          {editing && (
            <button type="button" onClick={cancelEdit} className="px-5 py-2.5 bg-slate-200 text-slate-700 font-bold rounded-md hover:bg-slate-300 transition-colors text-sm flex items-center gap-2">
              <X size={15} /> Cancel
            </button>
          )}
          {error && <div className="w-full text-red-500 text-xs mt-1 flex items-center gap-1"><AlertCircle size={12}/>{error}</div>}
        </form>

        <div className="overflow-y-auto max-h-[500px]">
          {items.length === 0 ? (
            <EmptyState message="No machines yet. Add one above." />
          ) : (
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-slate-50 sticky top-0">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Machine Number</th>
                  <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Usage Type</th>
                  <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Prod / Hr</th>
                  <th className="px-5 py-3 text-right text-xs font-bold text-slate-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                {items.map(item => (
                  <tr key={item.id} className={`hover:bg-slate-50 transition-colors ${editing?.id === item.id ? 'bg-emerald-50' : ''}`}>
                    <td className="px-5 py-3.5 text-sm font-black text-slate-800">{item.name}</td>
                    <td className="px-5 py-3.5 text-sm">
                       <Badge variant={item.machine_type === 'primary' ? 'blue' : item.machine_type === 'secondary' ? 'amber' : 'green'}>
                          {item.machine_type === 'primary' ? 'Primary Ops' : item.machine_type === 'secondary' ? 'Secondary Ops' : 'Both'}
                       </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-sm font-bold text-emerald-700">
                      {item.prod_per_hr != null ? <>{item.prod_per_hr} <span className="text-xs font-normal text-slate-400">pcs/hr</span></> : <span className="text-slate-300 italic text-xs">—</span>}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => handleEdit(item)} className="text-blue-600 hover:text-white hover:bg-blue-600 bg-blue-50 p-1.5 rounded transition-colors" title="Edit">
                          <Edit2 size={15} />
                        </button>
                        <button onClick={() => handleDelete(item.id)} className="text-red-500 hover:text-white hover:bg-red-500 bg-red-50 p-1.5 rounded transition-colors" title="Delete">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      <p className="text-xs text-slate-400 text-right">{items.length} machine(s) total</p>
    </div>
  );
}
