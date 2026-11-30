import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { Plus, Trash2, FileText } from 'lucide-react';

export default function AccountsVouchersTab({ session }) {
    const [vouchers, setVouchers] = useState([]);
    const [ledgers, setLedgers] = useState([]);
    const [ledgerGroups, setLedgerGroups] = useState([]);
    const [loading, setLoading] = useState(true);

    const [showForm, setShowForm] = useState(false);
    
    // Voucher Form State
    const [form, setForm] = useState({
        voucher_type: 'Journal',
        voucher_date: new Date().toISOString().split('T')[0],
        narration: '',
        attachment_url: '',
    });
    
    const [entries, setEntries] = useState([
        { id: 1, entry_type: 'Dr', ledger_id: '', amount: '' },
        { id: 2, entry_type: 'Cr', ledger_id: '', amount: '' }
    ]);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        const { data: groupsData } = await supabase.from('ledger_groups').select('*').order('name');
        if (groupsData) setLedgerGroups(groupsData);

        const { data: ledgersData } = await supabase.from('ledgers').select('*, ledger_groups(name)').order('name');
        if (ledgersData) setLedgers(ledgersData);

        const { data: vouchersData } = await supabase
            .from('vouchers')
            .select('*, voucher_entries(*, ledgers(name))')
            .order('created_at', { ascending: false })
            .limit(50);
        if (vouchersData) setVouchers(vouchersData);
        setLoading(false);
    };

    const handleAddEntry = () => {
        setEntries([...entries, { id: Date.now(), entry_type: 'Dr', ledger_id: '', amount: '' }]);
    };

    const handleRemoveEntry = (id) => {
        setEntries(entries.filter(e => e.id !== id));
    };

    const handleEntryChange = (id, field, value) => {
        setEntries(entries.map(e => e.id === id ? { ...e, [field]: value } : e));
    };

    const getTotalDr = () => entries.filter(e => e.entry_type === 'Dr').reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const getTotalCr = () => entries.filter(e => e.entry_type === 'Cr').reduce((sum, e) => sum + Number(e.amount || 0), 0);

    const handleSave = async (e) => {
        e.preventDefault();
        
        const totalDr = getTotalDr();
        const totalCr = getTotalCr();

        if (totalDr === 0 || totalCr === 0) {
            return alert("Amounts cannot be zero.");
        }
        if (Math.abs(totalDr - totalCr) > 0.01) {
            return alert(`Double-entry mismatch! Total Dr (₹${totalDr}) must equal Total Cr (₹${totalCr}).`);
        }

        // Validate all ledgers selected
        if (entries.some(e => !e.ledger_id)) {
            return alert("Please select a ledger for all entries.");
        }

        try {
            // 1. Generate Voucher Number
            const year = new Date(form.voucher_date).getFullYear();
            const prefix = form.voucher_type.substring(0, 2).toUpperCase();
            const voucher_number = `${prefix}/${year}/${Math.floor(1000 + Math.random() * 9000)}`;

            // 2. Insert Voucher
            const { data: voucher, error: vError } = await supabase.from('vouchers').insert([{
                voucher_type: form.voucher_type,
                voucher_date: form.voucher_date,
                voucher_number,
                narration: form.narration,
                attachment_url: form.attachment_url || null
            }]).select().single();

            if (vError) throw vError;

            // 3. Insert Entries
            const entryPayload = entries.map(ent => ({
                voucher_id: voucher.id,
                ledger_id: ent.ledger_id,
                amount: Number(ent.amount),
                entry_type: ent.entry_type
            }));

            const { error: eError } = await supabase.from('voucher_entries').insert(entryPayload);
            if (eError) throw eError;

            alert(`Voucher ${voucher_number} saved successfully!`);
            setShowForm(false);
            setForm({ voucher_type: 'Journal', voucher_date: new Date().toISOString().split('T')[0], narration: '', attachment_url: '' });
            setEntries([{ id: 1, entry_type: 'Dr', ledger_id: '', amount: '' }, { id: 2, entry_type: 'Cr', ledger_id: '', amount: '' }]);
            fetchData();
        } catch (error) {
            alert('Error saving voucher: ' + error.message);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <div>
                    <h2 className="text-xl font-bold text-slate-800">Daybook & Voucher Entry</h2>
                    <p className="text-sm text-slate-500">Record and view accounting vouchers (Journal, Payment, Receipt, etc.)</p>
                </div>
                <button 
                    onClick={() => setShowForm(true)}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2"
                >
                    <Plus size={16} /> New Voucher
                </button>
            </div>

            {showForm && (
                <form onSubmit={handleSave} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                    <h3 className="font-bold text-lg mb-4 text-indigo-900 border-b pb-2">Create Voucher</h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Voucher Type *</label>
                            <select required value={form.voucher_type} onChange={e => setForm({...form, voucher_type: e.target.value})} className="w-full border border-slate-300 rounded p-2 font-medium">
                                <option value="Journal">Journal</option>
                                <option value="Payment">Payment</option>
                                <option value="Receipt">Receipt</option>
                                <option value="Contra">Contra</option>
                                <option value="Purchase">Purchase</option>
                                <option value="Sales">Sales</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Voucher Date *</label>
                            <input type="date" required value={form.voucher_date} onChange={e => setForm({...form, voucher_date: e.target.value})} className="w-full border border-slate-300 rounded p-2" />
                        </div>
                    </div>

                    <div className="border border-slate-200 rounded-lg overflow-hidden mb-6">
                        <table className="min-w-full divide-y divide-slate-200 text-sm">
                            <thead className="bg-slate-100">
                                <tr>
                                    <th className="px-4 py-2 text-left font-bold w-24">Dr / Cr</th>
                                    <th className="px-4 py-2 text-left font-bold">Ledger Account</th>
                                    <th className="px-4 py-2 text-right font-bold w-48">Amount (₹)</th>
                                    <th className="px-4 py-2 text-center font-bold w-16"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {entries.map((ent, idx) => (
                                    <tr key={ent.id} className="bg-white">
                                        <td className="px-4 py-2">
                                            <select value={ent.entry_type} onChange={e => handleEntryChange(ent.id, 'entry_type', e.target.value)} className="w-full border-none bg-transparent font-bold text-slate-700 focus:ring-0">
                                                <option value="Dr">By (Dr)</option>
                                                <option value="Cr">To (Cr)</option>
                                            </select>
                                        </td>
                                        <td className="px-4 py-2">
                                            <select required value={ent.ledger_id} onChange={e => handleEntryChange(ent.id, 'ledger_id', e.target.value)} className="w-full border border-slate-300 rounded p-1.5 focus:ring-2 focus:ring-indigo-500">
                                                <option value="">-- Select Ledger --</option>
                                                {ledgerGroups.length > 0
                                                    ? ledgerGroups.map(grp => {
                                                        const grpLedgers = ledgers.filter(l => l.group_id === grp.id);
                                                        if (grpLedgers.length === 0) return null;
                                                        return (
                                                            <optgroup key={grp.id} label={grp.name}>
                                                                {grpLedgers.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                                                            </optgroup>
                                                        );
                                                    })
                                                    : ledgers.map(l => <option key={l.id} value={l.id}>{l.name}</option>)
                                                }
                                            </select>
                                        </td>
                                        <td className="px-4 py-2">
                                            <input required type="number" step="0.01" min="0.01" value={ent.amount} onChange={e => handleEntryChange(ent.id, 'amount', e.target.value)} className="w-full border border-slate-300 rounded p-1.5 text-right font-medium" placeholder="0.00" />
                                        </td>
                                        <td className="px-4 py-2 text-center">
                                            {entries.length > 2 && (
                                                <button type="button" onClick={() => handleRemoveEntry(ent.id)} className="text-red-500 hover:text-red-700"><Trash2 size={16} /></button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="bg-slate-50 font-bold">
                                <tr>
                                    <td colSpan="2" className="px-4 py-3 text-right">
                                        <button type="button" onClick={handleAddEntry} className="text-indigo-600 hover:text-indigo-800 text-xs flex items-center gap-1 float-left"><Plus size={14} /> Add Line</button>
                                        Totals:
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <div className="flex justify-between">
                                            <span className="text-slate-500 text-xs mt-0.5">Dr: {getTotalDr().toFixed(2)}</span>
                                            <span className="text-slate-500 text-xs mt-0.5 ml-2">Cr: {getTotalCr().toFixed(2)}</span>
                                        </div>
                                    </td>
                                    <td></td>
                                </tr>
                                {Math.abs(getTotalDr() - getTotalCr()) > 0.01 && (
                                    <tr>
                                        <td colSpan="4" className="px-4 py-2 text-center text-red-600 bg-red-50 text-xs">Total Debit must equal Total Credit</td>
                                    </tr>
                                )}
                            </tfoot>
                        </table>
                    </div>

                    <div className="mb-6">
                        <label className="block text-sm font-bold text-slate-700 mb-1">Narration</label>
                        <textarea value={form.narration} onChange={e => setForm({...form, narration: e.target.value})} className="w-full border border-slate-300 rounded p-2 h-20" placeholder="Being payment made for..."></textarea>
                    </div>

                    <div className="mb-6">
                        <label className="block text-sm font-bold text-slate-700 mb-1">Attachment URL <span className="text-xs text-slate-400 font-normal">(Optional – link a bill photo or Google Drive URL)</span></label>
                        <input type="url" value={form.attachment_url} onChange={e => setForm({...form, attachment_url: e.target.value})} className="w-full border border-slate-300 rounded p-2" placeholder="https://drive.google.com/..." />
                    </div>

                    <div className="flex gap-3 justify-end">
                        <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 border rounded font-bold text-slate-600">Cancel</button>
                        <button type="submit" disabled={Math.abs(getTotalDr() - getTotalCr()) > 0.01 || getTotalDr() === 0} className="px-6 py-2 bg-indigo-600 text-white rounded font-bold disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
                            <FileText size={16} /> Save Voucher
                        </button>
                    </div>
                </form>
            )}

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                {loading ? <div className="p-8 text-center">Loading vouchers...</div> : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-slate-800 text-white">
                                <tr>
                                    <th className="px-4 py-3 font-bold">Date</th>
                                    <th className="px-4 py-3 font-bold">Voucher No</th>
                                    <th className="px-4 py-3 font-bold">Type</th>
                                    <th className="px-4 py-3 font-bold">Particulars</th>
                                    <th className="px-4 py-3 text-right font-bold">Debit (₹)</th>
                                    <th className="px-4 py-3 text-right font-bold">Credit (₹)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                                {vouchers.map(v => {
                                    const total = v.voucher_entries.filter(e => e.entry_type === 'Dr').reduce((s, e) => s + Number(e.amount), 0);
                                    return (
                                        <React.Fragment key={v.id}>
                                            {/* Header Row for Voucher */}
                                            <tr className="bg-slate-50 border-t-2 border-slate-200">
                                                <td className="px-4 py-2 font-medium text-slate-700 whitespace-nowrap">{new Date(v.voucher_date).toLocaleDateString()}</td>
                                                <td className="px-4 py-2 font-bold text-indigo-700 whitespace-nowrap">{v.voucher_number}</td>
                                                <td className="px-4 py-2 text-slate-500 font-medium whitespace-nowrap">{v.voucher_type}</td>
                                                <td className="px-4 py-2 italic text-xs text-slate-500" colSpan="3">{v.narration}</td>
                                            </tr>
                                            {/* Dr / Cr Entry Rows */}
                                            {v.voucher_entries.map(ent => (
                                                <tr key={ent.id} className="bg-white text-xs">
                                                    <td colSpan="3"></td>
                                                    <td className="px-4 py-1.5 font-bold">
                                                        <span className={`inline-block w-6 ${ent.entry_type === 'Dr' ? 'text-slate-800' : 'text-slate-500 ml-4'}`}>
                                                            {ent.entry_type === 'Dr' ? 'By' : 'To'}
                                                        </span>
                                                        <span className={ent.entry_type === 'Dr' ? 'text-slate-800' : 'text-slate-600'}>
                                                            {ent.ledgers?.name}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-1.5 text-right font-mono font-medium">{ent.entry_type === 'Dr' ? Number(ent.amount).toFixed(2) : ''}</td>
                                                    <td className="px-4 py-1.5 text-right font-mono font-medium">{ent.entry_type === 'Cr' ? Number(ent.amount).toFixed(2) : ''}</td>
                                                </tr>
                                            ))}
                                        </React.Fragment>
                                    );
                                })}
                                {vouchers.length === 0 && (
                                    <tr><td colSpan="6" className="p-8 text-center text-slate-500">No vouchers recorded yet.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
