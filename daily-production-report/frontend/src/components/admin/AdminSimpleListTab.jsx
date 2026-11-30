import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { Edit2, Plus, Save, X, Trash2, AlertCircle } from 'lucide-react';
import { SectionHeader, EmptyState } from './adminComponents';

export default function AdminSimpleListTab({ table, label, singLabel, valueField = 'name' }) {
  const [items, setItems] = useState([]);
  const [inputVal, setInputVal] = useState('');
  const [editing, setEditing] = useState(null); // { id, value }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { fetchItems(); }, [table]);

  const fetchItems = async () => {
    const { data } = await supabase.from(table).select('*').order(valueField);
    if (data) setItems(data);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!inputVal.trim()) return;
    setError('');
    setSaving(true);

    let res;
    if (editing) {
      res = await supabase.from(table).update({ [valueField]: inputVal.trim() }).eq('id', editing.id);
    } else {
      res = await supabase.from(table).insert([{ [valueField]: inputVal.trim() }]);
    }

    if (res.error) {
      setError(res.error.message.includes('unique') ? `"${inputVal.trim()}" already exists.` : res.error.message);
    } else {
      setInputVal('');
      setEditing(null);
      fetchItems();
    }
    setSaving(false);
  };

  const handleEdit = (item) => {
    setEditing(item);
    setInputVal(item[valueField]);
    setError('');
  };

  const handleDelete = async (id) => {
    if (!window.confirm(`Delete this ${label.toLowerCase()}?`)) return;
    await supabase.from(table).delete().eq('id', id);
    fetchItems();
  };

  const cancelEdit = () => { setEditing(null); setInputVal(''); setError(''); };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <h2 className="text-xl font-extrabold text-slate-800">{label} Management</h2>
        <p className="text-sm text-slate-500">Add, edit, or delete {label.toLowerCase()} options that appear in dropdown menus.</p>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <SectionHeader icon={editing ? Edit2 : Plus} title={editing ? `Edit ${singLabel}` : `Add New ${singLabel}`} color="text-emerald-600" />
        <form onSubmit={handleSave} className="p-5 flex gap-3 items-end bg-slate-50 border-b border-slate-200">
          <div className="flex-1">
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1.5">{singLabel}</label>
            <input
              type="text"
              value={inputVal}
              onChange={e => { setInputVal(e.target.value); setError(''); }}
              placeholder={`Enter ${singLabel.toLowerCase()}...`}
              className="block w-full border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm font-medium p-2.5 transition-colors shadow-sm"
              required
            />
            {error && <p className="text-red-500 text-xs mt-1 flex items-center gap-1"><AlertCircle size={12}/>{error}</p>}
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
        </form>

        <div className="overflow-y-auto max-h-[500px]">
          {items.length === 0 ? (
            <EmptyState message={`No ${label.toLowerCase()} entries yet. Add one above.`} />
          ) : (
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-slate-50 sticky top-0">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">{singLabel}</th>
                  <th className="px-5 py-3 text-right text-xs font-bold text-slate-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                {items.map(item => (
                  <tr key={item.id} className={`hover:bg-slate-50 transition-colors ${editing?.id === item.id ? 'bg-emerald-50' : ''}`}>
                    <td className="px-5 py-3.5 text-sm font-semibold text-slate-800">{item[valueField]}</td>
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
      <p className="text-xs text-slate-400 text-right">{items.length} {label.toLowerCase()}(s) total</p>
    </div>
  );
}
