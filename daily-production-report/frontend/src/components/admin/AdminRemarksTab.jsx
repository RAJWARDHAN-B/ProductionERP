import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { Edit2, Plus, Save, X, Trash2, AlertCircle } from 'lucide-react';
import { SectionHeader } from './adminComponents';

const REMARK_CATS = [
  { key: 'maintenance', label: 'Maintenance', color: 'blue' },
  { key: 'tooling',     label: 'Tooling',     color: 'amber' },
  { key: 'action_taken',label: 'Action Taken',color: 'emerald' },
];

export default function AdminRemarksTab() {
  const [items, setItems] = useState([]);
  const [category, setCategory] = useState('maintenance');
  const [inputVal, setInputVal] = useState('');
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { fetchItems(); }, []);

  const fetchItems = async () => {
    const { data } = await supabase.from('remark_options').select('*').order('category').order('value');
    if (data) setItems(data);
  };

  const grouped = REMARK_CATS.reduce((acc, cat) => {
    acc[cat.key] = items.filter(i => i.category === cat.key);
    return acc;
  }, {});

  const handleSave = async (e) => {
    e.preventDefault();
    if (!inputVal.trim()) return;
    setError('');
    setSaving(true);

    let res;
    if (editing) {
      res = await supabase.from('remark_options').update({ value: inputVal.trim() }).eq('id', editing.id);
    } else {
      res = await supabase.from('remark_options').insert([{ category, value: inputVal.trim() }]);
    }

    if (res.error) {
      setError(res.error.message.includes('unique') ? 'This option already exists in this category.' : res.error.message);
    } else {
      setInputVal('');
      setEditing(null);
      fetchItems();
    }
    setSaving(false);
  };

  const handleEdit = (item) => {
    setEditing(item);
    setCategory(item.category);
    setInputVal(item.value);
    setError('');
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this remark option?')) return;
    await supabase.from('remark_options').delete().eq('id', id);
    fetchItems();
  };

  const cancelEdit = () => { setEditing(null); setInputVal(''); setError(''); };

  const catColors = { maintenance: 'blue', tooling: 'amber', action_taken: 'emerald' };
  const badgeColors = { blue: 'bg-blue-100 text-blue-700', amber: 'bg-amber-100 text-amber-700', emerald: 'bg-emerald-100 text-emerald-700' };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-extrabold text-slate-800">Remarks Options</h2>
        <p className="text-sm text-slate-500">Manage dropdown options for Maintenance, Tooling, and Action Taken remarks.</p>
      </div>

      {/* Add / Edit Form */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <SectionHeader icon={editing ? Edit2 : Plus} title={editing ? 'Edit Remark Option' : 'Add Remark Option'} color="text-emerald-600" />
        <form onSubmit={handleSave} className="p-5 bg-slate-50 border-b border-slate-200">
          <div className="flex gap-4 flex-wrap items-end">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1.5">Category</label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
                disabled={!!editing}
                className="border border-slate-300 rounded-md bg-white text-sm font-medium p-2.5 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 shadow-sm disabled:opacity-60"
              >
                {REMARK_CATS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </div>
            <div className="flex-1 min-w-40">
              <label className="block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1.5">Option Value</label>
              <input
                type="text"
                value={inputVal}
                onChange={e => { setInputVal(e.target.value); setError(''); }}
                placeholder="Enter option..."
                className="block w-full border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-emerald-500 text-sm font-medium p-2.5 shadow-sm"
                required
              />
            </div>
            <button type="submit" disabled={saving} className="px-5 py-2.5 bg-emerald-600 text-white font-bold rounded-md hover:bg-emerald-700 text-sm flex items-center gap-2 shadow-sm disabled:opacity-60">
              <Save size={15} /> {editing ? 'Update' : 'Add'}
            </button>
            {editing && (
              <button type="button" onClick={cancelEdit} className="px-5 py-2.5 bg-slate-200 text-slate-700 font-bold rounded-md hover:bg-slate-300 text-sm flex items-center gap-2">
                <X size={15} /> Cancel
              </button>
            )}
          </div>
          {error && <p className="text-red-500 text-xs mt-2 flex items-center gap-1"><AlertCircle size={12}/>{error}</p>}
        </form>
      </div>

      {/* Three-column layout */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {REMARK_CATS.map(cat => (
          <div key={cat.key} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <div className={`px-5 py-3 border-b flex items-center gap-2 ${cat.color === 'blue' ? 'bg-blue-50 border-blue-100' : cat.color === 'amber' ? 'bg-amber-50 border-amber-100' : 'bg-emerald-50 border-emerald-100'}`}>
              <span className={`text-sm font-extrabold uppercase tracking-widest ${cat.color === 'blue' ? 'text-blue-700' : cat.color === 'amber' ? 'text-amber-700' : 'text-emerald-700'}`}>
                {cat.label}
              </span>
              <span className={`ml-auto text-xs font-bold px-2 py-0.5 rounded ${badgeColors[catColors[cat.key]]}`}>{grouped[cat.key].length}</span>
            </div>
            <div className="divide-y divide-slate-100">
              {grouped[cat.key].length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 italic">No options yet.</div>
              ) : (
                grouped[cat.key].map(item => (
                  <div key={item.id} className={`flex items-center justify-between px-4 py-3 hover:bg-slate-50 transition-colors ${editing?.id === item.id ? 'bg-emerald-50' : ''}`}>
                    <span className="text-sm font-medium text-slate-700">{item.value}</span>
                    <div className="flex gap-1.5 ml-2">
                      <button onClick={() => handleEdit(item)} className="text-blue-500 hover:text-white hover:bg-blue-500 p-1 rounded transition-colors" title="Edit">
                        <Edit2 size={13} />
                      </button>
                      <button onClick={() => handleDelete(item.id)} className="text-red-400 hover:text-white hover:bg-red-500 p-1 rounded transition-colors" title="Delete">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
