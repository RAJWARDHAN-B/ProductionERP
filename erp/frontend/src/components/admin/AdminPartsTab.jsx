import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { Edit2, Plus, Save, X, Trash2, AlertCircle } from 'lucide-react';
import { SectionHeader, EmptyState } from './adminComponents';

export default function AdminPartsTab() {
  const [parts, setParts] = useState([]);
  const [rawMaterials, setRawMaterials] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ part_no: '', part_name: '', barcode: '', standard_prod: '', gross_weight: '', raw_material_id: '', secondary_operations: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notification, setNotification] = useState(null); // { type, missing[] }

  useEffect(() => { fetchParts(); fetchRawMaterials(); }, []);

  const fetchParts = async () => {
    const { data } = await supabase.from('parts').select('*, items(item_name)').order('part_no');
    if (data) setParts(data);
  };

  const fetchRawMaterials = async () => {
    const { data } = await supabase.from('items').select('id, item_name, unit').order('item_name');
    if (data) setRawMaterials(data);
  };

  const resetForm = () => {
    setForm({ part_no: '', part_name: '', barcode: '', standard_prod: '', gross_weight: '', raw_material_id: '', secondary_operations: '' });
    setEditing(null);
    setError('');
    setNotification(null);
  };

  const handleEdit = (p) => {
    setEditing(p);
    setForm({ part_no: p.part_no, part_name: p.part_name || '', barcode: p.barcode || '', standard_prod: p.standard_prod || '', gross_weight: p.gross_weight || '', raw_material_id: p.raw_material_id || '', secondary_operations: p.secondary_operations?.join(', ') || '' });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.part_no.trim()) return;
    setError('');
    setNotification(null);

    // Validate required fields with styled notification
    const missing = [];
    if (!form.barcode.trim()) missing.push('Barcode');
    if (!form.standard_prod || parseInt(form.standard_prod) <= 0) missing.push('Standard Prod / Hr');

    if (missing.length > 0) {
      setNotification({ missing });
      return; // Block save — do NOT proceed to DB
    }

    setSaving(true);
    const payload = {
      part_no: form.part_no.trim(),
      part_name: form.part_name.trim(),
      barcode: form.barcode.trim(),
      standard_prod: parseInt(form.standard_prod) || 0,
      gross_weight: form.gross_weight !== '' ? parseFloat(form.gross_weight) : null,
      raw_material_id: form.raw_material_id || null,
      secondary_operations: form.secondary_operations ? form.secondary_operations.split(',').map(s => s.trim()).filter(Boolean) : [],
    };

    let res;
    if (editing) {
      res = await supabase.from('parts').update(payload).eq('id', editing.id);
    } else {
      res = await supabase.from('parts').insert([payload]);
    }

    if (res.error) {
      setError(res.error.message.includes('unique') ? `Part number "${payload.part_no}" already exists.` : res.error.message);
    } else {
      if (!editing) {
         // Initialize in finished_goods
         await supabase.from('finished_goods').insert([{
             part_number: payload.part_no,
             name: payload.part_name || payload.part_no,
             quantity: 0,
             rate: 0
         }]);
      }
      resetForm();
      fetchParts();
    }
    setSaving(false);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this part?')) return;
    await supabase.from('parts').delete().eq('id', id);
    fetchParts();
  };

  const inputCls = "block w-full border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm font-medium p-2.5 transition-colors shadow-sm";
  const labelCls = "block text-xs font-bold text-slate-600 uppercase tracking-widest mb-1.5";

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-extrabold text-slate-800">Parts & Barcodes</h2>
        <p className="text-sm text-slate-500">Manage part numbers, barcodes, and standard production rates.</p>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <SectionHeader icon={editing ? Edit2 : Plus} title={editing ? 'Edit Part' : 'Add New Part'} color="text-emerald-600" />

        {/* ── MISSING FIELDS NOTIFICATION BOX ── */}
        {notification && (
          <div className="mx-5 mt-4 flex items-start gap-3 bg-amber-50 border border-amber-300 rounded-lg px-4 py-3.5 shadow-sm">
            <AlertCircle size={20} className="text-amber-500 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-extrabold text-amber-800 mb-0.5">Cannot save — required fields missing</p>
              <p className="text-sm text-amber-700">
                Please fill in: <span className="font-bold">{notification.missing.join(' and ')}</span> before saving this part.
              </p>
              <p className="text-xs text-amber-600 mt-1">
                These fields are required so the barcode auto-fills and production calculations work correctly in the report form.
              </p>
            </div>
            <button onClick={() => setNotification(null)} className="text-amber-400 hover:text-amber-600 transition-colors flex-shrink-0">
              <X size={16} />
            </button>
          </div>
        )}

        <form onSubmit={handleSave} className="p-5 bg-slate-50 border-b border-slate-200">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Part Number *</label>
              <input
                className={inputCls}
                value={form.part_no}
                onChange={e => { setForm(f => ({...f, part_no: e.target.value})); setNotification(null); }}
                placeholder="e.g. B001-027"
                required
              />
            </div>
            <div>
              <label className={labelCls}>Part Name</label>
              <input
                className={inputCls}
                value={form.part_name}
                onChange={e => setForm(f => ({...f, part_name: e.target.value}))}
                placeholder="e.g. Assembly A"
              />
            </div>
            <div>
              <label className={`${labelCls} ${notification?.missing.includes('Barcode') ? 'text-amber-600' : ''}`}>
                Barcode <span className="text-red-500">*</span>
              </label>
              <input
                className={`${inputCls} ${notification?.missing.includes('Barcode') ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-200' : ''}`}
                value={form.barcode}
                onChange={e => { setForm(f => ({...f, barcode: e.target.value})); setNotification(null); }}
                placeholder="e.g. 260112SE502"
              />
            </div>
            <div>
              <label className={`${labelCls} ${notification?.missing.includes('Standard Prod / Hr') ? 'text-amber-600' : ''}`}>
                Std Prod / Hr <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="1"
                className={`${inputCls} ${notification?.missing.includes('Standard Prod / Hr') ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-200' : ''}`}
                value={form.standard_prod}
                onChange={e => { setForm(f => ({...f, standard_prod: e.target.value})); setNotification(null); }}
                placeholder="e.g. 150"
              />
            </div>
            <div>
              <label className={labelCls}>Gross Weight (kg/pc)</label>
              <input
                type="number"
                min="0"
                step="0.0001"
                className={inputCls}
                value={form.gross_weight}
                onChange={e => setForm(f => ({...f, gross_weight: e.target.value}))}
                placeholder="e.g. 0.4500"
              />
            </div>
            <div>
              <label className={labelCls}>Raw Material (from Store)</label>
              <select
                className={inputCls}
                value={form.raw_material_id}
                onChange={e => setForm(f => ({...f, raw_material_id: e.target.value}))}
              >
                <option value="">— Select raw material —</option>
                {rawMaterials.map(m => (
                  <option key={m.id} value={m.id}>{m.item_name} ({m.unit})</option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-3">
              <label className={labelCls}>Secondary Operations Sequence</label>
              <input
                type="text"
                value={form.secondary_operations}
                onChange={e => { setForm(f => ({ ...f, secondary_operations: e.target.value })); setError(''); setNotification(null); }}
                placeholder="e.g. facing, tumbling, pp"
                className={inputCls}
              />
              <p className="text-[10px] text-slate-400 mt-1">Comma-separated sequence of operations.</p>
            </div>
          </div>
          {error && <p className="text-red-500 text-xs mt-2 flex items-center gap-1"><AlertCircle size={12}/>{error}</p>}
          <div className="flex gap-3 mt-4">
            <button type="submit" disabled={saving} className="px-6 py-2.5 bg-emerald-600 text-white font-bold rounded-md hover:bg-emerald-700 transition-colors text-sm flex items-center gap-2 shadow-sm disabled:opacity-60">
              <Save size={15} /> {editing ? 'Update Part' : 'Add Part'}
            </button>
            {editing && (
              <button type="button" onClick={resetForm} className="px-6 py-2.5 bg-slate-200 text-slate-700 font-bold rounded-md hover:bg-slate-300 transition-colors text-sm flex items-center gap-2">
                <X size={15} /> Cancel
              </button>
            )}
          </div>
        </form>

        <div className="overflow-auto max-h-[500px]">
          {parts.length === 0 ? (
            <EmptyState message="No parts yet. Add one above." />
          ) : (
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50 sticky top-0">
                <tr>
                  {['Part No', 'Part Name', 'Barcode', 'Std/Hr', 'Gross Wt (kg)', 'Raw Material', 'Secondary Ops', 'Actions'].map(h => (
                    <th key={h} className="px-5 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                {parts.map(p => (
                  <tr key={p.id} className={`hover:bg-slate-50 transition-colors ${editing?.id === p.id ? 'bg-emerald-50' : ''}`}>
                    <td className="px-5 py-3.5 font-bold text-slate-900">{p.part_no}</td>
                    <td className="px-5 py-3.5 text-slate-600">{p.part_name || <span className="text-slate-300 italic">—</span>}</td>
                    <td className="px-5 py-3.5 font-mono text-slate-500">{p.barcode || <span className="text-slate-300 italic">—</span>}</td>
                    <td className="px-5 py-3.5 font-black text-emerald-600">{p.standard_prod}</td>
                    <td className="px-5 py-3.5 text-slate-700">{p.gross_weight != null ? `${p.gross_weight} kg` : <span className="text-slate-300 italic">—</span>}</td>
                    <td className="px-5 py-3.5 text-slate-600 text-xs">{p.items?.item_name || <span className="text-slate-300 italic">—</span>}</td>
                    <td className="px-5 py-3.5 text-slate-500 text-xs font-mono">{p.secondary_operations?.length > 0 ? p.secondary_operations.join(' → ') : <span className="text-slate-300 italic">—</span>}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(p)} className="text-blue-600 hover:text-white hover:bg-blue-600 bg-blue-50 p-1.5 rounded transition-colors" title="Edit">
                          <Edit2 size={15} />
                        </button>
                        <button onClick={() => handleDelete(p.id)} className="text-red-500 hover:text-white hover:bg-red-500 bg-red-50 p-1.5 rounded transition-colors" title="Delete">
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
      <p className="text-xs text-slate-400 text-right">{parts.length} part(s) total</p>
    </div>
  );
}
