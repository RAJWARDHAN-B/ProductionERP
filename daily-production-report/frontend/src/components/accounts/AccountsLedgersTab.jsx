import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { Plus, Edit2, Trash2 } from 'lucide-react';

export default function AccountsLedgersTab({ session }) {
    const [ledgers, setLedgers] = useState([]);
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(true);

    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState({ id: null, name: '', group_id: '', opening_balance: 0, opening_balance_type: 'Dr', gstin: '' });

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        const { data: groupsData } = await supabase.from('ledger_groups').select('*').order('is_primary', { ascending: false }).order('name');
        if (groupsData) setGroups(groupsData);

        const { data: ledgersData } = await supabase.from('ledgers').select('*, ledger_groups(name)').order('name');
        if (ledgersData) setLedgers(ledgersData);
        setLoading(false);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        try {
            const payload = {
                name: form.name,
                group_id: form.group_id,
                opening_balance: form.opening_balance || 0,
                opening_balance_type: form.opening_balance_type,
                gstin: form.gstin || null
            };

            if (form.id) {
                const { error } = await supabase.from('ledgers').update(payload).eq('id', form.id);
                if (error) throw error;
            } else {
                const { error } = await supabase.from('ledgers').insert([payload]);
                if (error) throw error;
            }
            setShowForm(false);
            fetchData();
        } catch (error) {
            alert(error.message);
        }
    };

    const handleEdit = (ledger) => {
        setForm({
            id: ledger.id,
            name: ledger.name,
            group_id: ledger.group_id,
            opening_balance: ledger.opening_balance,
            opening_balance_type: ledger.opening_balance_type,
            gstin: ledger.gstin || ''
        });
        setShowForm(true);
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <div>
                    <h2 className="text-xl font-bold text-slate-800">Chart of Accounts (Ledgers)</h2>
                    <p className="text-sm text-slate-500">Manage your company's ledgers and opening balances.</p>
                </div>
                <button 
                    onClick={() => {
                        setForm({ id: null, name: '', group_id: groups[0]?.id || '', opening_balance: 0, opening_balance_type: 'Dr', gstin: '' });
                        setShowForm(true);
                    }}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2"
                >
                    <Plus size={16} /> New Ledger
                </button>
            </div>

            {showForm && (
                <form onSubmit={handleSave} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                    <h3 className="font-bold text-lg mb-4">{form.id ? 'Edit Ledger' : 'Create Ledger'}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Ledger Name *</label>
                            <input required value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="w-full border border-slate-300 rounded p-2" />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Under Group *</label>
                            <select required value={form.group_id} onChange={e => setForm({...form, group_id: e.target.value})} className="w-full border border-slate-300 rounded p-2">
                                <option value="">-- Select Group --</option>
                                {/* Primary Groups */}
                                {groups.filter(g => g.is_primary !== false).map(g => (
                                    <option key={g.id} value={g.id}>{g.name}</option>
                                ))}
                                {/* Sub-Groups indented under parent */}
                                {groups.filter(g => g.is_primary === false && g.parent_id).map(g => {
                                    const parent = groups.find(p => p.id === g.parent_id);
                                    return <option key={g.id} value={g.id}>&nbsp;&nbsp;&nbsp;&nbsp;↳ {g.name} (under {parent?.name || ''})</option>;
                                })}
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Opening Balance</label>
                            <div className="flex gap-2">
                                <input type="number" step="0.01" value={form.opening_balance} onChange={e => setForm({...form, opening_balance: e.target.value})} className="w-full border border-slate-300 rounded p-2" />
                                <select value={form.opening_balance_type} onChange={e => setForm({...form, opening_balance_type: e.target.value})} className="border border-slate-300 rounded p-2 w-24">
                                    <option value="Dr">Dr</option>
                                    <option value="Cr">Cr</option>
                                </select>
                            </div>
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">GSTIN (Optional)</label>
                            <input value={form.gstin} onChange={e => setForm({...form, gstin: e.target.value})} className="w-full border border-slate-300 rounded p-2 uppercase" placeholder="27XXXXX1234X1X1" />
                        </div>
                    </div>
                    <div className="mt-4 flex gap-3 justify-end">
                        <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 border rounded font-bold text-slate-600">Cancel</button>
                        <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded font-bold">Save Ledger</button>
                    </div>
                </form>
            )}

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                {loading ? <div className="p-8 text-center">Loading...</div> : (
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50">
                            <tr>
                                <th className="px-4 py-3 text-left font-bold text-slate-500 uppercase">Ledger Name</th>
                                <th className="px-4 py-3 text-left font-bold text-slate-500 uppercase">Group</th>
                                <th className="px-4 py-3 text-right font-bold text-slate-500 uppercase">Opening Bal</th>
                                <th className="px-4 py-3 text-center font-bold text-slate-500 uppercase">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {ledgers.map(l => (
                                <tr key={l.id} className="hover:bg-slate-50">
                                    <td className="px-4 py-3 font-bold text-slate-800">{l.name} {l.gstin && <span className="text-[10px] bg-slate-100 text-slate-500 px-1 ml-1 rounded">{l.gstin}</span>}</td>
                                    <td className="px-4 py-3 text-slate-600">{l.ledger_groups?.name}</td>
                                    <td className="px-4 py-3 text-right font-medium">₹{Number(l.opening_balance).toFixed(2)} {l.opening_balance_type}</td>
                                    <td className="px-4 py-3 text-center">
                                        <button onClick={() => handleEdit(l)} className="text-indigo-600 hover:text-indigo-800 p-1"><Edit2 size={16} /></button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
